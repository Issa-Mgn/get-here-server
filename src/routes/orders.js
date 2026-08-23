const router   = require("express").Router();
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

const VALID_STATUS = ["en attente", "confirmé", "en cours", "livré", "annulé"];

/* ── GET /api/orders ── admin ─────────────────────────────
   ?status=livré  &search=CMD-001  &page=1  &limit=50
──────────────────────────────────────────────────────────── */
router.get("/", requireAuth, async (req, res) => {
  const page  = Math.max(1, Number(req.query.page)  || 1);
  const limit = Math.min(100, Number(req.query.limit) || 50);
  const from  = (page - 1) * limit;

  let query = supabase
    .from("orders")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + limit - 1);

  if (req.query.status && req.query.status !== "tous")
    query = query.eq("status", req.query.status);

  if (req.query.search) {
    const s = req.query.search;
    query = query.or(`customer.ilike.%${s}%,ref.ilike.%${s}%`);
  }

  const { data, error, count } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ orders: data, total: count, page, limit });
});

/* ── GET /api/orders/:id ── admin ── */
router.get("/:id", requireAuth, async (req, res) => {
  const param  = req.params.id;
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param);

  let query = supabase.from("orders").select("*");
  query = isUUID ? query.eq("id", param) : query.eq("ref", param);

  const { data, error } = await query.single();
  if (error || !data) return res.status(404).json({ error: "Commande introuvable." });
  res.json({ order: data });
});

/* ── POST /api/orders ── PUBLIC ───────────────────────────
   Appelé depuis le site client quand un client passe commande
──────────────────────────────────────────────────────────── */
router.post("/", async (req, res) => {
  const { customer, phone, city, items, total, note } = req.body;

  if (!customer || !phone || !items?.length || !total)
    return res.status(400).json({ error: "customer, phone, items et total sont requis." });

  // Génère une ref ex: CMD-1724123456789
  const ref = `CMD-${Date.now()}`;

  const payload = {
    ref,
    customer: customer.trim(),
    phone:    phone.replace(/\s/g, ""),
    city:     city?.trim() ?? null,
    items,          // [{ name, qty, price, size?, color? }]
    total:    Number(total),
    note:     note?.trim() ?? null,
    status:   "en attente",
  };

  const { data, error } = await supabase
    .from("orders")
    .insert(payload)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });

  // Incrémenter orders_count pour chaque produit commandé (best effort)
  for (const item of items) {
    if (item.product_id) {
      supabase.rpc("increment_orders", { product_id: item.product_id }).then(() => {});
    }
  }

  res.status(201).json({ order: data });
});

/* ── PATCH /api/orders/:id/status ── admin ── */
router.patch("/:id/status", requireAuth, async (req, res) => {
  const { status } = req.body;
  if (!VALID_STATUS.includes(status))
    return res.status(400).json({ error: `Statut invalide. Valeurs: ${VALID_STATUS.join(", ")}` });

  const param = req.params.id;

  // UUID v4 = 36 chars avec tirets ex: 3c03b9d8-57b4-4d6b-97cb-bea517c89081
  // ref      = CMD-xxx
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param);

  let query = supabase.from("orders").update({ status });
  query = isUUID ? query.eq("id", param) : query.eq("ref", param);

  const { data, error } = await query.select().single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ order: data });
});

module.exports = router;
