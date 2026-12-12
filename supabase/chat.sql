-- =====================================================================
-- CHAT DA EQUIPE (teste) — só texto
-- Cole tudo no Supabase > SQL Editor > New query > Run.
-- Pode rodar quantas vezes quiser: não apaga mensagens.
-- Pra tirar o chat de vez, use supabase/chat-remover.sql.
-- =====================================================================

create table if not exists public.chat_mensagens (
  id uuid primary key default gen_random_uuid(),
  autor_id uuid references public.perfis(id) on delete set null,
  texto text not null check (char_length(btrim(texto)) between 1 and 2000),
  criado_em timestamptz not null default now()
);
create index if not exists chat_mensagens_criado_em on public.chat_mensagens (criado_em desc);

-- Permissões: só quem está liberado no app lê e escreve.
-- Cada um escreve em nome próprio; apaga a própria mensagem (admin apaga qualquer uma).
-- Ninguém edita mensagem.
alter table public.chat_mensagens enable row level security;
drop policy if exists chat_ver on public.chat_mensagens;
drop policy if exists chat_enviar on public.chat_mensagens;
drop policy if exists chat_apagar on public.chat_mensagens;
create policy chat_ver on public.chat_mensagens for select using (is_ativo());
create policy chat_enviar on public.chat_mensagens for insert
  with check (is_ativo() and autor_id = meu_perfil_id());
create policy chat_apagar on public.chat_mensagens for delete
  using (is_ativo() and (autor_id = meu_perfil_id() or is_admin()));

-- Tempo real: mensagens novas e apagadas aparecem na hora pra todo mundo.
do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_mensagens'
  ) then
    alter publication supabase_realtime add table public.chat_mensagens;
  end if;
end $$;
