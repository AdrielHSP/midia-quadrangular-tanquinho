-- =====================================================================
-- Mídia Quadrangular Tanquinho — banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema (é idempotente na maior parte).
-- =====================================================================

-- ---------- Perfis e acesso ----------
create table if not exists public.perfis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,  -- vazio até a pessoa fazer o 1º acesso
  nome text not null default '',
  email text not null,
  papel text not null default 'membro' check (papel in ('admin','membro')),
  ativo boolean not null default false,
  criado_em timestamptz not null default now()
);

-- Atualização de quem rodou a versão antiga (perfil = conta): separa o membro da conta,
-- pra o admin poder cadastrar e escalar a pessoa antes do primeiro acesso.
alter table public.perfis add column if not exists user_id uuid unique references auth.users(id) on delete set null;
update public.perfis pf set user_id = pf.id
  where pf.user_id is null and exists (select 1 from auth.users u where u.id = pf.id);
alter table public.perfis drop constraint if exists perfis_id_fkey;
alter table public.perfis alter column id set default gen_random_uuid();
create unique index if not exists perfis_email_unico on public.perfis (lower(email));

-- Lista de e-mails liberados. Quem não está aqui fica "aguardando liberação".
create table if not exists public.emails_permitidos (
  email text primary key,
  papel text not null default 'membro' check (papel in ('admin','membro')),
  criado_em timestamptz not null default now()
);

create or replace function public.meu_perfil_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from perfis where user_id = auth.uid();
$$;

create or replace function public.is_ativo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfis where user_id = auth.uid() and ativo);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfis where user_id = auth.uid() and ativo and papel = 'admin');
$$;

-- No primeiro acesso: liga a conta ao membro já cadastrado pelo admin (mesmo e-mail)
-- ou cria um perfil novo (ativo só se o e-mail estiver liberado).
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare p emails_permitidos%rowtype;
begin
  update perfis set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  if found then return new; end if;
  select * into p from emails_permitidos where lower(email) = lower(new.email);
  insert into perfis (user_id, email, nome, papel, ativo)
  values (new.id, lower(new.email), split_part(new.email, '@', 1),
          coalesce(p.papel, 'membro'), p.email is not null)
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.novo_usuario();

-- Quando o admin libera um e-mail de alguém que já tentou entrar, ativa o perfil
create or replace function public.liberar_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update perfis set ativo = true, papel = new.papel where lower(email) = lower(new.email);
  return new;
end $$;

drop trigger if exists on_email_permitido on public.emails_permitidos;
create trigger on_email_permitido after insert or update on public.emails_permitidos
  for each row execute function public.liberar_email();

-- Membro comum só pode mudar o próprio nome (não pode se promover)
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() vazio = sistema (1º acesso, SQL Editor): liberado
  if auth.uid() is not null and not is_admin() and (new.papel <> old.papel or new.ativo <> old.ativo
      or new.email <> old.email or new.user_id is distinct from old.user_id) then
    raise exception 'Somente o admin pode alterar papel ou acesso';
  end if;
  return new;
end $$;

drop trigger if exists perfis_protecao on public.perfis;
create trigger perfis_protecao before update on public.perfis
  for each row execute function public.proteger_perfil();

-- ---------- Escala e agenda ----------
create table if not exists public.postos (
  id serial primary key,
  nome text not null unique,
  ordem int not null default 0
);
insert into public.postos (nome, ordem) values ('Foto',1),('Computador',2),('Mesa de som',3)
  on conflict (nome) do nothing;

create table if not exists public.cultos (
  id uuid primary key default gen_random_uuid(),
  inicio timestamptz not null unique,
  tipo text not null default 'culto' check (tipo in ('quarta','domingo','santa_ceia','especial')),
  titulo text not null,
  observacao text
);

create table if not exists public.escalas (
  id uuid primary key default gen_random_uuid(),
  culto_id uuid not null references public.cultos(id) on delete cascade,
  posto_id int not null references public.postos(id),
  perfil_id uuid references public.perfis(id) on delete set null,
  status text not null default 'pendente' check (status in ('pendente','confirmado','recusado')),
  unique (culto_id, posto_id)
);

create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  inicio timestamptz not null,
  fim timestamptz,
  local text,
  descricao text,
  criado_em timestamptz not null default now()
);

-- Gera os cultos fixos: quarta 19h, domingo 19h e Santa Ceia 8h no 2º domingo
create or replace function public.gerar_cultos(de date, ate date) returns int
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  if not is_admin() then raise exception 'Somente o admin'; end if;
  d := de;
  while d <= ate loop
    if extract(dow from d) = 3 then
      insert into cultos (inicio, tipo, titulo)
      values ((d + time '19:00') at time zone 'America/Sao_Paulo', 'quarta', 'Culto de quarta')
      on conflict (inicio) do nothing; n := n + 1;
    elsif extract(dow from d) = 0 then
      insert into cultos (inicio, tipo, titulo)
      values ((d + time '19:00') at time zone 'America/Sao_Paulo', 'domingo', 'Culto de domingo')
      on conflict (inicio) do nothing; n := n + 1;
      if extract(day from d) between 8 and 14 then
        insert into cultos (inicio, tipo, titulo)
        values ((d + time '08:00') at time zone 'America/Sao_Paulo', 'santa_ceia', 'Santa Ceia')
        on conflict (inicio) do nothing; n := n + 1;
      end if;
    end if;
    d := d + 1;
  end loop;
  return n;
end $$;

-- Membro só muda o status da própria escala (não troca culto, posto ou pessoa)
create or replace function public.proteger_escala() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and (new.culto_id <> old.culto_id or new.posto_id <> old.posto_id
      or new.perfil_id is distinct from old.perfil_id) then
    raise exception 'Somente o admin pode mudar a escala';
  end if;
  return new;
end $$;

drop trigger if exists escalas_protecao on public.escalas;
create trigger escalas_protecao before update on public.escalas
  for each row execute function public.proteger_escala();

-- ---------- Avisos e trabalhos ----------
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  texto text,
  fixado boolean not null default false,
  autor_id uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);

create table if not exists public.trabalhos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text,
  responsavel_id uuid references public.perfis(id) on delete set null,
  prazo date,
  status text not null default 'a_fazer' check (status in ('a_fazer','feito')),
  criado_em timestamptz not null default now()
);

-- Até 3 responsáveis por trabalho. responsavel_id fica como o 1º da lista (compatibilidade).
alter table public.trabalhos add column if not exists responsaveis uuid[] not null default '{}';
update public.trabalhos set responsaveis = array[responsavel_id]
  where responsavel_id is not null and cardinality(responsaveis) = 0;
alter table public.trabalhos drop constraint if exists trabalhos_max_3_responsaveis;
alter table public.trabalhos add constraint trabalhos_max_3_responsaveis check (cardinality(responsaveis) <= 3);
create index if not exists trabalhos_responsaveis_idx on public.trabalhos using gin (responsaveis);

-- Link opcional do trabalho (só http/https)
alter table public.trabalhos add column if not exists link text;
alter table public.trabalhos drop constraint if exists trabalhos_link_http;
alter table public.trabalhos add constraint trabalhos_link_http check (link is null or link ~* '^https?://');

-- Tira repetidos/vazios da lista e mantém responsavel_id = 1º responsável
create or replace function public.normalizar_responsaveis() returns trigger
language plpgsql set search_path = public as $$
begin
  -- versão antiga do app que só mexe em responsavel_id
  if tg_op = 'INSERT' then
    if cardinality(new.responsaveis) = 0 and new.responsavel_id is not null then
      new.responsaveis := array[new.responsavel_id];
    end if;
  elsif new.responsavel_id is distinct from old.responsavel_id and new.responsaveis = old.responsaveis then
    new.responsaveis := case when new.responsavel_id is null then '{}'::uuid[] else array[new.responsavel_id] end;
  end if;
  new.responsaveis := coalesce(array(
    select u from unnest(new.responsaveis) with ordinality as t(u, i)
    where u is not null group by u order by min(i)
  ), '{}');
  new.responsavel_id := new.responsaveis[1];
  return new;
end $$;

drop trigger if exists trabalhos_responsaveis on public.trabalhos;
create trigger trabalhos_responsaveis before insert or update on public.trabalhos
  for each row execute function public.normalizar_responsaveis();

-- Responsável só muda o status do próprio trabalho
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

drop trigger if exists trabalhos_protecao on public.trabalhos;
create trigger trabalhos_protecao before update on public.trabalhos
  for each row execute function public.proteger_trabalho();

-- ---------- Artes e mídia ----------
create table if not exists public.artes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  data_postagem date,
  arquivo text not null,           -- caminho no bucket "artes"
  enviado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- Artes também aceitam vídeo; título opcional
alter table public.artes add column if not exists tipo text not null default 'foto';
alter table public.artes alter column titulo set default '';
alter table public.artes drop constraint if exists artes_tipo_check;
alter table public.artes add constraint artes_tipo_check check (tipo in ('foto','video'));

create table if not exists public.midias (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('foto','video')),
  arquivo text not null,           -- caminho no bucket "midias" (ou URL do R2 para vídeos)
  legenda text,
  culto_id uuid references public.cultos(id) on delete set null,
  enviado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);


-- ---------- Pedidos de arte ----------
create table if not exists public.pedidos_arte (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descricao text,
  referencia text,                 -- link de referência (opcional)
  data_postagem date,              -- quando precisa estar postada
  status text not null default 'pedido' check (status in ('pedido','em_andamento','pronta','postada')),
  responsavel_id uuid references public.perfis(id) on delete set null,
  solicitante_id uuid references public.perfis(id) on delete set null,
  arte_id uuid references public.artes(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- ---------- Álbuns da mídia ----------
create table if not exists public.albuns (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  data date,
  culto_id uuid references public.cultos(id) on delete set null,
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
alter table public.midias add column if not exists album_id uuid references public.albuns(id) on delete set null;

-- ---------- Checklist do culto e pilhas ----------
create table if not exists public.checklist_itens (
  id uuid primary key default gen_random_uuid(),
  texto text not null,
  momento text not null default 'antes' check (momento in ('antes','depois')),
  ordem int not null default 0,
  criado_em timestamptz not null default now()
);

-- itens iniciais (só se a lista estiver vazia; o admin edita no app)
insert into public.checklist_itens (texto, momento, ordem)
select * from (values
  ('Ligar mesa de som e testar microfones', 'antes', 1),
  ('Ligar computador e projetor', 'antes', 2),
  ('Conferir slides e letras do louvor', 'antes', 3),
  ('Câmera com bateria e cartão de memória', 'antes', 4),
  ('Descarregar as fotos do cartão', 'depois', 1),
  ('Desligar e guardar os equipamentos', 'depois', 2)
) v(texto, momento, ordem)
where not exists (select 1 from public.checklist_itens);

create table if not exists public.checklist_marcas (
  id uuid primary key default gen_random_uuid(),
  culto_id uuid not null references public.cultos(id) on delete cascade,
  item_id uuid not null references public.checklist_itens(id) on delete cascade,
  perfil_id uuid references public.perfis(id) on delete set null,
  marcado_em timestamptz not null default now(),
  unique (culto_id, item_id)
);

create table if not exists public.pilhas_registros (
  id uuid primary key default gen_random_uuid(),
  culto_id uuid references public.cultos(id) on delete set null,
  carregadas int not null check (carregadas >= 0),
  descarregadas int not null check (descarregadas >= 0),
  observacao text,
  perfil_id uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- ---------- Notificações ----------
create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);

-- =====================================================================
-- Permissões (RLS)
-- =====================================================================
alter table public.perfis enable row level security;
alter table public.emails_permitidos enable row level security;
alter table public.postos enable row level security;
alter table public.cultos enable row level security;
alter table public.escalas enable row level security;
alter table public.eventos enable row level security;
alter table public.avisos enable row level security;
alter table public.trabalhos enable row level security;
alter table public.artes enable row level security;
alter table public.midias enable row level security;
alter table public.push_inscricoes enable row level security;
alter table public.checklist_itens enable row level security;
alter table public.checklist_marcas enable row level security;
alter table public.pilhas_registros enable row level security;
alter table public.pedidos_arte enable row level security;
alter table public.albuns enable row level security;

-- (as regras do chat ficam no supabase/chat.sql e não são apagadas aqui)
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename not in ('chat_mensagens', 'chat_leituras') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- perfis
create policy perfis_ver on public.perfis for select using (user_id = auth.uid() or is_ativo());
create policy perfis_editar on public.perfis for update using (user_id = auth.uid() or is_admin());
create policy perfis_inserir on public.perfis for insert with check (is_admin());
create policy perfis_apagar on public.perfis for delete using (is_admin());
-- emails liberados
create policy emails_admin on public.emails_permitidos for all using (is_admin()) with check (is_admin());
-- leitura geral para quem está ativo; escrita do admin
create policy postos_ver on public.postos for select using (is_ativo());
create policy postos_admin on public.postos for all using (is_admin()) with check (is_admin());
create policy cultos_ver on public.cultos for select using (is_ativo());
create policy cultos_admin on public.cultos for all using (is_admin()) with check (is_admin());
create policy eventos_ver on public.eventos for select using (is_ativo());
create policy eventos_admin on public.eventos for all using (is_admin()) with check (is_admin());
create policy avisos_ver on public.avisos for select using (is_ativo());
create policy avisos_admin on public.avisos for all using (is_admin()) with check (is_admin());
-- escalas: admin monta, escalado confirma/recusa a própria
create policy escalas_ver on public.escalas for select using (is_ativo());
create policy escalas_admin on public.escalas for all using (is_admin()) with check (is_admin());
create policy escalas_confirmar on public.escalas for update
  using (perfil_id = meu_perfil_id()) with check (perfil_id = meu_perfil_id());
-- trabalhos: admin cria, responsável marca como feito
create policy trabalhos_ver on public.trabalhos for select using (is_ativo());
create policy trabalhos_admin on public.trabalhos for all using (is_admin()) with check (is_admin());
create policy trabalhos_responsavel on public.trabalhos for update
  using (meu_perfil_id() = any(responsaveis)) with check (meu_perfil_id() = any(responsaveis));
-- artes e mídias: todo mundo ativo sobe; apaga quem enviou ou o admin
create policy artes_ver on public.artes for select using (is_ativo());
create policy artes_subir on public.artes for insert with check (is_ativo() and enviado_por = meu_perfil_id());
create policy artes_apagar on public.artes for delete using (enviado_por = meu_perfil_id() or is_admin());
create policy artes_editar on public.artes for update using (enviado_por = meu_perfil_id() or is_admin());
create policy midias_ver on public.midias for select using (is_ativo());
create policy midias_subir on public.midias for insert with check (is_ativo() and enviado_por = meu_perfil_id());
create policy midias_apagar on public.midias for delete using (enviado_por = meu_perfil_id() or is_admin());
-- checklist: admin edita os itens; qualquer membro marca e registra pilhas
create policy checklist_itens_ver on public.checklist_itens for select using (is_ativo());
create policy checklist_itens_admin on public.checklist_itens for all using (is_admin()) with check (is_admin());
create policy checklist_marcas_ver on public.checklist_marcas for select using (is_ativo());
create policy checklist_marcas_marcar on public.checklist_marcas for insert with check (is_ativo() and perfil_id = meu_perfil_id());
create policy checklist_marcas_desmarcar on public.checklist_marcas for delete using (is_ativo());
create policy pilhas_ver on public.pilhas_registros for select using (is_ativo());
create policy pilhas_registrar on public.pilhas_registros for insert with check (is_ativo() and perfil_id = meu_perfil_id());
create policy pilhas_apagar on public.pilhas_registros for delete using (perfil_id = meu_perfil_id() or is_admin());
-- pedidos de arte: qualquer membro pede; admin, quem pediu ou o responsável atualizam
create policy pedidos_ver on public.pedidos_arte for select using (is_ativo());
create policy pedidos_criar on public.pedidos_arte for insert with check (is_ativo() and solicitante_id = meu_perfil_id());
create policy pedidos_editar on public.pedidos_arte for update
  using (is_admin() or solicitante_id = meu_perfil_id() or responsavel_id = meu_perfil_id());
create policy pedidos_pegar on public.pedidos_arte for update
  using (responsavel_id is null and is_ativo()) with check (responsavel_id = meu_perfil_id());
create policy pedidos_apagar on public.pedidos_arte for delete using (is_admin() or solicitante_id = meu_perfil_id());
-- álbuns: qualquer membro cria; admin ou quem criou edita/apaga
create policy albuns_ver on public.albuns for select using (is_ativo());
create policy albuns_criar on public.albuns for insert with check (is_ativo() and criado_por = meu_perfil_id());
create policy albuns_editar on public.albuns for update using (is_admin() or criado_por = meu_perfil_id());
create policy albuns_apagar on public.albuns for delete using (is_admin() or criado_por = meu_perfil_id());
create policy midias_editar on public.midias for update using (enviado_por = meu_perfil_id() or is_admin());
-- notificações: cada um cuida das suas
create policy push_proprio on public.push_inscricoes for all
  using (perfil_id = meu_perfil_id()) with check (perfil_id = meu_perfil_id());

-- =====================================================================
-- Armazenamento de arquivos (buckets privados)
-- =====================================================================
insert into storage.buckets (id, name, public) values ('artes','artes', false)
  on conflict (id) do nothing;
-- (limite por arquivo do plano grátis: 50 MB)
insert into storage.buckets (id, name, public) values ('midias','midias', false)
  on conflict (id) do nothing;

drop policy if exists "midia ver" on storage.objects;
drop policy if exists "midia subir" on storage.objects;
drop policy if exists "midia apagar" on storage.objects;
create policy "midia ver" on storage.objects for select
  using (bucket_id in ('artes','midias') and public.is_ativo());
create policy "midia subir" on storage.objects for insert
  with check (bucket_id in ('artes','midias') and public.is_ativo());
create policy "midia apagar" on storage.objects for delete
  using (bucket_id in ('artes','midias') and (owner = auth.uid() or public.is_admin()));

-- =====================================================================
-- PRIMEIRO ACESSO: libere o seu e-mail como admin (troque abaixo e rode)
-- insert into public.emails_permitidos (email, papel) values ('seu-email@gmail.com', 'admin')
--   on conflict (email) do update set papel = 'admin';
-- =====================================================================
