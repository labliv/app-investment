# 📱 Application — Suivi d'Épargne

Application web avec **5 onglets** alimentés par les vraies données du Google Sheet « Mon épargne » : Vue d'ensemble (total, versements, retraits, PnL global € et %), Comptes, Positions, Historique (courbe + tableau annuel), Sorties.

## ▶️ Lancer en local

```bash
cd App
# Créer un fichier .env contenant exactement ces deux lignes :
#   API_URL=https://script.google.com/macros/s/.../exec
#   API_KEY=ta-cle-secrete
python3 server.py         # puis ouvrir http://localhost:8000
```

- `API_URL` : URL de la Web App Apps Script (fichier `API-url.txt` du Drive, hors Git)
- `API_KEY` : clé secrète (`?cle=...`), lue **côté serveur uniquement** via l'environnement / `.env` — jamais dans le code, ni dans le navigateur, ni dans Git
- `PORT` : port d'écoute (optionnel, `8000` par défaut)
- Le fichier `.env` est ignoré par Git (`.gitignore`) : il ne sera jamais commité ni pushé

Aucune dépendance à installer : Python 3 (bibliothèque standard uniquement).

## 🧱 Structure

| Fichier | Rôle |
|---|---|
| `server.py` | Serveur local : sert `` et fait proxy `GET /api/data` vers l'API Google (clé injectée côté serveur) |
| `index.html` | Page unique + onglets (Vue d'ensemble, Comptes, Positions, Historique, Sorties) |
| `styles.css` | Design tokens (palette nuit/clair du cahier des charges) + composants (cartes, barres, courbe SVG, tableaux) |
| `app.js` | Appel à `/api/data`, navigation entre les 5 écrans, gestion des erreurs, bascule de thème |
| `prototype.html` | Prototype validé (référence design, toutes les pages mockées) |
| `script-api.gs` | Script de l'API Apps Script (déployé côté Google) |
| `cahier-des-charges.md` | Source de vérité du projet |

## ⚠️ Gestion des erreurs

- API injoignable, réponse illisible, HTTP 5xx → message « API injoignable »
- Clé invalide (`{erreur: true}` renvoyé par l'API) → « Accès refusé »
- `API_URL` / `API_KEY` manquants → message de configuration explicite (créer `.env`, voir ci-dessus)

## 🔎 Vérification rapide

Ouvrir http://localhost:8000, parcourir les 5 onglets et voir ses vraies données à jour.
On peut aussi tester le proxy seul : `curl http://localhost:8000/api/data`.
