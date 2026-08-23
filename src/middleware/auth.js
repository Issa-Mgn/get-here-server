const jwt = require("jsonwebtoken");

/**
 * Middleware — vérifie le JWT dans le header Authorization: Bearer <token>
 * Attache req.admin = { id, phone, name } si valide.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token manquant." });
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Token invalide ou expiré." });
  }
}

module.exports = { requireAuth };
