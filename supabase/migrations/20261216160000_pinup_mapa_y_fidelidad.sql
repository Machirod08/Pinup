-- Universidad de cada usuario
alter table public.profiles add column if not exists university text
  check (university in ('andes','javeriana','sabana','rosario','bosque','externado'));

-- Lugares cerca de cada universidad (datos de OpenStreetMap + lo que edite el dueño).
-- Los datos iniciales están en supabase/seed/places.json.
create table public.places (
  id             text primary key,               -- id de OpenStreetMap (n123, w456)
  category       text not null check (category in ('comida','gasolina','parqueadero')),
  kind           text,
  name           text not null,
  cuisine        text,
  brand          text,
  lat            double precision not null,
  lon            double precision not null,
  address        text,
  opening_hours  text,
  fee            text,
  zones          text[] not null default '{}',
  price_ref      integer,                        -- precio de referencia (almuerzo, galón u hora), lo pone el dueño
  price_note     text,
  discount       text,                           -- ej: "15% con carné estudiantil"
  discount_days  text,                           -- ej: "Lunes a miércoles"
  loyalty        boolean not null default false, -- tiene tarjeta de fidelidad en Pinup
  stamps_needed  integer not null default 10,
  reward         text,
  store_pin_salt text,                           -- PIN de la tienda: PBKDF2-SHA256, 100.000 iteraciones
  store_pin_hash text,
  updated_at     timestamptz not null default now()
);
create index places_zones on public.places using gin (zones);

-- Calificaciones y precios que reportan los estudiantes (una por usuario y lugar)
create table public.place_reviews (
  user_id    text not null references public.profiles(user_id) on delete cascade,
  place_id   text not null references public.places(id) on delete cascade,
  stars      smallint check (stars between 1 and 5),
  price      integer check (price between 0 and 1000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index place_reviews_place on public.place_reviews (place_id);

create view public.place_stats with (security_invoker = true) as
select place_id,
       round(avg(stars)::numeric, 1) as stars,
       count(stars) as n_stars,
       percentile_cont(0.5) within group (order by price) filter (where price is not null) as price,
       count(price) as n_prices
from public.place_reviews group by place_id;

-- Tarjetas de fidelidad
create table public.loyalty_cards (
  user_id    text not null references public.profiles(user_id) on delete cascade,
  place_id   text not null references public.places(id) on delete cascade,
  stamps     integer not null default 0,
  redeemed   integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create table public.loyalty_events (
  id         bigint generated always as identity primary key,
  user_id    text not null references public.profiles(user_id) on delete cascade,
  place_id   text not null references public.places(id) on delete cascade,
  kind       text not null check (kind in ('stamp','redeem','fail')),
  created_at timestamptz not null default now()
);
create index loyalty_events_user_place on public.loyalty_events (user_id, place_id, created_at desc);
create index loyalty_events_place on public.loyalty_events (place_id);

alter table public.places         enable row level security;
alter table public.place_reviews  enable row level security;
alter table public.loyalty_cards  enable row level security;
alter table public.loyalty_events enable row level security;
revoke all on public.places, public.place_reviews, public.loyalty_cards, public.loyalty_events, public.place_stats from anon, authenticated;
