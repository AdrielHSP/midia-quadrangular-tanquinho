-- =====================================================================
-- REMOVER O CHAT DA EQUIPE
-- Apaga a tabela do chat e TODAS as mensagens. Não dá pra desfazer.
-- Não mexe em mais nada do app (escala, avisos, artes etc. continuam).
-- Cole no Supabase > SQL Editor > New query > Run.
-- =====================================================================

do $$ begin
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_leituras'
  ) then
    alter publication supabase_realtime drop table public.chat_leituras;
  end if;
  if exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_mensagens'
  ) then
    alter publication supabase_realtime drop table public.chat_mensagens;
  end if;
end $$;

drop function if exists public.chat_marcar_lido(timestamptz);
drop table if exists public.chat_leituras;
drop table if exists public.chat_mensagens;
