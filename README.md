# 📱 App Investment

**Votre épargne, en un coup d'œil.** Une appli web connectée en temps réel à votre Google Sheet : patrimoine global, performance, comptes et positions, le tout dans une interface claire et moderne.

## 🌐 En ligne

L'appli est déployée sur **GitHub Pages** (branche `main`, racine) :

👉 `https://labliv.github.io/app-investment/`

Au premier lancement, saisir l'URL de l'API et la clé (elles sont stockées uniquement dans le navigateur de l'appareil, jamais envoyées ailleurs que vers l'API Google). Par mesure de sécurité, seul l'utilisateur qui doit avoir accès aux données à connaissance de l'URL et de la clé API.

## 🧱 Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Page unique + onglets (Vue d'ensemble, Comptes, Positions, Historique, Sorties) |
| `app.js` | Appel à `/api/data`, navigation entre les 5 écrans, gestion des erreurs, bascule de thème |
| `styles.css` | Design tokens (palette nuit/clair) + composants (cartes, barres, courbe SVG, tableaux) |
| `world-map.js` | Tracés SVG des pays pour la carte du monde |
| `img/` | Images (favicon, logo panda) |
| `dev/` | Outils de développement local (serveur `server.py`, `.env`, prototype, cahier des charges, script Apps Script) — non servis par Pages. Pour faire tourner l'appli en local, voir le dépôt `Projects/Epargne` |

## ⚠️ Gestion des erreurs

- API injoignable, réponse illisible, HTTP 5xx → message « API injoignable »
- Clé invalide (`{erreur: true}` renvoyé par l'API) → « Accès refusé »
- Configuration manquante côté appareil → écran de saisie de l'URL API et de la clé au premier lancement

## 🚀 Déploiement

Chaque modification : copier les fichiers du site à la racine, puis :

```bash
git add -A && git commit -m "mise a jour" && git push
```

Le site est reconstruit automatiquement (Settings → Pages → branche `main`, dossier `/`).
