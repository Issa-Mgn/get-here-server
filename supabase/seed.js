/**
 * Génère le hash bcrypt pour le mot de passe admin
 * et affiche le UPDATE SQL à exécuter dans Supabase.
 *
 * Usage : node supabase/seed.js
 */
require("dotenv").config({ path: "../.env" });
const bcrypt = require("bcryptjs");

const PASSWORD = process.env.ADMIN_PASSWORD || "gethere2026";
const PHONE    = process.env.ADMIN_PHONE    || "+22901291401 43";

(async () => {
  const hash = await bcrypt.hash(PASSWORD, 12);
  console.log("\n✅  Hash généré pour le mot de passe :", PASSWORD);
  console.log("\nExecute ce SQL dans Supabase > SQL Editor :\n");
  console.log(`UPDATE admins SET password_hash = '${hash}' WHERE phone = '${PHONE}';\n`);
})();
