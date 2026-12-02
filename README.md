# Dead By Castells

Jeu d'horreur asymétrique en 3D (1 tueur contre 4 survivants) qui se déroule dans l'atelier GMP de l'IUT de Nantes, après la fermeture. Il se joue dans le navigateur, sans installation.

## Lancer le jeu

- **Dans le navigateur** : https://sexymikui.github.io/tolerance-zero/
- **Sur Windows, un seul fichier** : télécharge [`Dead-By-Castells.exe`](https://github.com/SexyMikui/tolerance-zero/releases/latest/download/Dead-By-Castells.exe) et double-clique dessus. Fonctionne sans Internet. `F11` : plein écran.
  Au premier lancement, Windows peut afficher « Windows a protégé votre ordinateur » (application non signée) : clique sur **Informations complémentaires**, puis **Exécuter quand même**.
- **Une seule page** : télécharge [`Dead-By-Castells.html`](https://github.com/SexyMikui/tolerance-zero/releases/latest/download/Dead-By-Castells.html) (tout le jeu dans un fichier d'environ 8 Mo) et double-clique dessus pour l'ouvrir dans le navigateur.
- **En local** : double-clic sur `index.html`.

Le `.exe` et le `.html` sont reconstruits et republiés automatiquement à chaque mise à jour du jeu (GitHub Actions, `desktop/build-windows.sh` et `desktop/build-single-html.js`).

## Le principe

- **Étudiants (survivants)**, en modèles 3D humains (voir `models/CREDITS.md` pour les changer) : usiner 5 pièces conformes sur les 7 postes de l'atelier (tour CN, centre d'usinage 5 axes, tour et fraiseuse conventionnels, MMT, scie à ruban, poste de soudure). Les portes sectionnelles sont alors alimentées : il faut en ouvrir une et fuir.
- **L'Opérateur (tueur)** : un ancien technicien d'atelier qui n'a jamais quitté son poste, masque de soudeur baissé, foret à la main. Il ramasse les étudiants à terre et les **bride dans des étaux géants**. Un étudiant bridé trois fois, ou resté trop longtemps dans l'étau, est **mis au rebut**.

Si un seul étudiant reste en vie, ou si minuit sonne (10 minutes de jeu), l'alimentation de secours ouvre les portes et l'atelier se referme peu après : une partie ne peut pas s'éterniser.

### Le kit de l'Opérateur
| Commande | Pouvoir |
|---|---|
| Clic gauche | Coup de foret |
| Clic droit maintenu | **Avance rapide G00** : charge, puis fonce en ligne droite. Met à terre d'un coup, mais il est étourdi s'il percute un mur |
| `F` | **Gerbe de copeaux** brûlants : blesse à distance dans un cône |
| `E` | Ramasser, brider, détruire un panneau d'outils, saboter une machine, fouiller une armoire |
| Passif | Les traces d'huile des étudiants qui courent apparaissent en orange, et un test de cote raté révèle l'étudiant |
| Passif | **Cadence infernale** : une poursuite qui s'éternise le rend plus rapide |

### Les étudiants
| Commande | Action |
|---|---|
| `ZQSD` / `WASD`, souris | Se déplacer, caméra |
| `Maj` / `C` | Courir / s'accroupir |
| `E` maintenu | Usiner, soigner ou relever, desserrer un étau, ouvrir une porte, se cacher dans une armoire |
| `Espace` | Enjamber un établi, faire tomber un panneau d'outils (assomme l'Opérateur), valider le **test de cote** (l'aiguille du comparateur doit s'arrêter dans la zone de tolérance) |

Toutes les touches (clavier et boutons de souris) se changent dans le menu, rubrique **Configurer les touches**. Les tableaux ci-dessus donnent les touches par défaut.

Chaque étudiant a un atout : Léa enjambe plus vite, Hugo usine plus vite, Inès a des tests de cote plus faciles et Mathis soigne plus vite.

## Les personnages

- **Les étudiants** sont des personnages 3D stylisés du pack CC0 de Quaternius : Léa et Mathis en blouse blanche, Hugo en bleu de travail avec casque de chantier orange, Inès en tenue de travail avec casque blanc. Lunettes de protection, casque anti-bruit, pied à coulisse, voyant de santé. Ils utilisent les animations du modèle (marche, course, saut, ramasser…) complétées par des poses de jeu, et tournent la tête vers l'Opérateur. Tenues modifiables : voir `models/CREDITS.md`.
- **L'Opérateur** est un géant de 2,5 m aux proportions humaines, voûté et boiteux, qui porte un **masque d'ours** cousu (gueule ouverte aux crocs jaunis, oreille arrachée, yeux rouges) avec des lunettes relevées sur le front. Son équipement d'usineur : longue blouse en lambeaux, tablier et manchettes de soudeur en cuir, bottes, épaulières rivetées, ceinture à outils (clés, marteau, lime, clé de mandrin), réservoir d'huile de coupe sur le dos, copeaux plantés dans la blouse. Il tient un mandrin à foret ensanglanté dans une main et une meuleuse d'angle dans l'autre. Il se fige puis repart d'un coup, la tête secouée de tics.
- **Sauts** : élan, vol (plongeon si l'on court, passage prudent sinon), réception amortie et poussière.
- **Panneaux d'outils** : élan puis poussée bras tendus, chute avec rebond, poussière, outils qui tremblent, écran qui tremble selon la distance. L'Opérateur pris dessous est étourdi, avec des arcs électriques autour de la tête.

## Les cartes

À choisir dans le menu (**Carte**), ou au hasard :
- **L'Atelier GMP** : le hall d'usinage organisé par métier (commande numérique, tournage, fraisage et perçage, ajustage, métrologie, soudure, magasin), avec des panneaux de zone et des marquages au sol.
- **La Fonderie** : fours rougeoyants qui vacillent, creusets suspendus, lingots, châssis de moulage, métal figé au sol, lumière rouge et brouillard épais.
- **La Réserve** : un labyrinthe de rayonnages à barres, des allées étroites et presque plus aucune lumière.

## Anti-boucle

Enchaîner les sauts essouffle (saut plus lent, plus de plongeon). Un établi enjambé 4 fois en 40 s pendant une poursuite est verrouillé par des chaînes rouges pendant 25 s. L'Opérateur peut lui aussi enjamber les établis, lentement (`Espace` en mode Opérateur).

## Technique

- Three.js r128 (fourni dans `lib/`, licence MIT), post-traitement (bloom, vignette, grain, aberration chromatique) et ombres dynamiques.
- Aucun fichier externe : les modèles, les textures (béton, peinture machine écaillée, rouille, écrans CN…) et tous les sons (Web Audio : battement de cœur, poursuite, machines, sirène) sont générés par le code.
- Les IA (étudiants et Opérateur) utilisent un A* sur une grille de navigation, des lignes de vue, le bruit et les traces.
- Ambiance sonore d'horreur générée en direct : cris, impacts, respiration de l'Opérateur dans son masque, grognements, raclements métalliques, chuchotements, musique de poursuite industrielle, accord strident quand il te repère.
- Sang et décor macabre : giclées, empreintes de mains, inscriptions, corps emballés suspendus au pont roulant, sang qui coule de l'étau et du foret, éclaboussures à l'écran.
- Trois niveaux de graphismes (Bas / Moyens / Élevés) et trois difficultés.

| Fichier | Rôle |
|---|---|
| `js/map.js` | Atelier, collisions, navigation |
| `js/characters.js` | Animation de base, ancien modèle de l'Opérateur |
| `js/maps.js` | Les cartes (dispositions, ambiances, fours, lingots…) |
| `js/killer.js` | L'Opérateur : masque d'ours, équipement, animations |
| `js/models.js` | Personnages 3D : chargement des modèles, couleurs des tenues, animations, poses de jeu (saut, poussée, usinage, coups) |
| `js/bots.js` | Anciens personnages robots (secours si les modèles ne chargent pas) |
| `js/game.js` | Règles, contrôles, caméra |
| `js/ai.js` | IA |
| `js/audio.js` | Sons |
| `js/fx.js` | Particules et post-traitement |
| `js/hud.js` | Interface en jeu |
| `js/main.js` | Menus |
