const router   = require("express").Router();
const multer   = require("multer");
const sharp    = require("sharp");
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");

// Multer — stockage en mémoire, max 5MB par fichier, max 3 fichiers
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (_, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Seules les images sont acceptées."));
  },
});

/* ── POST /api/upload/images ── admin ─────────────────────
   Reçoit 1 à 3 images, les compresse avec sharp,
   les upload dans Supabase Storage bucket "products",
   retourne les URLs publiques.
──────────────────────────────────────────────────────────── */
router.post(
  "/images",
  requireAuth,
  upload.array("images", 3),
  async (req, res) => {
    if (!req.files?.length)
      return res.status(400).json({ error: "Aucune image reçue." });

    const urls = [];

    for (const file of req.files) {
      try {
        // Compresse et redimensionne en WebP (max 800px, qualité 80)
        const buffer = await sharp(file.buffer)
          .resize({ width: 800, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();

        const filename = `${Date.now()}_${Math.random().toString(36).slice(2)}.webp`;
        const path     = `products/${filename}`;

        const { error } = await supabase.storage
          .from("products")
          .upload(path, buffer, {
            contentType: "image/webp",
            cacheControl: "3600",
            upsert: false,
          });

        if (error) throw error;

        const { data: { publicUrl } } = supabase.storage
          .from("products")
          .getPublicUrl(path);

        urls.push(publicUrl);
      } catch (err) {
        return res.status(500).json({ error: `Upload échoué : ${err.message}` });
      }
    }

    res.json({ urls });
  }
);

/* ── DELETE /api/upload/image ── admin ────────────────────
   Supprime une image du Storage
   body: { url: "https://..." }
──────────────────────────────────────────────────────────── */
router.delete("/image", requireAuth, async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "url requis." });

  // Extrait le chemin depuis l'URL publique Supabase
  const match = url.match(/\/storage\/v1\/object\/public\/products\/(.+)/);
  if (!match) return res.status(400).json({ error: "URL Supabase invalide." });

  const { error } = await supabase.storage
    .from("products")
    .remove([`products/${match[1]}`]);

  if (error) return res.status(500).json({ error: error.message });
  res.json({ success: true });
});

module.exports = router;
