# Modèles 3D des personnages

Tous les personnages viennent du **Ultimate Animated Character Pack** de [Quaternius](https://quaternius.com), sous licence **CC0 1.0 (domaine public)** : utilisables, modifiables et diffusables librement, sans attribution obligatoire. Fichiers .glb repris de [Yametech12/ghostname-3d-assets](https://github.com/Yametech12/ghostname-3d-assets).

| Fichier | Modèle d'origine | Utilisé pour |
|---|---|---|
| `blouse-femme.glb` | Doctor_Female_Young (blouse blanche) | Léa |
| `blouse-homme.glb` | Doctor_Male_Young (blouse blanche) | Mathis |
| `ouvrier.glb` | Worker_Male (bleu de travail, casque de chantier) | Hugo |
| `ouvriere.glb` | Worker_Female (tenue de travail, casque) | Inès |
| `operateur.glb` | Casual_Bald (chauve) | (réserve, non utilisé) |
| `tueur.glb` | mannequin « Xbot » (Mixamo, exemples three.js) — **pas CC0** | l'Opérateur, 2,5 m, masque d'ours et équipement construits en code (`js/killer.js`) |

Chaque modèle a ses propres animations (repos, marche, course, saut, ramasser, coup, coup d'épée, porter…) que le jeu utilise directement.

## Changer une tenue (sans logiciel 3D)

Dans `js/models.js`, tableau `LOOKS` (étudiants) et `KILLER_LOOK` (l'Opérateur), `colors` donne une couleur par vêtement, avec les noms de matériaux du modèle :
- blouses : `Skin`, `Hair`, `Main` (blouse), `Black` (haut), `Brown` (pantalon) ;
- tenues de travail : `Skin`, `Hair`, `Shirt`, `Vest` (salopette), `Pants`, `Hat` (casque) ;
- l'Opérateur : `Skin`, `Shirt`, `Pants`, `Belt`, `Face` (les yeux, qui brillent en rouge).

Les couleurs s'écrivent en hexadécimal, par exemple `0x22437a` pour un bleu de travail. `gear` ajoute un accessoire (`phones` casque anti-bruit, `caliper` pied à coulisse, `none`).

## Utiliser un autre modèle du même pack

Le pack complet contient d'autres personnages (cuisinier, policier, pompier, chevalier…), tous avec le même squelette et les mêmes animations. Dépose le `.glb` dans `models/`, lance `node tools/embed-models.js`, puis mets son nom dans `model` pour le personnage voulu.
