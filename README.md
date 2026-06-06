# Tondiaris

Outil d'aide à la rédaction de documents académiques pour les étudiants d'Afrique de l'Ouest.

## Architecture

- **Frontend** : Next.js 16 (port 3000)
- **Backend** : FastAPI + Uvicorn (port 8000)
- **Base de données** : Supabase (PostgreSQL hébergé)
- **IA** : Gemini (Google), Claude et ChatGPT (bientôt)

---

## Lancement local

### Prérequis

| Outil | Version minimale |
|-------|-----------------|
| Node.js | 18+ |
| npm | 9+ |
| Python | 3.12+ |
| Git | — |

### 1. Cloner le dépôt

```bash
git clone <url-du-repo>
cd tondiaris
```

### 2. Configurer les variables d'environnement

**Backend** — copier et remplir :
```bash
cp backend/.env.example backend/.env
```

Éditer `backend/.env` :
```env
GEMINI_API_KEY=<ta-clé-Gemini>
SUPABASE_URL=<url-projet-supabase>
SUPABASE_KEY=<service-role-key-supabase>
APP_ENV=development
APP_SECRET_KEY=<clé-secrète-aléatoire>
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

**Frontend** — déjà configuré par défaut (pas de modification nécessaire) :
```bash
# frontend/.env.local contient déjà :
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3. Installer les dépendances

```bash
# Backend
cd backend
python -m venv venv
source venv/bin/activate        # Windows : venv\Scripts\activate
pip install -r requirements.txt
cd ..

# Frontend
cd frontend
npm install
cd ..
```

### 4. Lancer les serveurs

Ouvrir **deux terminaux** :

**Terminal 1 — Backend :**
```bash
cd backend
source venv/bin/activate
uvicorn main:app
# → http://localhost:8000
# → http://localhost:8000/docs  (API Swagger)
```

**Terminal 2 — Frontend :**
```bash
cd frontend
npm run dev
# → http://localhost:3000
```

Ouvrir **http://localhost:3000** dans le navigateur.

> ⚠️ Ne pas utiliser `uvicorn main:app --reload` en production ou pour tester l'export Word — le rechargement automatique peut provoquer des erreurs 502 pendant les redémarrages.

---

## Obtenir les clés API

### Gemini (Google)
1. Aller sur [aistudio.google.com](https://aistudio.google.com)
2. Cliquer sur **Get API key**
3. Copier la clé dans `backend/.env` → `GEMINI_API_KEY`

### Supabase
1. Créer un projet sur [supabase.com](https://supabase.com)
2. Dans **Project Settings → API** :
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_KEY` = `service_role` secret key
3. Lancer les migrations SQL (voir `backend/migrations/` si disponible)

---

## Structure du projet

```
tondiaris/
├── backend/
│   ├── app/
│   │   ├── api/          # Routes FastAPI
│   │   ├── db/           # Accès Supabase
│   │   ├── manager/      # Routeur LLM
│   │   ├── prompts/      # Prompts système
│   │   └── services/     # Logique métier (document.py, etc.)
│   ├── main.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── app/              # Pages Next.js
    ├── components/       # Composants React
    ├── lib/              # Utilitaires
    ├── store/            # État global (Zustand)
    └── .env.local.example
```
