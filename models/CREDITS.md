# Modèles 3D des étudiants

| Fichier | Origine | Utilisé pour |
|---|---|---|
| `etudiante.glb` | « Michelle », personnage [Mixamo](https://www.mixamo.com) fourni dans les exemples de [three.js](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf) | Léa, Inès |
| `etudiant.glb` | avatar [Ready Player Me](https://readyplayer.me) fourni dans les exemples de three.js | Hugo, Mathis |
| `animations.glb` | animations du mannequin « Xbot » (Mixamo, exemples three.js), maillage retiré pour alléger | toutes les animations (repos, marche, course, accroupi…) |

Textures réduites à 1024 px et converties en WebP (`gltf-transform`).

**Licence** : ces modèles ne sont pas dans le domaine public. Les personnages et animations Mixamo peuvent être utilisés dans un jeu, mais pas redistribués seuls ; l'avatar Ready Player Me relève des conditions de Ready Player Me. Ça convient pour un jeu de fan entre amis. Pour une diffusion publique plus large, remplace-les par des modèles CC0, par exemple [Universal Base Characters de Quaternius](https://quaternius.com/packs/universalbasecharacters.html) (CC0, squelette humanoïde compatible).

## Remplacer ou modifier un étudiant

1. Prends un personnage humain **riggé avec un squelette Mixamo** (os `Hips`, `Spine`, `Head`… avec ou sans préfixe `mixamorig`), au format `.glb`. Sur [mixamo.com](https://www.mixamo.com) (gratuit) : choisis un personnage, télécharge-le en FBX, puis convertis-le en `.glb` avec Blender (*Fichier → Exporter → glTF 2.0*).
   Pour le **modifier** (vêtements, couleurs, coupe de cheveux), ouvre le `.glb` dans Blender, change-le, et réexporte-le en `.glb`.
2. Mets le fichier dans ce dossier `models/`, par exemple `models/ma-etudiante.glb`.
3. Depuis la racine du dépôt, lance : `node tools/embed-models.js` (le fichier est intégré dans `js/models-data.js`, ce qui permet au jeu de marcher même hors ligne et dans le `.exe`).
4. Dans `js/models.js`, tableau `STUDENT_LOOKS`, remplace `model: 'etudiante'` par `model: 'ma-etudiante'` pour l'étudiant voulu. Tu peux aussi y changer l'accessoire (`gear`: `phones`, `caliper`, `helmet`, `none`) et une teinte (`tint`).

Les animations viennent toutes de `animations.glb` et sont adaptées automatiquement à chaque personnage : il n'y a rien à refaire.
