-- =====================================================================
-- CHAT: QUEM VISUALIZOU (só o admin vê)
-- Rode DEPOIS do supabase/chat.sql. Cole no Supabase > SQL Editor > Run.
-- Pode rodar quantas vezes quiser: não apaga nada.
-- =====================================================================

-- Uma linha por pessoa: até qual mensagem ela já viu e quando abriu o chat pela última vez.
create table if not exists public.chat_leituras (
  perfil_id uuid primary key references public.perfis(id) on delete cascade,
  lido_ate timestamptz not null,
  visto_em timestamptz not null default now()
);

-- Permissões: cada um lê e grava só a própria leitura; só o admin lê a de todo mundo.
alter table public.chat_leituras enable row level security;
drop policy if exists chat_leituras_ver on public.chat_leituras;
drop policy if exists chat_leituras_criar on public.chat_leituras;
drop policy if exists chat_leituras_atualizar on public.chat_leituras;
create policy chat_leituras_ver on public.chat_leituras for select
  using (perfil_id = meu_perfil_id() or is_admin());
create policy chat_leituras_criar on public.chat_leituras for insert
  with check (is_ativo() and perfil_id = meu_perfil_id());
create policy chat_leituras_atualizar on public.chat_leituras for update
  using (perfil_id = meu_perfil_id()) with check (is_ativo() and perfil_id = meu_perfil_id());

-- Marca como visto até a mensagem informada (nunca volta pra trás).
-- Roda com as permissões de quem chamou, então as regras acima valem.
create or replace function public.chat_marcar_lido(ate timestamptz) returns void
language sql security invoker set search_path = public as $$
  insert into chat_leituras (perfil_id, lido_ate, visto_em)
  values (meu_perfil_id(), least(ate, now()), now())
  on conflict (perfil_id) do update
    set lido_ate = greatest(chat_leituras.lido_ate, excluded.lido_ate), visto_em = now();
$$;

-- Tempo real: o admin vê o "visto por" atualizar na hora (os outros não recebem as leituras alheias).
do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_leituras'
  ) then
    alter publication supabase_realtime add table public.chat_leituras;
  end if;
end $$;
