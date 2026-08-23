# GetHere API

Backend REST pour le site GetHere et son tableau de bord admin.
**Stack : Node.js + Express + Supabase + Supabase Storage**
**Hébergement : Render (free) | Keep-alive : UptimeRobot**

---

## Structure

```
server/
├── index.js                  — Point d'entrée Express
├── .env.example              — Variables d'environnement
├── src/
│   ├── config/
│   │   └── supabase.js       — Client Supabase (service role)
│   ├── middleware/
│   │   └── auth.js           — Vérification JWT
│   └── routes/
│       ├── auth.js           — Login, profil, mot de passe
│       ├── products.js       — CRUD produits
│       ├── categories.js     — CRUD catégories
│       ├── orders.js         — Commandes (public POST, admin GET/PATCH)
│       ├── upload.js         — Upload images → Supabase Storage
│       └── analytics.js      — KPIs, top produits, stats
└── supabase/
    ├── schema.sql            — Toutes les tables (à exécuter 1 fois)
    ├── storage.sql           — Config bucket Storage
    └── seed.js               — Génère le hash du mot de passe admin
```

---

## Endpoints

### Auth
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| POST | `/api/auth/login` | Non | Connexion → retourne JWT |
| GET | `/api/auth/me` | JWT | Profil admin connecté |
| PATCH | `/api/auth/profile` | JWT | Modifier nom/boutique/tél |
| PATCH | `/api/auth/password` | JWT | Changer le mot de passe |

### Produits
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| GET | `/api/products` | Non | Liste (avec filtres) |
| GET | `/api/products/:id` | Non | Détail + incrément vues |
| POST | `/api/products` | JWT | Créer un produit |
| PATCH | `/api/products/:id` | JWT | Modifier un produit |
| DELETE | `/api/products/:id` | JWT | Supprimer + images Storage |

Paramètres GET : `?published=true&category=vetements&featured=true&search=robe`

### Catégories
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| GET | `/api/categories` | Non | Liste triée |
| POST | `/api/categories` | JWT | Créer une catégorie |
| DELETE | `/api/categories/:id` | JWT | Supprimer |

### Commandes
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| GET | `/api/orders` | JWT | Liste paginée (admin) |
| GET | `/api/orders/:id` | JWT | Détail |
| POST | `/api/orders` | Non | Nouvelle commande (site client) |
| PATCH | `/api/orders/:id/status` | JWT | Changer le statut |

### Upload
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| POST | `/api/upload/images` | JWT | Upload 1–3 images → URLs |
| DELETE | `/api/upload/image` | JWT | Supprimer une image |

### Analytics
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| GET | `/api/analytics/overview` | JWT | KPIs dashboard |
| GET | `/api/analytics/top-products` | JWT | Top vues/commandes |
| GET | `/api/analytics/orders-by-status` | JWT | Répartition statuts |
| GET | `/api/analytics/weekly` | JWT | Visites & commandes 7j |

### Health
| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/` | Status + timestamp |
| GET | `/health` | `{ status: "ok" }` |

---

## 1 — Setup Supabase

### Créer le projet
1. Va sur [supabase.com](https://supabase.com) → New project
2. Note l'**URL** et la **service_role key** (Settings > API)

### Créer les tables
1. Supabase Dashboard → **SQL Editor**
2. Colle et exécute `supabase/schema.sql`

### Créer le bucket Storage
1. Supabase → **Storage** → New bucket
2. Nom : `products` | **Public : ON**
3. Exécute `supabase/storage.sql` dans SQL Editor

### Générer le hash du mot de passe admin
```bash
cd server
node supabase/seed.js
# Copie le UPDATE SQL affiché et exécute-le dans Supabase SQL Editor
```

---

## 2 — Variables d'environnement

Copie `.env.example` en `.env` et remplis :

```env
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...
JWT_SECRET=un_secret_long_et_aleatoire_min_32_chars
PORT=3001
NODE_ENV=production
ALLOWED_ORIGINS=https://get-here.netlify.app,https://gethere-admin.netlify.app
```

---

## 3 — Lancer en local

```bash
cd server
npm install
npm run dev        # nodemon
# ou
npm start          # node
```

---

## 4 — Déploiement sur Render

1. Push le dossier `server/` sur GitHub (repo séparé ou même repo)
2. [render.com](https://render.com) → New → **Web Service**
3. Paramètres :
   - **Root Directory** : `server`
   - **Build Command** : `npm install`
   - **Start Command** : `node index.js`
   - **Instance type** : Free
4. Ajoute les variables d'environnement (onglet Environment) :
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`
   - `NODE_ENV=production`
   - `ALLOWED_ORIGINS=https://get-here.netlify.app,https://gethere-admin.netlify.app`
5. Deploy → note l'URL ex: `https://gethere-api.onrender.com`

---

## 5 — UptimeRobot (keep-alive Render free)

Le plan gratuit de Render endort le serveur après 15 min d'inactivité.
UptimeRobot le ping toutes les 5 min pour le garder actif.

1. [uptimerobot.com](https://uptimerobot.com) → Create Monitor
2. **Monitor Type** : HTTP(s)
3. **URL** : `https://gethere-api.onrender.com/health`
4. **Monitoring Interval** : 5 minutes
5. Save → le serveur ne s'endormira plus

---

## 6 — Mettre à jour les frontends

Une fois l'API déployée, remplace dans le dashboard et le site :

**dashboard** `src/data/store.js` → ajoute :
```js
export const API_URL = "https://gethere-api.onrender.com";
```

**gethere** `src/data/products.js` → remplacer les données statiques par des appels `fetch`.

> La migration frontend (localStorage → API) est l'étape suivante.
