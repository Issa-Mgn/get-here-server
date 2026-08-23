const router  = require("express").Router();
const bcrypt  = require("bcryptjs");
const jwt     = require("jsonwebtoken");
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

/* ── POST /api/auth/login ──────────────────────────────── */
router.post("/login", async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password)
    return res.status(400).json({ error: "Numéro et mot de passe requis." });

  // Normalise le numéro (retire les espaces)
  const normalized = phone.replace(/\s/g, "");

  const { data: admin, error } = await supabase
    .from("admins")
    .select("*")
    .eq("phone", normalized)
    .single();

  if (error || !admin)
    return res.status(401).json({ error: "Numéro ou mot de passe incorrect." });

  const valid = await bcrypt.compare(password, admin.password_hash);
  if (!valid)
    return res.status(401).json({ error: "Numéro ou mot de passe incorrect." });

  const token = jwt.sign(
    { id: admin.id, phone: admin.phone, name: admin.name },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.json({
    token,
    admin: { id: admin.id, phone: admin.phone, name: admin.name, boutique: admin.boutique },
  });
});

/* ── GET /api/auth/me ──────────────────────────────────── */
router.get("/me", requireAuth, async (req, res) => {
  const { data: admin } = await supabase
    .from("admins")
    .select("id, phone, name, boutique")
    .eq("id", req.admin.id)
    .single();

  if (!admin) return res.status(404).json({ error: "Admin introuvable." });
  res.json({ admin });
});

/* ── PATCH /api/auth/profile ───────────────────────────── */
router.patch("/profile", requireAuth, async (req, res) => {
  const { name, boutique, phone } = req.body;
  const updates = {};
  if (name)    updates.name    = name.trim();
  if (boutique) updates.boutique = boutique.trim();
  if (phone)   updates.phone   = phone.replace(/\s/g, "");

  const { data, error } = await supabase
    .from("admins")
    .update(updates)
    .eq("id", req.admin.id)
    .select("id, phone, name, boutique")
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.json({ admin: data });
});

/* ── POST /api/auth/register ───────────────────────────────
   Crée un nouvel admin — réservé aux admins connectés (JWT requis)
──────────────────────────────────────────────────────────── */
router.post("/register", requireAuth, async (req, res) => {
  const { phone, password, name, boutique } = req.body;

  if (!phone || !password)
    return res.status(400).json({ error: "phone et password sont requis." });
  if (password.length < 6)
    return res.status(400).json({ error: "Minimum 6 caractères." });

  const normalized = phone.replace(/\s/g, "");

  // Vérifie si le numéro existe déjà
  const { data: existing } = await supabase
    .from("admins")
    .select("id")
    .eq("phone", normalized)
    .single();

  if (existing)
    return res.status(409).json({ error: "Ce numéro est déjà utilisé." });

  const hash = await bcrypt.hash(password, 12);

  const { data, error } = await supabase
    .from("admins")
    .insert({
      phone:         normalized,
      password_hash: hash,
      name:          name?.trim()     || "Admin",
      boutique:      boutique?.trim() || "GetHere",
    })
    .select("id, phone, name, boutique")
    .single();

  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ admin: data });
});

/* ── PATCH /api/auth/password ──────────────────────────── */
router.patch("/password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword)
    return res.status(400).json({ error: "Champs requis." });
  if (newPassword.length < 6)
    return res.status(400).json({ error: "Minimum 6 caractères." });

  const { data: admin } = await supabase
    .from("admins")
    .select("password_hash")
    .eq("id", req.admin.id)
    .single();

  const valid = await bcrypt.compare(currentPassword, admin.password_hash);
  if (!valid) return res.status(401).json({ error: "Mot de passe actuel incorrect." });

  const hash = await bcrypt.hash(newPassword, 12);
  const { error } = await supabase
    .from("admins")
    .update({ password_hash: hash })
    .eq("id", req.admin.id);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

module.exports = router;
