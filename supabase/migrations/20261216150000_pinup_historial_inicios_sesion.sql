-- Más datos del usuario inscrito
alter table public.profiles
  add column if not exists email_verified boolean,
  add column if not exists avatar_url text,
  add column if not exists login_count integer not null default 0,
  add column if not exists pin_created_at timestamptz;

-- Historial: una fila por cada inicio de sesión
create table public.login_events (
  id          bigint generated always as identity primary key,
  user_id     text not null references public.profiles(user_id) on delete cascade,
  auth_method text,                       -- GoogleOAuth, Password, ...
  session_id  text,                       -- sid del token de WorkOS
  device      text,                       -- navegador / sistema (user agent)
  created_at  timestamptz not null default now()
);
create index login_events_user_time on public.login_events (user_id, created_at desc);
create unique index login_events_session on public.login_events (session_id) where session_id is not null;

alter table public.login_events enable row level security;
revoke all on public.login_events from anon, authenticated;

-- Vista para revisar usuarios inscritos desde el panel de Supabase
create view public.usuarios_inscritos with (security_invoker = true) as
select p.user_id, p.email, p.first_name, p.last_name, p.auth_method,
       p.created_at as inscrito, p.last_login_at as ultimo_inicio, p.login_count as inicios,
       p.pin_created_at is not null as tiene_pin,
       (select count(*) from public.user_docs d where d.user_id = p.user_id and d.kind in ('g','i')) as movimientos
from public.profiles p;
revoke all on public.usuarios_inscritos from anon, authenticated;
