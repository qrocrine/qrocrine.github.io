# QROCrine — mise en ligne pas à pas

Site gratuit, sans publicité : QROC et dossiers cliniques d'endocrinologie-diabétologie, avec un compte et une progression par personne.

Il faut deux comptes gratuits :
- **Supabase** : les inscriptions et la progression de chacun ;
- **GitHub** : l'hébergement du site.

Compte environ une heure la première fois. C'est plus confortable sur un ordinateur.

---

## Étape 1 — Créer la base Supabase

1. Va sur **supabase.com** → *Start your project* → crée un compte (avec ton e-mail ou GitHub).
2. *New project* :
   - Name : `qrocrine`
   - Database password : choisis-en un solide et **garde-le**
   - Region : **Central EU (Frankfurt)** ou **West EU (Paris)**, les plus proches de l'Algérie
   - Plan : **Free**
3. Attends 1 à 2 minutes que le projet soit prêt.
4. Menu de gauche → **SQL Editor** → *New query* → colle tout le contenu du fichier `supabase.sql` → **Run**. Le message « Success » doit s'afficher.

### Réglages des comptes

5. Menu **Authentication** → **Sign In / Providers** → **Email** : vérifie que c'est activé.
6. **Confirmation de l'e-mail** (option *Confirm email*) :
   - **Désactivée (conseillé au début)** : tes collègues créent leur compte et entrent tout de suite. L'envoi d'e-mails gratuit de Supabase est très limité (quelques e-mails par heure) : avec la confirmation activée, plusieurs inscriptions le même jour peuvent bloquer.
   - Activée : plus sûr, mais il faudra brancher un service d'e-mail gratuit (par exemple Brevo) dans *Authentication → Emails → SMTP Settings*.

### Récupérer les deux clés

7. **Project Settings** (roue crantée) → **API** (ou *Data API*) :
   - copie **Project URL** (du type `https://xxxx.supabase.co`) ;
   - copie la clé **anon public** (une longue suite de caractères).
8. Ouvre le fichier `config.js` et colle-les entre les guillemets :

```js
window.QROCRINE_CONFIG = {
  SUPABASE_URL: "https://xxxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOi..."
};
```

La clé *anon public* peut être publique sans risque : les règles de `supabase.sql` font que chacun ne voit et ne modifie **que sa propre progression**. Ne mets jamais la clé *service_role* dans ce fichier.

---

## Étape 2 — Mettre le site en ligne avec GitHub Pages

1. Va sur **github.com** → crée un compte. Ton nom d'utilisateur fera partie de l'adresse du site.
2. **+** en haut à droite → **New repository** :
   - Repository name : `qrocrine`
   - **Public**
   - *Create repository*
3. Sur la page du dépôt : **uploading an existing file** (ou *Add file → Upload files*).
4. Glisse **tous les fichiers du dossier** (`index.html`, `app.js`, `config.js` déjà rempli, `data.js`, `logo.svg`, `manifest.webmanifest`, les images `.png`), puis **Commit changes**.
5. **Settings** → **Pages** :
   - Source : **Deploy from a branch**
   - Branch : **main**, dossier **/ (root)** → **Save**
6. Après 1 à 2 minutes, l'adresse s'affiche en haut de la page *Pages* :
   **`https://ton-nom.github.io/qrocrine/`**

---

## Étape 3 — Relier les deux

Dans Supabase → **Authentication** → **URL Configuration** :
- **Site URL** : `https://ton-nom.github.io/qrocrine/`
- **Redirect URLs** : ajoute la même adresse.

C'est ce qui permet aux liens « mot de passe oublié » (et de confirmation, si activée) de ramener sur le site.

---

## Étape 4 — Tester

1. Ouvre l'adresse du site → **Créer mon compte**.
2. Réponds à 2 ou 3 cartes, puis ouvre le site sur un autre appareil avec le même compte : la progression doit être la même.
3. Dans Supabase → **Table Editor** → `progress` : tu vois les lignes enregistrées (une par carte répondue).
4. Sur iPhone : Safari → Partager → **Sur l'écran d'accueil** pour l'avoir comme une app.

Partage ensuite simplement l'adresse avec tes collègues.

---

## Ajouter du contenu plus tard

Tout le contenu (QROC et dossiers) est dans **`data.js`**. Quand de nouvelles questions sont prêtes :
1. GitHub → dépôt `qrocrine` → `data.js` → **Upload files** (ou l'icône crayon) pour remplacer le fichier ;
2. **Commit changes** : le site est à jour en 1 à 2 minutes.

La progression de chacun est conservée : chaque question garde son identifiant.

---

## À savoir (plan gratuit)

- **Mise en pause** : un projet Supabase gratuit sans aucune activité pendant une semaine peut être mis en pause. Il suffit alors de cliquer sur *Restore* dans le tableau de bord Supabase ; aucune donnée n'est perdue. Avec des collègues qui révisent régulièrement, ça n'arrive pas.
- **Limites** : le plan gratuit couvre largement plusieurs centaines d'utilisateurs pour ce type de site.
- **Données personnelles** : le site enregistre seulement le nom, l'e-mail, le mot de passe (chiffré par Supabase) et les réponses « sue / à revoir ». Personne d'autre que la personne elle-même ne voit sa progression.
