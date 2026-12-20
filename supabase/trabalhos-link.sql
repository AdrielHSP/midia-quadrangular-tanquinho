-- Trabalhos da semana: link opcional (pasta do Drive, vídeo, arte...)
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.

alter table public.trabalhos add column if not exists link text;
alter table public.trabalhos drop constraint if exists trabalhos_link_http;
alter table public.trabalhos add constraint trabalhos_link_http check (link is null or link ~* '^https?://');

-- Só o admin muda o link (responsável continua só marcando como feito)
create or replace function public.proteger_trabalho() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and (new.titulo <> old.titulo or new.descricao is distinct from old.descricao
      or new.responsavel_id is distinct from old.responsavel_id or new.responsaveis is distinct from old.responsaveis
      or new.prazo is distinct from old.prazo or new.link is distinct from old.link) then
    raise exception 'Somente o admin pode editar o trabalho';
  end if;
  return new;
end $$;

-- Avisa a API do Supabase da coluna nova
notify pgrst, 'reload schema';
