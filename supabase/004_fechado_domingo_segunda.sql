alter table public.slots add constraint slots_fechado_dom_seg check (extract(dow from date) not in (0, 1));
