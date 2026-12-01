# Modèles 3D des personnages

| Fichier | Origine | Utilisé pour |
|---|---|---|
| `etudiante.glb` | « Michelle », personnage [Mixamo](https://www.mixamo.com) des exemples de [three.js](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf) | Léa, Inès |
| `etudiant.glb` | avatar [Ready Player Me](https://readyplayer.me) des exemples de three.js | Hugo, Mathis, l'Opérateur |
| `animations.glb` | animations du mannequin « Xbot » (Mixamo, exemples three.js), maillage retiré | repos, marche, course, accroupi… |

Le jeu **rhabille** ces modèles : les textures sont passées en niveaux de gris (on garde le grain du tissu et les traits du visage), puis chaque zone du corps est repeinte selon la tenue (blouse ou bleu de travail, jean, chaussures de sécurité, gants, tablier, sang…). Le chapeau et la barbe d'origine sont retirés ; cheveux, lunettes de protection, casques, masque de soudeur et foret sont ajoutés.

**Licence** : ces modèles ne sont pas dans le domaine public (Mixamo, Ready Player Me). Ça convient pour un jeu de fan entre amis ; pour une diffusion large, remplace-les par des modèles CC0 (par ex. *Universal Base Characters* de Quaternius).

## Changer la tenue d'un personnage (sans logiciel 3D)

Dans `js/models.js`, tableau `LOOKS` (étudiants) et `KILLER_LOOK` (l'Opérateur) :
- `skin`, `hair`, `eyes` : peau, cheveux, yeux ;
- `top`, `pants`, `shoes` : haut, pantalon, chaussures ;
- `coat: true` : blouse (manches retroussées, couvre le haut des cuisses) ; `coatLong` : blouse longue jusqu'aux genoux ;
- `vest: true` : gilet haute visibilité ; `reflect: true` : bandes réfléchissantes sur le pantalon ;
- `hands: 'glove'` : gants ; `apron` : couleur d'un tablier ; `blood: true` : taches ;
- `hairStyle` : `ponytail`, `bun`, `short`, `none` ; `gear` : `phones`, `cap`, `caliper`, `helmet` ;
- `model` : modèle de base (`etudiante` ou `etudiant`).

Les couleurs s'écrivent en hexadécimal, par exemple `0x23447a` pour un bleu de travail.

## Remplacer un modèle

1. Prends un personnage humain riggé avec un **squelette Mixamo** (os `Hips`, `Spine`, `Head`…), au format `.glb`. Sur mixamo.com (gratuit) : télécharge en FBX, puis convertis en `.glb` avec Blender (*Fichier → Exporter → glTF 2.0*).
2. Dépose-le dans `models/`, par exemple `models/mon-etudiant.glb`.
3. Lance `node tools/embed-models.js` depuis la racine du dépôt.
4. Dans `LOOKS`, mets `model: 'mon-etudiant'` pour le personnage voulu.

Les animations sont adaptées automatiquement au nouveau squelette.
