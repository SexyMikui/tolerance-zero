# Modèles 3D des personnages

| Fichier | Origine | Utilisé pour |
|---|---|---|
| `etudiante.glb` | « Michelle », personnage [Mixamo](https://www.mixamo.com) des exemples de [three.js](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf) | silhouette « Étudiante » (Léa, Inès) |
| `etudiant.glb` | avatar [Ready Player Me](https://readyplayer.me) des exemples de three.js | silhouette « Étudiant » (Hugo, Mathis) |
| `animations.glb` | animations du mannequin « Xbot » (Mixamo, exemples three.js), maillage retiré | repos, marche, course, accroupi… adaptées à chaque silhouette |
| `tueur.glb` | mannequin « Xbot » (Mixamo, exemples three.js) | l'Opérateur, 2,5 m ; masque d'ours et équipement construits en code (`js/killer.js`) |

Le jeu rhabille les modèles : textures passées en niveaux de gris (on garde le grain et les traits du visage), puis chaque zone du corps est repeinte selon la tenue. Cheveux, lunettes de protection, casques et accessoires sont ajoutés en code.

**Licence** : ces modèles ne sont pas dans le domaine public (Mixamo, Ready Player Me). Ça convient pour un jeu de fan entre amis ; pour une diffusion large, il faudra les remplacer par des modèles libres.

## Personnaliser un étudiant (dans le jeu)

Menu → **🎨 Personnaliser cet étudiant**. Un aperçu 3D animé se met à jour à chaque changement :
silhouette, coiffure, accessoire (casque anti-bruit, casquette, pied à coulisse, casque de chantier), couleurs de la peau, des cheveux, des yeux, du haut, du pantalon, des chaussures et de l'accessoire, blouse, gilet haute visibilité, bandes réfléchissantes, gants. Les choix sont enregistrés dans le navigateur (ou dans le `.exe`) ; « Revenir à la tenue d'origine » annule.

## Changer les tenues par défaut (dans le code)

`js/models.js`, tableau `LOOKS` : mêmes réglages que l'éditeur (`model`, `skin`, `hair`, `hairStyle`, `eyes`, `top`, `coat`, `pants`, `shoes`, `vest`, `reflect`, `hands`, `gear`, `accent`), couleurs en hexadécimal (ex. `0x23447a`).

## Remplacer une silhouette

1. Prends un personnage humain riggé avec un **squelette Mixamo** (os `Hips`, `Spine`, `Head`…), au format `.glb` (sur mixamo.com : télécharge en FBX, convertis en `.glb` avec Blender).
2. Dépose-le dans `models/` et lance `node tools/embed-models.js`.
3. Dans `LOOKS`, mets `model: 'nom-du-fichier'` ; ajoute l'option dans la liste « Silhouette » de `index.html`.

Les animations sont adaptées automatiquement.
