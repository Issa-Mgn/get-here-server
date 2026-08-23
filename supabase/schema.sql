-- ═══════════════════════════════════════════════════════════
--  GetHere — Schéma Supabase
--  À exécuter dans : Supabase Dashboard > SQL Editor
-- ═══════════════════════════════════════════════════════════

-- ── Extensions ──────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ── Nettoyage (si re-run) ────────────────────────────────────
drop table if exists page_views   cascade;
drop table if exists order_items  cascade;
drop table if exists orders       cascade;
drop table if exists products     cascade;
drop table if exists categories   cascade;
drop table if exists admins       cascade;

-- ═══════════════════════════════════════════════════════════
--  ADMINS
-- ═══════════════════════════════════════════════════════════
create table admins (
  id            uuid primary key default uuid_generate_v4(),
  phone         text not null unique,          -- identifiant de connexion
  password_hash text not null,
  name          text not null default 'Admin',
  boutique      text not null default 'GetHere',
  created_at    timestamptz default now()
);

-- Admin par défaut : +22901 29140143 / gethere2026
-- (hash bcrypt de "gethere2026", rounds=12)
insert into admins (phone, password_hash, name, boutique) values
  ('+22901291401 43',
   '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj5iHFGhBqCe',
   'Admin',
   'GetHere');
-- ⚠️  Re-générer ce hash depuis le script seed.js avant le déploiement

-- ═══════════════════════════════════════════════════════════
--  CATÉGORIES
-- ═══════════════════════════════════════════════════════════
create table categories (
  id       text primary key,          -- slug ex: "vetements"
  label    text not null,
  icon     text,                      -- classe Bootstrap Icons
  position smallint default 99
);

insert into categories (id, label, icon, position) values
  ('vetements',   'Vêtements',           'bi-bag',          1),
  ('chaussures',  'Chaussures',          'bi-stars',        2),
  ('perruques',   'Perruques & Mèches',  'bi-gem',          3),
  ('accessoires', 'Bijoux & Accessoires','bi-brilliance',   4),
  ('cosmetiques', 'Cosmétiques',         'bi-droplet',      5),
  ('cuisine',     'Cuisine & Maison',    'bi-house-heart',  6);

-- ═══════════════════════════════════════════════════════════
--  PRODUITS
-- ═══════════════════════════════════════════════════════════
create table products (
  id            uuid primary key default uuid_generate_v4(),
  name          text    not null,
  description   text,
  category      text    references categories(id) on delete set null,
  price         integer not null check (price >= 0),
  old_price     integer check (old_price >= 0),
  stock         integer not null default 0 check (stock >= 0),
  badge         text    check (badge in ('Nouveau','Promo') or badge is null),
  images        text[]  not null default '{}',   -- URLs Supabase Storage
  image         text,                             -- première image (dénormalisé)
  sizes         text[]  default '{}',
  colors        text[]  default '{}',
  published     boolean not null default true,
  featured      boolean not null default false,
  views         integer not null default 0,
  orders_count  integer not null default 0,
  rating        numeric(3,1) default 0,
  reviews       integer default 0,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- Trigger updated_at
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger trg_products_updated
  before update on products
  for each row execute function set_updated_at();

-- Index utiles
create index idx_products_category  on products(category);
create index idx_products_published on products(published);
create index idx_products_featured  on products(featured);

-- ═══════════════════════════════════════════════════════════
--  COMMANDES
-- ═══════════════════════════════════════════════════════════
create table orders (
  id          uuid primary key default uuid_generate_v4(),
  ref         text unique not null,           -- ex: CMD-1724123456789
  customer    text not null,
  phone       text not null,
  city        text,
  items       jsonb not null default '[]',    -- [{name,qty,price,size?,color?,product_id?}]
  total       integer not null check (total >= 0),
  note        text,
  status      text not null default 'en attente'
              check (status in ('en attente','confirmé','en cours','livré','annulé')),
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create trigger trg_orders_updated
  before update on orders
  for each row execute function set_updated_at();

create index idx_orders_status     on orders(status);
create index idx_orders_created_at on orders(created_at desc);

-- ═══════════════════════════════════════════════════════════
--  PAGE VIEWS (pour les stats hebdo)
-- ═══════════════════════════════════════════════════════════
create table page_views (
  date   date    primary key,
  count  integer not null default 0
);

-- Fonction pour incrémenter views d'un produit (appelée via rpc)
create or replace function increment_orders(product_id uuid)
returns void language sql as $$
  update products set orders_count = orders_count + 1 where id = product_id;
$$;

-- ═══════════════════════════════════════════════════════════
--  RLS (Row Level Security)
--  Le backend utilise la service_role key → bypass RLS.
--  On désactive RLS pour simplifier (bucket Storage géré côté API).
-- ═══════════════════════════════════════════════════════════
alter table admins     disable row level security;
alter table categories disable row level security;
alter table products   disable row level security;
alter table orders     disable row level security;
alter table page_views disable row level security;

-- ═══════════════════════════════════════════════════════════
--  Fonction pour incrémenter les visites (upsert atomique)
--  À exécuter dans Supabase > SQL Editor
-- ═══════════════════════════════════════════════════════════
create or replace function increment_page_views(visit_date date)
returns void language plpgsql as $$
begin
  insert into page_views (date, count)
  values (visit_date, 1)
  on conflict (date)
  do update set count = page_views.count + 1;
end;
$$;
