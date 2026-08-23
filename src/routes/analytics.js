const router   = require("express").Router();
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

/* ── GET /api/analytics/overview ── admin ─────────────────
   KPIs pour le tableau de bord
──────────────────────────────────────────────────────────── */
router.get("/overview", requireAuth, async (req, res) => {
  const [
    { data: products },
    { data: orders },
  ] = await Promise.all([
    supabase.from("products").select("id, published, views, orders_count"),
    supabase.from("orders").select("id, total, status, created_at"),
  ]);

  const totalRevenue = (orders ?? [])
    .filter(o => o.status === "livré")
    .reduce((s, o) => s + o.total, 0);

  const pending = (orders ?? [])
    .filter(o => o.status === "en attente" || o.status === "confirmé")
    .length;

  const totalViews = (products ?? []).reduce((s, p) => s + (p.views ?? 0), 0);

  res.json({
    totalRevenue,
    totalOrders:    (orders   ?? []).length,
    totalProducts:  (products ?? []).length,
    publishedCount: (products ?? []).filter(p => p.published).length,
    pendingOrders:  pending,
    totalViews,
  });
});

/* ── GET /api/analytics/top-products ── admin ── */
router.get("/top-products", requireAuth, async (req, res) => {
  const limit = Number(req.query.limit) || 8;
  const by    = req.query.by === "orders" ? "orders_count" : "views";

  const { data, error } = await supabase
    .from("products")
    .select("id, name, category, image, views, orders_count")
    .order(by, { ascending: false })
    .limit(limit);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ products: data });
});

/* ── GET /api/analytics/orders-by-status ── admin ── */
router.get("/orders-by-status", requireAuth, async (req, res) => {
  const { data: orders } = await supabase
    .from("orders")
    .select("status");

  const counts = {};
  for (const o of orders ?? []) {
    counts[o.status] = (counts[o.status] ?? 0) + 1;
  }

  res.json({ statusCounts: counts });
});

/* ── GET /api/analytics/weekly ── admin ───────────────────
   Visites & commandes des 7 derniers jours
──────────────────────────────────────────────────────────── */
router.get("/weekly", requireAuth, async (req, res) => {
  // Commandes des 7 derniers jours groupées par jour
  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const { data: orders } = await supabase
    .from("orders")
    .select("created_at")
    .gte("created_at", since.toISOString());

  // Groupe par jour (YYYY-MM-DD)
  const byDay = {};
  for (const o of orders ?? []) {
    const day = o.created_at.slice(0, 10);
    byDay[day] = (byDay[day] ?? 0) + 1;
  }

  // Visites des 7 derniers jours depuis la table page_views
  const { data: views } = await supabase
    .from("page_views")
    .select("date, count")
    .gte("date", since.toISOString().slice(0, 10))
    .order("date", { ascending: true });

  const DAYS = ["Dim","Lun","Mar","Mer","Jeu","Ven","Sam"];
  const result = [];
  for (let i = 6; i >= 0; i--) {
    const d   = new Date();
    d.setDate(d.getDate() - i);
    const key  = d.toISOString().slice(0, 10);
    const label = DAYS[d.getDay()];
    const viewRow = (views ?? []).find(v => v.date === key);
    result.push({
      date:    label,
      orders:  byDay[key]      ?? 0,
      visits:  viewRow?.count  ?? 0,
    });
  }

  res.json({ weekly: result });
});

/* ── POST /api/analytics/visit ── PUBLIC ──────────────────
   Enregistre une visite pour aujourd'hui.
   Appelé depuis le site client à chaque changement de page.
──────────────────────────────────────────────────────────── */
router.post("/visit", async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  // Upsert : incrémente si la date existe, insère sinon
  const { error } = await supabase.rpc("increment_page_views", { visit_date: today });

  if (error) {
    // Fallback manuel si la fonction RPC n'existe pas encore
    const { data: existing } = await supabase
      .from("page_views")
      .select("count")
      .eq("date", today)
      .single();

    if (existing) {
      await supabase
        .from("page_views")
        .update({ count: existing.count + 1 })
        .eq("date", today);
    } else {
      await supabase
        .from("page_views")
        .insert({ date: today, count: 1 });
    }
  }

  res.json({ ok: true });
});

module.exports = router;
