const router   = require("express").Router();
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

const slugify = (value = "") => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

const withSlug = product => ({ ...product, slug: product.slug || slugify(product.name) });

/* ── GET /api/products ─────────────────────────────────────
   Public — le site client l'utilise pour afficher les produits
   ?category=vetements  &published=true  &featured=true  &search=robe
──────────────────────────────────────────────────────────── */
router.get("/", async (req, res) => {
  let query = supabase.from("products").select("*").order("created_at", { ascending: false });

  // Filtre published (site client voit seulement les publiés)
  if (req.query.published === "true")  query = query.eq("published", true);
  if (req.query.published === "false") query = query.eq("published", false);

  if (req.query.category) query = query.eq("category", req.query.category);
  if (req.query.featured === "true") query = query.eq("featured", true);
  if (req.query.search)  query = query.ilike("name", `%${req.query.search}%`);

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ products: (data || []).map(withSlug) });
});

/* ── GET /api/products/slug/:slug ─────────────────────── */
router.get("/slug/:slug", async (req, res) => {
  const { data, error } = await supabase
    .from("products")
    .select("*");

  if (error) return res.status(500).json({ error: error.message });
  const product = (data || []).map(withSlug).find(item => item.slug === req.params.slug);
  if (!product) return res.status(404).json({ error: "Produit introuvable." });

  supabase
    .from("products")
    .update({ views: (product.views ?? 0) + 1 })
    .eq("id", product.id)
    .then(() => {});

  res.json({ product });
});

/* ── GET /api/products/:id ─────────────────────────────── */
router.get("/:id", async (req, res) => {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", req.params.id)
    .single();

  if (error || !data) return res.status(404).json({ error: "Produit introuvable." });

  // Incrémenter les vues en arrière-plan (sans bloquer la réponse)
  supabase
    .from("products")
    .update({ views: (data.views ?? 0) + 1 })
    .eq("id", req.params.id)
    .then(() => {});

  res.json({ product: withSlug(data) });
});

/* ── POST /api/products ────────────────────────────────────
   Dashboard admin uniquement
──────────────────────────────────────────────────────────── */
router.post("/", requireAuth, async (req, res) => {
  const {
    name, description, category, price, old_price, stock,
    badge, images, sizes, colors, published, featured,
  } = req.body;

  if (!name || !price || stock === undefined)
    return res.status(400).json({ error: "name, price et stock sont requis." });
  if (!images?.length)
    return res.status(400).json({ error: "Au moins une image requise." });

  const payload = {
    name:        name.trim(),
    description: description?.trim() ?? null,
    category:    category ?? "vetements",
    price:       Number(price),
    old_price:   old_price ? Number(old_price) : null,
    stock:       Number(stock),
    badge:       badge || null,
    images:      images,            // tableau d'URLs Supabase Storage
    image:       images[0],         // image principale
    sizes:       sizes  ?? [],
    colors:      colors ?? [],
    published:   published ?? true,
    featured:    featured  ?? false,
    views:       0,
    orders_count: 0,
    rating:      0,
    reviews:     0,
  };

  const { data, error } = await supabase
    .from("products")
    .insert(payload)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ product: data });
});

/* ── PATCH /api/products/:id ───────────────────────────── */
router.patch("/:id", requireAuth, async (req, res) => {
  const allowed = [
    "name","description","category","price","old_price","stock",
    "badge","images","image","sizes","colors","published","featured",
  ];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }
  // Recalcule image principale si images modifiées
  if (updates.images?.length) updates.image = updates.images[0];

  const { data, error } = await supabase
    .from("products")
    .update(updates)
    .eq("id", req.params.id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ product: data });
});

/* ── DELETE /api/products/:id ──────────────────────────── */
router.delete("/:id", requireAuth, async (req, res) => {
  // Supprimer les images du Storage en arrière-plan
  const { data: prod } = await supabase
    .from("products")
    .select("images")
    .eq("id", req.params.id)
    .single();

  if (prod?.images?.length) {
    const paths = prod.images.map(url => {
      // Extrait le chemin après /products/
      const match = url.match(/products\/(.+)/);
      return match ? match[1] : null;
    }).filter(Boolean);

    if (paths.length) {
      supabase.storage.from("products").remove(paths).then(() => {});
    }
  }

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", req.params.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

module.exports = router;
