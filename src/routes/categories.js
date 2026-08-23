const router   = require("express").Router();
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

/* ── GET /api/categories ── public ── */
router.get("/", async (req, res) => {
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("position", { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json({ categories: data });
});

/* ── POST /api/categories ── admin ── */
router.post("/", requireAuth, async (req, res) => {
  const { label, icon } = req.body;
  if (!label?.trim()) return res.status(400).json({ error: "label requis." });

  // Génère un id slug depuis le label
  const id = label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  // Vérifie si l'id existe déjà
  const { data: existing } = await supabase
    .from("categories")
    .select("id")
    .eq("id", id)
    .single();

  if (existing) return res.status(409).json({ error: "Cette catégorie existe déjà." });

  const { data, error } = await supabase
    .from("categories")
    .insert({ id, label: label.trim(), icon: icon ?? null })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ category: data });
});

/* ── DELETE /api/categories/:id ── admin ── */
router.delete("/:id", requireAuth, async (req, res) => {
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", req.params.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

module.exports = router;
