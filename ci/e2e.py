#!/usr/bin/env python3
"""Tests de bout en bout de l'appli QROCrine sur un émulateur Android (GitHub Actions).

Usage : e2e.py <dossier_sortie> <apk> <mode>   (mode : full | smoke | release)
Pilote l'appli avec adb (vrais appuis, bouton Retour, rotation, réseau coupé) et, pour la
version de test, lit l'état de la page par le débogueur de WebView.
"""
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

OUT, APK, MODE = sys.argv[1], sys.argv[2], sys.argv[3]
PKG = 'io.github.qrocrine'
ACT = PKG + '/.MainActivity'
SITE = 'https://qrocrine.github.io'
os.makedirs(OUT, exist_ok=True)
results = []


def sh(cmd, timeout=90):
    try:
        return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout).stdout.strip()
    except subprocess.TimeoutExpired:
        return ''


def adb(a, timeout=90):
    return sh('adb ' + a, timeout)


API = int(adb('shell getprop ro.build.version.sdk') or 0)
TAG = 'api%d' % API


def log(*a):
    print(*a, flush=True)


def ok(name, cond, detail=''):
    results.append({'api': API, 'mode': MODE, 'test': name, 'ok': bool(cond), 'detail': str(detail)[:600]})
    log(('OK   ' if cond else 'ÉCHEC') + ' [%s] %s  %s' % (TAG, name, str(detail)[:300]))


def shot(name):
    path = '%s/%s-%s-%s.png' % (OUT, TAG, MODE, name)
    sh('adb exec-out screencap -p > "%s"' % path)
    return path


def focus():
    out = adb('shell dumpsys window')
    m = re.findall(r'mCurrentFocus=Window\{[^}]*\}', out)
    return m[0] if m else ''


def key(code, n=1, gap=0.15):
    for _ in range(n):
        adb('shell input keyevent %d' % code)
        time.sleep(gap)


def pixel(png, x, y):
    try:
        from PIL import Image
        im = Image.open(png).convert('RGB')
        return '#%02x%02x%02x' % im.getpixel((x, y))
    except Exception as e:
        return 'err:%s' % e


def ui_dump():
    adb('shell uiautomator dump /sdcard/ui.xml', 60)
    return adb('shell cat /sdcard/ui.xml')


def webview_bounds():
    x = ui_dump()
    m = re.search(r'class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
    return tuple(int(v) for v in m.groups()) if m else None


def net(on):
    if on:
        adb('shell svc wifi enable'); adb('shell svc data enable')
        if API >= 30: adb('shell cmd connectivity airplane-mode disable')
    else:
        if API >= 30: adb('shell cmd connectivity airplane-mode enable')
        adb('shell svc wifi disable'); adb('shell svc data disable')
    time.sleep(4)


def launch():
    adb('shell am start -W -n ' + ACT)


# ───────────── Débogueur de la page (version de test seulement) ─────────────
class Page:
    def __init__(self, wait=60):
        import websocket
        self.ws = None
        end = time.time() + wait
        last = ''
        while time.time() < end:
            try:
                pid = adb('shell pidof ' + PKG).split()[0]
                adb('forward --remove-all')
                adb('forward tcp:9222 localabstract:webview_devtools_remote_' + pid)
                pages = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5))
                pg = [p for p in pages if p.get('type') == 'page' and 'qrocrine.github.io' in p.get('url', '')]
                if pg:
                    self.ws = websocket.create_connection(pg[0]['webSocketDebuggerUrl'], timeout=30, suppress_origin=True)
                    self.n = 0
                    return
            except Exception as e:
                last = repr(e)
            time.sleep(1.5)
        raise RuntimeError('page introuvable : ' + last)

    def ev(self, expr, promise=False):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': 'Runtime.evaluate',
                                 'params': {'expression': expr, 'returnByValue': True, 'awaitPromise': promise}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n:
                r = m.get('result', {})
                if 'exceptionDetails' in r:
                    return {'__error': r['exceptionDetails'].get('text', '') + ' ' + json.dumps(r['exceptionDetails'].get('exception', {}).get('description', ''))}
                return r.get('result', {}).get('value')

    def wait(self, expr, t=30):
        end = time.time() + t
        v = None
        while time.time() < end:
            try:
                v = self.ev(expr)
                if v and not (isinstance(v, dict) and '__error' in v):
                    return v
            except Exception:
                pass
            time.sleep(0.5)
        return v

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


def page(wait=60):
    p = Page(wait)
    p.wait("!!document.querySelector('#app > :not(.spin)')", 60)
    return p


def tap(p, sel):
    r = p.ev("(function(){var e=document.querySelector(%s);if(!e)return null;e.scrollIntoView({block:'center'});"
             "var b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,devicePixelRatio]})()" % json.dumps(sel))
    if not r:
        return False
    time.sleep(0.4)
    r = p.ev("(function(){var e=document.querySelector(%s);var b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2,devicePixelRatio]})()" % json.dumps(sel))
    wb = webview_bounds()
    if not wb:
        return False
    x, y = int(wb[0] + r[0] * r[2]), int(wb[1] + r[1] * r[2])
    adb('shell input tap %d %d' % (x, y))
    return True


def route(p):
    return p.ev('location.hash')


# ───────────── Scénarios ─────────────
def full():
    adb('install -r -g "%s"' % APK, 240)
    launch()
    time.sleep(1.2)
    shot('00-demarrage')
    p = page()
    shot('01-accueil-public')
    ok('lancement', PKG in focus(), focus())
    ok('page_chargee', p.ev("!!document.querySelector('#app > :not(.spin)')"), p.ev('location.href'))
    ok('pont_appli', p.ev("document.documentElement.classList.contains('app-android') && window.QROCRINE_APP==='android'"))
    ok('user_agent', 'QROCrineAndroid/' in (p.ev('navigator.userAgent') or ''), p.ev('navigator.userAgent'))
    sw = p.wait("navigator.serviceWorker.controller ? 'actif' : null", 25)
    ok('service_worker_hors_connexion', sw == 'actif', sw)

    # Couleur de la barre d'état = fond du site (clair)
    png = shot('02-barres-clair')
    ok('barre_etat_claire', pixel(png, 5, 5) in ('#fff8ee', '#fef8ee', '#fff8ef'), pixel(png, 5, 5))

    # Connexion : vraie saisie au clavier, puis mauvais mot de passe -> message d'erreur de Supabase
    p.ev("location.hash='#/connexion'")
    p.wait("!!document.getElementById('f')", 15)
    time.sleep(0.8)
    tap(p, 'input[type=email]')
    time.sleep(1.2)
    adb('shell input text test.appli.android@example.org')
    time.sleep(1.2)
    shot('03-connexion-clavier')
    typed = p.ev("(document.querySelector('input[type=email]')||{}).value")
    ok('saisie_clavier', typed == 'test.appli.android@example.org', typed)
    p.ev("document.querySelector('input[type=password]').value='mauvais-mot-de-passe-123'")
    key(4)  # ferme le clavier
    time.sleep(0.6)
    if not tap(p, '#f button[type=submit], #f .btn.pri, #f button'):
        p.ev("document.getElementById('f').requestSubmit()")
    msg = p.wait("(function(){var m=document.getElementById('msg');return m&&m.classList.contains('on')&&m.textContent})()", 25)
    shot('04-connexion-erreur')
    ok('connexion_supabase_repond', bool(msg), msg)
    ok('toujours_dans_appli', PKG in focus(), focus())

    p.ev("location.hash='#/mot-de-passe'")
    p.wait("location.hash==='#/mot-de-passe'", 10)
    time.sleep(1)
    shot('05-mot-de-passe-oublie')

    # Bouton Retour : remonte l'historique, puis double appui pour quitter
    key(4)
    time.sleep(1)
    r1 = route(p)
    ok('retour_page_precedente', r1 == '#/connexion', r1)
    key(4)
    time.sleep(1)
    r2 = route(p)
    ok('retour_accueil_public', r2 in ('', '#/', '#'), r2)
    key(4)
    time.sleep(0.5)
    f1 = focus()
    ok('premier_retour_ne_quitte_pas', PKG in f1, f1)
    time.sleep(3)  # l'avertissement expire : il faut de nouveau deux appuis rapprochés
    adb("shell input keyevent 4 4")
    time.sleep(1.5)
    ok('second_retour_range_appli', PKG not in focus(), focus())
    launch()
    time.sleep(1.5)
    key(4)
    time.sleep(0.4)
    shot('06-retour-avertissement')
    p.ev('window.__garde=42')
    launch()
    time.sleep(2)
    ok('reprise_sans_rechargement', p.ev('window.__garde') == 42, p.ev('window.__garde'))

    # Liens reçus (e-mail) : ouvrent l'appli au bon endroit
    adb("shell am start -W -a android.intent.action.VIEW -d '%s/#/mot-de-passe' %s" % (SITE, PKG))
    time.sleep(2)
    ok('lien_ouvre_page', route(p) == '#/mot-de-passe', route(p))
    adb("shell am start -W -a android.intent.action.VIEW -d '%s/#error=access_denied\\&error_code=otp_expired\\&error_description=Email+link+is+invalid+or+has+expired' %s" % (SITE, PKG))
    time.sleep(6)
    p.close()
    p = page()
    txt = p.wait("(function(){var m=document.getElementById('msg');return m&&m.textContent})()", 20)
    shot('07-lien-expire')
    ok('lien_mot_de_passe_expire_gere', txt and 'expir' in txt, txt)

    # Fiche PDF et figure : lecteur intégré
    p.ev("__qrOpenDoc(location.origin+'/fiches/mody.pdf','MODY')")
    time.sleep(7)
    shot('08-fiche-pdf')
    ok('fiche_pdf_ouverte', 'DocViewerActivity' in focus(), focus())
    key(4)
    time.sleep(1.5)
    ok('retour_depuis_fiche', 'MainActivity' in focus(), focus())
    fig = p.ev("(function(){var a=document.createElement('a');a.href='img/cas/cx-diab1-18-1-1.jpg';a.target='_blank';a.textContent='Figure';document.body.appendChild(a);a.click();a.remove();return true})()")
    time.sleep(5)
    shot('09-figure')
    ok('figure_ouverte', 'DocViewerActivity' in focus(), focus())
    key(4)
    time.sleep(1.2)

    # Thèmes du site -> couleur des barres du téléphone
    for th, want in (('dark', '#141019'), ('sepia', '#f3e9d2')):
        p.ev("localStorage.setItem('qrocrine_read',JSON.stringify({th:'%s'}));document.documentElement.dataset.theme='%s'" % (th, th))
        time.sleep(1.2)
        png = shot('10-theme-' + th)
        ok('barre_suit_theme_' + th, pixel(png, 5, 5) == want, pixel(png, 5, 5))
    p.ev("localStorage.removeItem('qrocrine_read');delete document.documentElement.dataset.theme")
    time.sleep(0.5)

    # Mode sombre du téléphone
    adb('shell cmd uimode night yes')
    time.sleep(6)
    p.close()
    p = page()
    dark = p.ev("matchMedia('(prefers-color-scheme: dark)').matches")
    png = shot('11-telephone-sombre')
    ok('mode_sombre_telephone', dark and pixel(png, 5, 5) == '#141019', '%s %s' % (dark, pixel(png, 5, 5)))
    adb('shell cmd uimode night no')
    time.sleep(6)
    p.close()
    p = page()

    # Rotation sans rechargement
    p.ev('window.__garde=7')
    adb('shell settings put system accelerometer_rotation 0')
    adb('shell settings put system user_rotation 1')
    time.sleep(3)
    shot('12-paysage')
    ok('rotation_sans_rechargement', p.ev('window.__garde') == 7 and p.ev('innerWidth>innerHeight'), p.ev('[innerWidth,innerHeight]'))
    adb('shell settings put system user_rotation 0')
    time.sleep(2)

    # Lien extérieur : s'ouvre hors de l'appli
    p.ev("(function(){var a=document.createElement('a');a.id='lx';a.href='https://www.example.org/';a.target='_blank';a.textContent='Lien exterieur';a.style.cssText='position:fixed;left:20px;top:120px;z-index:99999;padding:30px;background:#fff;font-size:20px';document.body.appendChild(a)})()")
    time.sleep(0.5)
    tap(p, '#lx')
    time.sleep(6)
    f = focus()
    shot('13-lien-exterieur')
    ok('lien_exterieur_hors_appli', 'MainActivity' not in f, f)
    adb('shell am start -W -n ' + ACT)
    time.sleep(2)
    p.ev("var e=document.getElementById('lx');e&&e.remove()")

    # Hors connexion : accueil, QCM coché au doigt, fiche déjà lue
    p.close()
    p = page()
    # Session enregistrée comme après une vraie connexion, jeton déjà expiré (cas du lendemain, sans réseau)
    U = "{id:'00000000-0000-4000-8000-0000000000aa',email:'test.appli.android@example.org',user_metadata:{full_name:'Test appli',parcours:'dems',parcours_at:1}}"
    net(False)
    online = p.wait('navigator.onLine===false', 15)
    p.ev("(function(){var u=%s;var ref='alppvxxdwybrwjsjfhnz';"
         "localStorage.setItem('sb-'+ref+'-auth-token',JSON.stringify({access_token:'jeton-test',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)-7200,refresh_token:'renouvellement-test',user:u}));"
         "localStorage.setItem('qrocrine_last_user',JSON.stringify(u));location.hash='#/accueil'})()" % U)
    time.sleep(1)
    p.ev('location.reload()')
    time.sleep(5)
    p.close()
    p = page()
    h = p.wait("location.hash==='#/accueil'&&location.hash", 20)
    shot('14-hors-connexion-accueil')
    ok('hors_connexion_accueil', h == '#/accueil', '%s online=%s' % (route(p), online))
    p.ev("location.hash='#/qcm'")
    p.wait("!!document.querySelector('#mstage')", 15)
    time.sleep(1.5)
    shot('15-qcm')
    tapped = tap(p, '#mstage .mo') or tap(p, '#mShow')
    time.sleep(0.8)
    sel = p.ev("document.querySelectorAll('#mstage .mo[aria-pressed=true]').length")
    vis = "(function(e){return !!(e&&e.offsetParent&&!e.disabled)})(document.getElementById('%s'))"
    tap(p, '#mVal' if p.ev(vis % 'mVal') else '#mNext')
    time.sleep(1.5)
    shot('16-qcm-correction')
    verd = p.ev("(function(){var v=document.querySelector('#mstage .mverd');return v&&v.textContent.trim().slice(0,80)})()")
    ok('qcm_coche_et_valide', tapped and sel and verd, 'cochées=%s correction=%s' % (sel, verd))
    p.ev("__qrOpenDoc(location.origin+'/fiches/mody.pdf','MODY')")
    time.sleep(6)
    shot('17-fiche-hors-connexion')
    ok('fiche_hors_connexion', 'DocViewerActivity' in focus(), focus())
    key(4)
    time.sleep(1.2)
    p.ev("__qrOpenDoc(location.origin+'/fiches/nem-1-a-5.pdf','NEM')")
    time.sleep(3)
    shot('18-fiche-jamais-lue-hors-connexion')
    ok('fiche_jamais_ouverte_dispo_hors_connexion', 'DocViewerActivity' in focus(), focus())
    key(4)
    time.sleep(1.2)

    # Relance complète de l'appli en mode avion : tout vient de l'appareil
    adb('shell am force-stop ' + PKG)
    time.sleep(1)
    launch()
    time.sleep(4)
    p.close()
    p = page()
    h = p.wait("location.hash==='#/accueil'&&location.hash", 20)
    shot('18b-relance-mode-avion')
    ok('relance_mode_avion_accueil', h == '#/accueil', route(p))
    p.ev("location.hash='#/qcm'")
    p.wait("!!document.querySelector('#mstage .mo')", 15)
    n = p.ev("document.querySelectorAll('#mstage .mo').length")
    ok('relance_mode_avion_qcm', n and n > 1, n)
    p.ev("location.hash='#/cartes'")
    time.sleep(2)
    shot('18c-relance-mode-avion-cartes')
    ok('relance_mode_avion_cartes', p.ev("!!document.querySelector('#app .card')"), route(p))
    x = ui_dump()
    ok('relance_mode_avion_sans_ecran_erreur', 'Pas de connexion' not in x, '')
    net(True)
    p.ev("localStorage.removeItem('qrocrine_last_user')")
    p.close()

    # Toute première ouverture sans réseau : écran « Pas de connexion », puis reprise automatique
    adb('shell pm clear ' + PKG)
    net(False)
    launch()
    time.sleep(6)
    x = ui_dump()
    shot('19-premiere-ouverture-sans-reseau')
    ok('ecran_pas_de_connexion', 'Pas de connexion' in x, '')
    net(True)
    time.sleep(10)
    p = page()
    shot('20-reprise-reseau')
    ok('reprise_automatique', p.ev("!!document.querySelector('#app > :not(.spin)')"), route(p))
    p.close()


def smoke():
    adb('install -r -g "%s"' % APK, 240)
    launch()
    time.sleep(2)
    shot('00-demarrage')
    time.sleep(20)
    x = ui_dump()
    shot('01-apres-chargement')
    ok('lancement_sans_plantage', PKG in focus(), focus())
    ok('avertissement_webview', True, 'dialogue affiché' if 'Mise à jour conseillée' in x or 'WebView' in x else 'pas de dialogue (WebView récente)')
    wv = adb('shell dumpsys webviewupdate')
    m = re.search(r'Current WebView package \(name, version\): \(([^,]+), ([\d.]+)', wv)
    if not m:
        for pk in ('com.google.android.webview', 'com.android.chrome'):
            m = re.search(r'()versionName=([\d.]+)', adb('shell dumpsys package ' + pk))
            if m:
                break
    major = int(m.group(2).split('.')[0]) if m else 0
    if major and major < 70:
        # WebView d'origine de l'image Android 7 (jamais mise à jour sur l'émulateur) : le site moderne ne peut pas
        # s'y afficher ; l'appli doit le dire clairement et proposer la mise à jour au lieu d'une page vide.
        ok('webview_ancienne_avertit', 'Mise à jour conseillée' in x, 'WebView %s' % m.group(2))
    else:
        try:
            p = page(40)
            ok('page_chargee', p.wait("!!document.querySelector('#app > :not(.spin)')", 20), p.ev('navigator.userAgent'))
            p.close()
        except Exception as e:
            ok('page_chargee', False, e)
    key(4)
    time.sleep(0.5)
    key(4)
    time.sleep(0.4)
    key(4)
    time.sleep(1.5)
    ok('retour_quitte_proprement', PKG not in focus() or 'Mise à jour' in x, focus())
    crash = adb('logcat -d -b crash')
    ok('aucun_plantage', PKG not in crash, crash[-400:])


def release():
    adb('uninstall ' + PKG)
    out = adb('install -r "%s"' % APK, 240)
    ok('installation_apk_signe', 'Success' in out, out)
    launch()
    time.sleep(15)
    shot('00-version-finale')
    ok('lancement', PKG in focus(), focus())
    x = ui_dump()
    ok('contenu_visible', 'QROC' in x, '')
    if API >= 31:
        adb('shell pm verify-app-links --re-verify ' + PKG)
        state = ''
        for _ in range(12):
            time.sleep(5)
            state = adb('shell pm get-app-links ' + PKG)
            if 'verified' in state:
                break
        ok('liens_site_verifies', 'qrocrine.github.io: verified' in state, state)
        key(3)
        time.sleep(1)
        adb("shell am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '%s/#/connexion'" % SITE)
        time.sleep(4)
        shot('01-lien-ouvre-appli')
        ok('lien_site_ouvre_appli', PKG in focus(), focus())
    key(4); time.sleep(0.4); key(4); time.sleep(0.3); key(4); time.sleep(1.5)
    crash = adb('logcat -d -b crash')
    ok('aucun_plantage', PKG not in crash, crash[-400:])


try:
    adb('logcat -c')
    {'full': full, 'smoke': smoke, 'release': release}[MODE]()
except Exception as e:
    import traceback
    ok('scenario_termine', False, traceback.format_exc()[-500:])
finally:
    sh('adb logcat -d > "%s/%s-%s-logcat.txt"' % (OUT, TAG, MODE))
    json.dump(results, open('%s/%s-%s-results.json' % (OUT, TAG, MODE), 'w'), ensure_ascii=False, indent=1)
    log('\n%d/%d tests réussis' % (sum(r['ok'] for r in results), len(results)))
