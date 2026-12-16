-- Comentarios de los estudiantes sobre cada lugar (junto con sus estrellas y el precio que pagaron).
alter table public.place_reviews
  add column if not exists comment text check (char_length(comment) <= 240);

create index if not exists place_reviews_place_comment
  on public.place_reviews (place_id, updated_at desc) where comment is not null;

-- La vista suma cuántos comentarios tiene cada lugar (columna nueva al final).
create or replace view public.place_stats with (security_invoker = true) as
select place_id,
       round(avg(stars)::numeric, 1) as stars,
       count(stars) as n_stars,
       percentile_cont(0.5) within group (order by price) filter (where price is not null) as price,
       count(price) as n_prices,
       count(comment) as n_comments
from public.place_reviews group by place_id;

revoke all on public.place_stats from anon, authenticated;
