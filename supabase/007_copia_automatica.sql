-- Cópia automática (de hora em hora, só quando muda). Fica no próprio banco, em copias.historico.
create extension if not exists pg_cron;
create schema copias;
revoke all on schema copias from public, anon, authenticated;
create table copias.historico (feita_em timestamptz primary key default now(), dados jsonb not null);
alter table copias.historico enable row level security;
create function copias.copiar() returns void language sql set search_path = ''
as $$
  with atual as (select jsonb_build_object(
      'slots', (select coalesce(jsonb_agg(to_jsonb(s) order by s.id), '[]') from public.slots s),
      'bookings', (select coalesce(jsonb_agg(to_jsonb(b) order by b.slot_id), '[]') from public.bookings b),
      'admins', (select coalesce(jsonb_agg(to_jsonb(a) order by a.user_id), '[]') from public.admins a)) as dados)
  insert into copias.historico (dados) select dados from atual
  where dados is distinct from (select h.dados from copias.historico h order by h.feita_em desc limit 1);
$$;
select cron.schedule('copia-do-banco', '23 * * * *', 'select copias.copiar()');
