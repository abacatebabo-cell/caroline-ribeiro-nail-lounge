create table public.slots (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  time time not null,
  status text not null default 'livre' check (status in ('livre','aguardando','confirmado','bloqueado')),
  unique (date, time)
);

-- Dados pessoais ficam separados: o público só enxerga a tabela slots.
create table public.bookings (
  slot_id uuid primary key references public.slots(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (char_length(phone) between 10 and 13),
  kind text not null check (kind in ('Aplicação','Manutenção')),
  notes text check (char_length(notes) <= 300),
  created_at timestamptz not null default now()
);
create index bookings_phone_idx on public.bookings (phone);

create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade);

alter table public.slots enable row level security;
alter table public.bookings enable row level security;
alter table public.admins enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create policy slots_read on public.slots for select to anon, authenticated using (true);
create policy slots_insert on public.slots for insert to authenticated with check ((select public.is_admin()));
create policy slots_update on public.slots for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy slots_delete on public.slots for delete to authenticated using ((select public.is_admin()));
create policy bookings_admin on public.bookings for select to authenticated using ((select public.is_admin()));

revoke all on public.slots, public.bookings, public.admins from anon, authenticated;
grant select on public.slots to anon, authenticated;
grant insert, update, delete on public.slots to authenticated;
grant select on public.bookings to authenticated;

-- Liberar ou bloquear um horário apaga o agendamento dele.
create function public.clear_booking() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin
  if new.status in ('livre','bloqueado') then delete from public.bookings where slot_id = new.id; end if;
  return new;
end $$;
revoke all on function public.clear_booking() from public, anon, authenticated;
create trigger slots_clear_booking after update of status on public.slots
  for each row execute function public.clear_booking();

-- Único jeito de o público escrever no banco.
create function public.book_slot(p_slot uuid, p_name text, p_phone text, p_kind text, p_notes text default '')
returns void language plpgsql security definer set search_path = ''
as $$
declare v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if char_length(v_phone) not between 10 and 13 then
    raise exception 'Informe o WhatsApp com DDD.';
  end if;
  -- shortcut: limite por telefone não barra quem inventa números; usar captcha se houver abuso
  if (select count(*) from public.bookings b join public.slots s on s.id = b.slot_id
      where b.phone = v_phone and s.status = 'aguardando') >= 2 then
    raise exception 'Você já tem horários aguardando confirmação. Envie o comprovante no WhatsApp.';
  end if;
  update public.slots set status = 'aguardando'
   where id = p_slot and status = 'livre'
     and (date + time) > (now() at time zone 'America/Sao_Paulo');
  if not found then
    raise exception 'Este horário acabou de ser ocupado. Escolha outro.';
  end if;
  insert into public.bookings (slot_id, name, phone, kind, notes)
  values (p_slot, trim(p_name), v_phone, p_kind, nullif(trim(p_notes), ''));
end $$;
revoke all on function public.book_slot(uuid, text, text, text, text) from public;
grant execute on function public.book_slot(uuid, text, text, text, text) to anon, authenticated;
