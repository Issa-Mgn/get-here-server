require("dotenv").config();
const express  = require("express");
const cors     = require("cors");

const authRoutes       = require("./src/routes/auth");
const productsRoutes   = require("./src/routes/products");
const categoriesRoutes = require("./src/routes/categories");
const ordersRoutes     = require("./src/routes/orders");
const uploadRoutes     = require("./src/routes/upload");
const analyticsRoutes  = require("./src/routes/analytics");

const app  = express();
const PORT = process.env.PORT || 3001;

/* ── CORS ─────────────────────────────────────────────── */
const allowed = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    // Autorise les appels sans origin (Postman, Render health checks…)
    if (!origin || allowed.includes(origin)) return cb(null, true);
    cb(new Error(`CORS bloqué pour : ${origin}`));
  },
  credentials: true,
}));

/* ── Body parsers ─────────────────────────────────────── */
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

/* ── Health check — UptimeRobot ping ─────────────────── */
app.get("/", (_, res) => res.json({ status: "ok", app: "GetHere API", ts: new Date() }));
app.get("/health", (_, res) => res.json({ status: "ok" }));

/* ── Routes ───────────────────────────────────────────── */
app.use("/api/auth",       authRoutes);
app.use("/api/products",   productsRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/orders",     ordersRoutes);
app.use("/api/upload",     uploadRoutes);
app.use("/api/analytics",  analyticsRoutes);

/* ── 404 ──────────────────────────────────────────────── */
app.use((_, res) => res.status(404).json({ error: "Route introuvable." }));

/* ── Erreur globale ───────────────────────────────────── */
app.use((err, _, res, __) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Erreur serveur." });
});

app.listen(PORT, () => {
  console.log(`✅  GetHere API démarrée sur http://localhost:${PORT}`);
});
