#!/usr/bin/env bash
# Lance le backend ET le frontend dans un seul terminal (utile pour les démos)
# Usage : ./start.sh
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# ── Backend ──────────────────────────────────────────────────────────────────
if [ ! -f "$ROOT/backend/.env" ]; then
  echo "⚠  Fichier backend/.env manquant."
  echo "   Copie le modèle : cp backend/.env.example backend/.env"
  echo "   Puis remplis GEMINI_API_KEY, SUPABASE_URL et SUPABASE_KEY."
  exit 1
fi

if [ ! -d "$ROOT/backend/venv" ]; then
  echo "▶ Création du venv Python…"
  python3 -m venv "$ROOT/backend/venv"
fi

echo "▶ Installation des dépendances Python…"
"$ROOT/backend/venv/bin/pip" install -q -r "$ROOT/backend/requirements.txt"

echo "▶ Démarrage du backend (port 8000)…"
"$ROOT/backend/venv/bin/uvicorn" main:app --app-dir "$ROOT/backend" &
BACKEND_PID=$!

# ── Frontend ─────────────────────────────────────────────────────────────────
if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "▶ Installation des dépendances Node.js…"
  npm --prefix "$ROOT/frontend" install --silent
fi

echo "▶ Démarrage du frontend (port 3000)…"
npm --prefix "$ROOT/frontend" run dev &
FRONTEND_PID=$!

echo ""
echo "✓ Tondiaris est lancé !"
echo "  → http://localhost:3000"
echo "  → http://localhost:8000/docs  (API)"
echo ""
echo "  Ctrl+C pour tout arrêter."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT TERM
wait
