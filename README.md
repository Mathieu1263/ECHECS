# ♟️ ÉchecsDuo — jeu d'échecs complet façon chess.com

Un jeu d'échecs complet en **un seul fichier HTML** (`index.html`), sans installation et sans serveur.

## ✨ Fonctionnalités

- **Jouer en ligne** : créez une partie, partagez le code à 4 lettres à votre adversaire (connexion directe entre navigateurs via WebRTC/PeerJS).
- **Jouer entre amis sur le même appareil** : deux joueurs sur un seul écran, avec échiquier qui pivote automatiquement à chaque coup (désactivable).
- **Contre l'ordinateur** : 3 niveaux (Facile / Moyen / Difficile).
- **Classement des coups comme sur chess.com** : à chaque coup, une icône s'affiche :
  - `!!` Coup brillant (sacrifice gagnant) — `!` Excellent choix — `✓` Meilleur coup — `!` Excellent — `✓` Bon coup — 📖 Coup de théorie — `?!` Imprécision — `?` Erreur — `??` Grosse erreur.
- **Analyse en fin de partie** : le bouton *Analyser* apparaît à la fin de la partie (barre d'évaluation, graphe des avantages, meilleur coup suggéré, résumé des coups, navigation coup par coup).
- **Pendant la partie**, le panneau de droite affiche uniquement la liste des coups (+ horloges, pièces capturées). Les boutons *Jouer* / *Analyser* n'apparaissent respectivement qu'avant la partie et à la fin.
- Échiquier **sans coordonnées ni notations** superposées, pièces SVG de haute qualité avec ombre portée, animations de déplacement fluides et naturelles, sons (coup, capture, échec, fin), roque, prise en passant, promotion, pat, règle des 50 coups, triple répétition, matériel insuffisant, horloges avec incrément.

## 🚀 Lancer le jeu

Ouvrez simplement `index.html` dans un navigateur. C'est tout.

Pour jouer **en ligne**, les deux joueurs doivent ouvrir la page depuis une adresse `https://` (ou `localhost`) — par exemple GitHub Pages :

1. Poussez ce dépôt sur GitHub.
2. *Settings* → *Pages* → Source : branche `main`, dossier `/ (root)`.
3. Partagez l'URL du site. Un joueur clique **Créer une partie** et envoie le code à 4 lettres à l'autre, qui clique **Rejoindre**.

> Le mode en ligne utilise le service public PeerJS pour l'établissement de la connexion ; les coups circulent ensuite directement entre les deux navigateurs.

## 🧪 Tests

```
node test_chess.js      # règles complètes (mat, pat, ep, roque, promotions, 50 coups, répétition…)
python3 build.py        # régénère index.html depuis src/ et pieces/
```

## 📁 Structure

```
index.html            ← le jeu complet (autonome)
src/chess.js          ← moteur de règles (SAN, FEN, fins de partie)
src/engine.js         ← évaluation, recherche alpha-beta, classification des coups
src/app.js            ← interface, modes de jeu, en ligne, analyse
src/index.template.html
pieces/               ← SVG des pièces (Colin M.L. Burnett, domaine des pièces d'échecs Wikimedia)
build.py              ← assemble index.html
```
