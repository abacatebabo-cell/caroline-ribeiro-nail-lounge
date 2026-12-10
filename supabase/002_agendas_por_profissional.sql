alter table public.slots add column pro text not null default 'unha' check (pro in ('unha','cilios'));
alter table public.slots drop constraint slots_date_time_key;
alter table public.slots add constraint slots_date_time_pro_key unique (date, time, pro);
alter table public.admins add column pro text not null default 'unha' check (pro in ('unha','cilios'));
alter table public.bookings drop constraint bookings_kind_check;
alter table public.bookings add constraint bookings_kind_check check (kind in ('Aplicação','Manutenção','Brasileiro','Egípcio','Mega brasileiro','Mega egípcio'));

create function public.my_pro() returns text
language sql stable security definer set search_path = ''
as $$ select pro from public.admins where user_id = (select auth.uid()) $$;
revoke all on function public.my_pro() from public, anon;
grant execute on function public.my_pro() to authenticated;

alter policy slots_insert on public.slots with check (pro = (select public.my_pro()));
alter policy slots_update on public.slots using (pro = (select public.my_pro())) with check (pro = (select public.my_pro()));
alter policy slots_delete on public.slots using (pro = (select public.my_pro()));
alter policy bookings_admin on public.bookings using (exists (select 1 from public.slots s where s.id = slot_id and s.pro = (select public.my_pro())));

create or replace function public.book_slot(p_slot uuid, p_name text, p_phone text, p_kind text, p_notes text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if char_length(v_phone) not between 10 and 13 then
    raise exception 'Informe o WhatsApp com DDD.';
  end if;
  if (select count(*) from public.bookings b join public.slots s on s.id = b.slot_id
      where b.phone = v_phone and s.status = 'aguardando') >= 2 then
    raise exception 'Você já tem horários aguardando confirmação. Envie o comprovante no WhatsApp.';
  end if;
  update public.slots set status = 'aguardando'
   where id = p_slot and status = 'livre'
     and (date + time) > (now() at time zone 'America/Sao_Paulo')
     and ((pro = 'unha' and p_kind in ('Aplicação','Manutenção'))
       or (pro = 'cilios' and p_kind in ('Brasileiro','Egípcio','Mega brasileiro','Mega egípcio')));
  if not found then
    raise exception 'Este horário acabou de ser ocupado. Escolha outro.';
  end if;
  insert into public.bookings (slot_id, name, phone, kind, notes)
  values (p_slot, trim(p_name), v_phone, p_kind, nullif(trim(p_notes), ''));
end $$;
