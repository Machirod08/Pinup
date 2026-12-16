-- Usuarios de Pinup (vienen de WorkOS: Google o correo y contraseña)
create table public.profiles (
  user_id      text primary key,               -- id de WorkOS (user_...)
  email        text,
  first_name   text,
  last_name    text,
  auth_method  text,                           -- GoogleOAuth, Password, ...
  created_at   timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

-- Datos de cada usuario: mesada, gastos, ingresos, fijos, PIN (hash), etc.
create table public.user_docs (
  user_id    text not null references public.profiles(user_id) on delete cascade,
  id         text not null,
  kind       text not null check (kind in ('cfg','map','acct','g','i','f')),
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index user_docs_user_kind on public.user_docs (user_id, kind);

-- Solo la función del servidor (service role) puede leer o escribir:
-- RLS activo y sin políticas = el navegador no tiene acceso directo.
alter table public.profiles  enable row level security;
alter table public.user_docs enable row level security;
revoke all on public.profiles, public.user_docs from anon, authenticated;
