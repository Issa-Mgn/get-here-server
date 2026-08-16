-- ═══════════════════════════════════════════════════════════
--  Supabase Storage — bucket "products"
--  À exécuter dans Supabase Dashboard > SQL Editor
--  après avoir créé le bucket via l'interface.
-- ═══════════════════════════════════════════════════════════

-- 1. Créer le bucket public "products" (Storage > New bucket)
--    Name: products   Public: ON

-- 2. Politique : lecture publique (tout le monde peut voir les images)
insert into storage.policies (name, bucket_id, definition)
values (
  'Public read',
  'products',
  '{"operation":"SELECT","role":"anon"}'
) on conflict do nothing;

-- 3. L'upload/delete se fait via la service_role key côté API
--    → pas besoin de politique supplémentaire
