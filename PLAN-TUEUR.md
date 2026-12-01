# Plan : un Opérateur plus humain

> **Étape 1 faite** : l'Opérateur est maintenant un homme (modèle 3D humain animé) en blouse longue, tablier, gants, masque de soudeur et foret, avec démarche voûtée et tics. La suite ci-dessous permet d'aller plus loin avec un modèle et des animations dédiés.

Aujourd'hui, l'Opérateur est un géant mécanique de 3 m construit en code (`js/bots.js`). L'objectif : un **homme** reconnaissable, un ancien technicien d'atelier, toujours dérangeant, mais humain. Il utilisera le même système que les étudiants : un modèle 3D `.glb`, animé et modifiable dans Blender.

## 1. Le personnage

- **Silhouette** : un homme de 1,95 m environ, un peu plus grand que les étudiants (1,72 m), voûté, épaules lourdes. Il reste lisible de loin et menaçant sans être un monstre.
- **Tenue d'atelier** : blouse grise de technicien tachée d'huile et de sang, tablier de cuir de soudeur, chaussures de sécurité, manches retroussées.
- **Visage** : un masque de soudeur relevé ou baissé, verre fêlé, qui cache le visage. On garde un **œil rouge** qui brille derrière le verre, la signature actuelle.
- **Arme** : son bras droit tient (ou se termine par) un **mandrin de tour avec un foret**. C'est un objet séparé qu'on accroche à la main du squelette, comme les accessoires des étudiants.
- **Détails** : clé de mandrin à la ceinture, pied à coulisse dans la poche, badge de l'IUT déchiré, gants de cuir.

## 2. Trouver ou faire le modèle

Trois options, de la plus rapide à la plus personnalisée :

| Option | Comment | Délai |
|---|---|---|
| **A. Mixamo** (gratuit) | Choisir sur mixamo.com un personnage adulte en tenue de travail (des personnages en combinaison ou en blouse existent), télécharger en FBX avec squelette, convertir en `.glb` dans Blender | Rapide |
| **B. Base CC0 + retouches** | Partir de *Universal Base Characters* de Quaternius (CC0, domaine public), habiller l'homme dans Blender (blouse, tablier, masque) | Moyen |
| **C. Création** | Modéliser un personnage sur mesure dans Blender, ou avec un générateur de personnages, puis le rigger automatiquement sur mixamo.com | Long |

Je recommande l'option **B** si le jeu doit être diffusé largement (licence CC0, sans contrainte). L'option **A** suffit pour un jeu entre amis.

## 3. Animations du tueur

Toutes disponibles gratuitement sur Mixamo, à télécharger « sans peau » et à regrouper dans un `animations-tueur.glb` :

| Situation du jeu | Animation Mixamo à chercher |
|---|---|
| Patrouille | *Zombie Walk* ou *Drunk Walk* (démarche lourde et irrégulière) |
| Poursuite | *Running* ou *Zombie Run* |
| Coup de foret | *Stabbing* ou *Sword Slash* |
| Charge G00 | *Running* très penché, accéléré |
| Gerbe de copeaux | *Throw* |
| Ramasser un étudiant | *Picking Up* |
| Porter | *Carrying* (marche avec charge sur l'épaule) |
| Brider dans l'étau | *Pulling Lever* |
| Casser un panneau / saboter | *Kicking* ou *Punching* |
| Étourdi | *Stunned* ou *Head Hit* |
| Enjamber | *Climbing* (lent) |

Pour garder une allure inquiétante, on conserve les **saccades** actuelles : de brefs arrêts sur image puis une reprise brusque, et la tête qui part de travers.

## 4. Intégration dans le jeu (travail de code)

1. **Chargement** : étendre `js/models.js` avec une fonction `TZ.makeOperator` qui charge le `.glb` du tueur, à la place du robot de `js/bots.js`. Le robot reste en secours si le modèle ne charge pas.
2. **Accessoires sur les os** : accrocher le mandrin et le foret à la main droite (`RightHand`), et le masque avec la lueur rouge à la tête (`Head`).
3. **Correspondance animations ↔ états** : `move`, `attack`, `charge`, `throw`, `carry`, `stun`, `kick` et `vault`, comme pour les étudiants, avec des fondus de 0,2 s.
4. **Portage** : caler l'étudiant porté sur l'épaule à partir de l'os `LeftShoulder` du nouveau modèle.
5. **Vue à la première personne** (mode Opérateur) : remplacer les bras de robot par les bras du modèle (gants, manches de blouse, mandrin).
6. **Proportions de jeu** : garder une portée d'attaque et une hauteur de caméra cohérentes avec la nouvelle taille (1,95 m).
7. **Tests** : rejouer les campagnes de bots pour vérifier que l'équilibre n'a pas bougé.

## 5. Ce que j'attends de toi

- Ton choix d'option (A, B ou C).
- Si tu as déjà une idée précise du visage ou de la tenue (une photo de blouse de l'atelier, un logo à mettre dessus), envoie-la. Je l'utiliserai pour les textures.

Je peux faire les étapes 4 à 7 dès que le modèle choisi est dans `models/`. Je peux aussi chercher et intégrer moi-même un personnage Mixamo-compatible déjà disponible en ligne, comme pour les étudiants.
