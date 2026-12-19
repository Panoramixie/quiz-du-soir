# Quiz du soir

Un quiz en direct entre collègues, façon Wooclap ou Kahoot : une personne anime, les
autres répondent depuis leur téléphone. QRU et QRM notées comme à l'EDN.

- Pas de compte : on ouvre le site, on tape le **code de la salle** donné par son
  groupe, puis on choisit son nom.
- Les données (séries, réponses, classement, images) sont dans une base Firebase
  Firestore, rangées sous le code de la salle. Ce dépôt ne contient que le code.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | la page du quiz |
| `adapter.js` | relie la page à Firebase (connexion anonyme, base, images) et demande le code de la salle |
| `config.js` | la configuration web du projet Firebase (publique par nature) |
| `firestore.rules` | les règles de sécurité à coller dans la console Firebase |

## Mettre en place un autre groupe

1. Créer un projet Firebase, activer **Authentication › Anonyme** et **Firestore**.
2. Coller `firestore.rules` dans **Firestore › Règles**, puis publier.
3. Remplacer `config.js` par la configuration web du projet.
4. Créer la salle : un document `rooms/<CODE>/meta/salle` (le code fait au moins
   8 caractères), puis ajouter les séries depuis la page.
