# App Mídia Quadrangular Tanquinho

App web instalável (PWA) da equipe de mídia. Next.js + Supabase, hospedado na Vercel. Custo: R$ 0.

## Publicar pela primeira vez (uns 20 minutos)

### 1. Supabase (banco, login e arquivos)
1. Crie uma conta grátis em https://supabase.com e clique em **New project**.
   Nome: `Mídia QT`. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. No projeto, abra **SQL Editor > New query**, cole o arquivo `supabase/schema.sql` inteiro e clique em **Run**.
3. Ainda no SQL Editor, libere o seu e-mail como admin (troque o e-mail e clique em Run):
   ```sql
   insert into public.emails_permitidos (email, papel) values ('seu-email@gmail.com', 'admin')
     on conflict (email) do update set papel = 'admin';
   ```
4. **Desligue a confirmação de e-mail** (o login é por e-mail e senha, sem e-mail de confirmação):
   **Authentication > Sign In / Providers > Email** e desligue **Confirm email**. Clique em **Save**.
   (No painel em português: Autenticação > Entrar / Provedores > E-mail > "Confirmar e-mail" desligado.)
5. **Project Settings > API** (ou **Data API**): copie a **Project URL** e a chave **anon public**.

#### Atualizar o banco depois de uma versão nova
Quando o app mudar o banco, rode o `supabase/schema.sql` inteiro de novo no SQL Editor. Ele atualiza sem apagar nada.

#### Chat da equipe (teste)
Pra ligar o chat, rode também o `supabase/chat.sql` e depois o `supabase/chat-leituras.sql` (quem visualizou, só o admin vê) no SQL Editor. Podem ser repetidos sem perder nada.
Pra tirar o chat de vez: rode `supabase/chat-remover.sql` (apaga todas as mensagens) e remova a aba no código
(linha "Chat" em `src/components/Shell.tsx` e as pastas `src/app/chat` e `src/app/api/chat`).

#### Como funciona o acesso
- Você (admin) cadastra nome e e-mail em Perfil > Gerenciar membros. A pessoa já aparece na escala na hora, mesmo antes de entrar no app.
- Só entra no app quem foi cadastrado (ou liberado) pelo admin.
- A pessoa abre o app, toca em **Primeiro acesso**, digita o mesmo e-mail e cria a própria senha. As escalas dela já aparecem.
- Quem criar acesso com e-mail não liberado fica em "Aguardando liberação" até você liberar.
- **Seu primeiro acesso:** depois do passo 3, abra o app, toque em **Primeiro acesso** com o seu e-mail e crie sua senha. Você já entra como admin.

#### Se alguém esquecer a senha
No Supabase, **SQL Editor**, troque o e-mail e a senha provisória e rode:
```sql
update auth.users set encrypted_password = crypt('senha-provisoria', gen_salt('bf'))
  where email = 'email@da.pessoa';
```
Passe a senha provisória pra pessoa entrar.

#### Vídeos pelo Google Drive (teste)
Vídeo não passa mais pelo Supabase: o celular manda direto pro Google Drive da conta da mídia,
o app libera "qualquer pessoa com o link pode ver" e guarda só o id do arquivo. Sem limite de 50 MB
(o limite passa a ser o espaço da conta Google: 15 GB grátis). Fotos continuam no Supabase.
Os vídeos ficam na pasta **App Mídia QT - vídeos** do Drive da mídia.

Configurar uma vez (uns 15 minutos), logado na **conta Google da mídia**:
1. https://console.cloud.google.com > crie um projeto (ex.: `Midia QT`).
2. **APIs e serviços > Biblioteca** > procure **Google Drive API** > **Ativar**.
3. **Google Auth Platform** (Tela de consentimento OAuth):
   - Tipo **Externo**, nome do app `Mídia QT`, e-mail de suporte = e-mail da mídia.
   - Em **Acesso a dados**, adicione o escopo `https://www.googleapis.com/auth/drive.file`.
   - Em **Público-alvo**, clique em **Publicar app** (fica "Em produção"). Se ficar em "Teste", o acesso vence em 7 dias.
4. **Clientes > Criar cliente** > tipo **Aplicativo da Web**. Em **URIs de redirecionamento autorizados** coloque
   `https://developers.google.com/oauthplayground`. Copie o **ID do cliente** e a **Chave secreta**.
5. Abra https://developers.google.com/oauthplayground:
   - Engrenagem (canto direito) > marque **Use your own OAuth credentials** > cole o ID e a chave.
   - No passo 1, digite `https://www.googleapis.com/auth/drive.file` no campo e clique **Authorize APIs**.
     Entre com a conta da mídia. Se aparecer "O Google não verificou este app", clique **Avançado > Acessar Mídia QT**.
   - No passo 2, clique **Exchange authorization code for tokens** e copie o **Refresh token**.
6. Na Vercel, **Settings > Environment Variables**, marque **Production** e **Preview** e adicione:
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`
   Depois faça **Redeploy**.

Sem essas variáveis o app continua como antes (vídeo até 50 MB no Supabase).

### 2. Vercel (hospedagem)
1. Suba esta pasta num repositório no GitHub (privado).
2. Em https://vercel.com, entre com o GitHub, clique em **Add New > Project** e importe o repositório.
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL do Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chave anon public
4. Clique em **Deploy**. O endereço sai tipo `midia-qt.vercel.app`.

### 2b. Notificações (variáveis na Vercel)
Na Vercel: projeto > **Settings > Environment Variables**, adicione (Production):
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`: par de chaves das notificações (gere com `npx web-push generate-vapid-keys`).
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase > Project Settings > API Keys > chave **service_role** (ou **secret**). Nunca use essa chave no app, só aqui.
- `CRON_SECRET`: qualquer senha longa. A Vercel usa pra chamar o lembrete diário.
Depois, **Deployments > ⋯ > Redeploy**.

O lembrete diário roda às 12h (horário de Brasília) pelo `vercel.json`: avisa quem está escalado nos cultos do dia seguinte e quem tem trabalho com prazo no dia seguinte.

### 3. Primeiro acesso
1. Abra o endereço no celular, entre com o seu e-mail e o código.
2. Instale na tela inicial (o próprio app tem a tela "Como instalar no celular").
3. Perfil > **Gerenciar membros da equipe** > libere o e-mail de cada pessoa e mande o link.

## Rodar no computador
```bash
cp .env.example .env.local   # preencha com os dados do Supabase
npm install
npm run dev
```

## Etapas
- [x] 1. Base: login com e-mail e senha, membros, instalação no celular, telas base, banco completo
- [x] 2. Escala e agenda (montar escala, confirmar presença, eventos extras)
- [x] 3. Notificações (escalado, lembrete na véspera, avisos, trabalhos, artes)
- [x] 4. Avisos e trabalhos semanais (cadastro pelo admin)
- [x] 5. Artes da semana e galeria de imagens e vídeos (upload liberado pra toda a equipe)
- [ ] 6. Teste com a equipe
