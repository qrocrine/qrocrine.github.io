# QROCrine pour Android

Appli Android de [QROCrine](https://qrocrine.github.io) : le site en plein écran, sans barre d'adresse,
toujours à jour (le contenu vient du site), utilisable hors connexion après la première ouverture.

- Paquet : `io.github.qrocrine` · Android 7.0 et plus (minSdk 24, targetSdk 35)
- Java, sans framework : `MainActivity` (WebView, bouton Retour, barres aux couleurs du thème, liens),
  `DocViewerActivity` (fiches PDF et figures avec zoom, partage), `assets/bridge.js` (pont page ↔ appli).
- Les liens `https://qrocrine.github.io/...` s'ouvrent dans l'appli (fichier `.well-known/assetlinks.json` du site).
- La clé de signature n'est **pas** dans ce dépôt. Elle est conservée à part, en privé.
- Chaque envoi sur la branche `android` construit l'appli et la teste sur des émulateurs (Android 7, 11 et 15) ;
  les APK, captures et résultats arrivent sur la branche `android-build`.
