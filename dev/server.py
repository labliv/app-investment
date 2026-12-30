#!/usr/bin/env python3
"""Serveur du socle (Jalon 1) — Suivi d'Épargne.

- Sert les fichiers statiques de la racine du projet
- Expose GET /api/data : proxy vers l'API Google Apps Script.
  La clé secrète (API_KEY) et l'URL (API_URL) sont lues dans
  l'environnement / le fichier .env local — jamais dans le code ni Git,
  et jamais envoyées au navigateur.

Usage :
    # créer un fichier .env avec API_URL=... et API_KEY=... (voir README.md)
    python3 server.py      # http://localhost:8000
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = Path(BASE_DIR).resolve().parent
PORT = int(os.environ.get("PORT", "8000"))
TIMEOUT_API = 20  # secondes

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".ico": "image/x-icon",
}


def load_env_file(path):
    """Charge un fichier .env (KEY=VALUE) sans écraser l'environnement existant."""
    values = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


ENV_FILE = load_env_file(BASE_DIR / ".env")


def get_config():
    """API_URL / API_KEY : variable d'environnement prioritaire sur .env."""
    return {
        "API_URL": os.environ.get("API_URL") or ENV_FILE.get("API_URL", ""),
        "API_KEY": os.environ.get("API_KEY") or ENV_FILE.get("API_KEY", ""),
    }



def fetch_api_data(api_url, api_key):
    """Appelle l'API Apps Script et renvoie (status, dict)."""
    query = urllib.parse.urlencode({"cle": api_key})
    url = f"{api_url}?{query}"
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_API) as response:
            body = response.read().decode("utf-8")
            status = response.status
    except urllib.error.HTTPError as err:
        # L'API renvoie parfois son propre JSON d'erreur (ex. accès refusé)
        try:
            body = err.read().decode("utf-8")
            data = json.loads(body)
            if isinstance(data, dict) and data.get("erreur"):
                return 403, data
        except Exception:
            pass
        return 502, {"erreur": True, "message": f"L'API a répondu une erreur HTTP {err.code}."}
    except (urllib.error.URLError, TimeoutError, OSError):
        return 502, {
            "erreur": True,
            "message": "API injoignable : impossible de contacter l'URL de l'API (vérifiez API_URL et le déploiement Apps Script).",
        }

    try:
        data = json.loads(body)
    except ValueError:
        return 502, {"erreur": True, "message": "L'API a renvoyé une réponse illisible (JSON attendu)."}
    if isinstance(data, dict) and data.get("erreur"):
        return 403, data
    return status, data


class Handler(BaseHTTPRequestHandler):
    server_version = "EpargneApp/1.0"

    def log_message(self, format, *args):  # journal minimal
        print(f"{self.address_string()} - {format % args}")

    # ---------- helpers ----------
    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path):
        try:
            content = path.read_bytes()
        except OSError:
            self.send_json(404, {"erreur": True, "message": "Ressource introuvable."})
            return
        self.send_response(200)
        self.send_header("Content-Type", CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    # ---------- routes ----------
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/data":
            cfg = get_config()
            if not cfg["API_URL"] or not cfg["API_KEY"]:
                self.send_json(500, {
                    "erreur": True,
                    "message": "Configuration manquante : définissez API_URL et API_KEY "
                               "(variables d'environnement ou fichier .env, voir README.md).",
                })
                return
            status, data = fetch_api_data(cfg["API_URL"], cfg["API_KEY"])
            self.send_json(status, data)
            return

        # Fichiers statiques (protection contre la sortie de la racine)
        if path == "/":
            path = "/index.html"
        relative = urllib.parse.unquote(path).lstrip("/")
        candidate = (PUBLIC_DIR / relative).resolve()
        if not str(candidate).startswith(str(PUBLIC_DIR)):
            self.send_json(403, {"erreur": True, "message": "Accès interdit."})
            return
        if candidate.is_file():
            self.send_file(candidate)
        else:
            self.send_json(404, {"erreur": True, "message": "Page introuvable."})


def main():
    config = get_config()
    if not config["API_URL"] or not config["API_KEY"]:
        print("⚠️  API_URL / API_KEY non définis : créez un fichier .env (voir README.md).")
    else:
        print("✅ API configurée (URL renseignée, clé chargée côté serveur uniquement).")
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"🚀 Application disponible sur http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du serveur.")


if __name__ == "__main__":
    main()
