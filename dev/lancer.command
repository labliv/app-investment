#!/bin/bash
# Lanceur de l'appli Suivi d'Épargne — double-cliquer pour démarrer.
# Le serveur reste actif tant que cette fenêtre de terminal est ouverte.
cd "$(dirname "$0")"
echo "Démarrage de l'appli Suivi d'Épargne…"
python3 server.py
echo ""
echo "Le serveur est arrêté (fenêtre fermée)."
read -p "Appuie sur Entrée pour fermer…"
