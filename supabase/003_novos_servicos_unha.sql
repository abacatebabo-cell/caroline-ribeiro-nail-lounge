-- Depois da 002: libera os novos serviços de unha.
-- A função book_slot é a da 002 com esta lista de serviços de unha:
-- 'Aplicação','Manutenção','Blindagem','Esmaltação em gel (mão)','Esmaltação em gel (pé)','Esmaltação em gel (pé e mão)'
alter table public.bookings drop constraint bookings_kind_check;
alter table public.bookings add constraint bookings_kind_check check (kind in ('Aplicação','Manutenção','Blindagem','Esmaltação em gel (mão)','Esmaltação em gel (pé)','Esmaltação em gel (pé e mão)','Brasileiro','Egípcio','Mega brasileiro','Mega egípcio'));
do $$ begin
  execute replace(pg_get_functiondef('public.book_slot(uuid,text,text,text,text)'::regprocedure),
    $a$p_kind in ('Aplicação','Manutenção'))$a$,
    $b$p_kind in ('Aplicação','Manutenção','Blindagem','Esmaltação em gel (mão)','Esmaltação em gel (pé)','Esmaltação em gel (pé e mão)'))$b$);
end $$;
