alter table public.bookings alter column phone drop not null;

create function public.admin_book(p_slot uuid, p_name text, p_kind text, p_phone text default '', p_notes text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null and char_length(v_phone) not between 10 and 13 then
    raise exception 'WhatsApp incompleto: coloque com DDD ou deixe em branco.';
  end if;
  update public.slots set status = 'confirmado'
   where id = p_slot and status = 'livre'
     and pro = (select public.my_pro())
     and (pro = 'cilios') = (p_kind in ('Brasileiro','Egípcio','Mega brasileiro','Mega egípcio'));
  if not found then
    raise exception 'Este horário não está mais livre.';
  end if;
  insert into public.bookings (slot_id, name, phone, kind, notes)
  values (p_slot, trim(p_name), v_phone, p_kind, nullif(trim(p_notes), ''));
end $$;
revoke all on function public.admin_book(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_book(uuid, text, text, text, text) to authenticated;
