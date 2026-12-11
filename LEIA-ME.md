# App Mídia Quadrangular Tanquinho

App web instalável (PWA) da equipe de mídia. Next.js + Supabase, hospedado na Vercel. Custo: R$ 0.

## Publicar pela primeira vez (uns 20 minutos)

### 1. Supabase (banco, login e arquivos)
1. Crie uma conta grátis em https://supabase.com e clique em **New project**.
   Nome: `midia-qt`. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. No projeto, abra **SQL Editor > New query**, cole o arquivo `supabase/schema.sql` inteiro e clique em **Run**.
3. Ainda no SQL Editor, libere o seu e-mail como admin (troque o e-mail):
   ```sql
   insert into public.emails_permitidos (email, papel) values ('seu-email@gmail.com', 'admin')
     on conflict (email) do update set papel = 'admin';
   ```
4. **Authentication > Emails > Templates > Magic Link**: troque o corpo do e-mail para mandar o código:
   ```html
   <h2>Seu código da Mídia QT</h2>
   <p>Digite este código no app: <b style="font-size:24px">{{ .Token }}</b></p>
   ```
   (O login é por código porque, no iPhone, o link abriria no Safari e não no app instalado.)
5. **Authentication > URL Configuration**: em Site URL coloque o endereço da Vercel (passo 2) depois que ele existir.
6. **Project Settings > API**: copie a **Project URL** e a chave **anon public**.

> O envio de e-mail grátis do Supabase tem limite baixo por hora. Pra 8 pessoas dá conta;
> se travar, dá pra ligar um SMTP grátis (ex.: Resend ou Brevo) em Authentication > SMTP.

### 2. Vercel (hospedagem)
1. Suba esta pasta num repositório no GitHub (privado).
2. Em https://vercel.com, entre com o GitHub, clique em **Add New > Project** e importe o repositório.
3. Em **Environment Variables**, adicione:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL do Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chave anon public
4. Clique em **Deploy**. O endereço sai tipo `midia-qt.vercel.app`.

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
- [x] 1. Base: login, membros, instalação no celular, telas base, banco completo
- [ ] 2. Escala e agenda (montar escala, confirmar presença, eventos extras)
- [ ] 3. Notificações (escalado, lembrete na véspera, avisos)
- [ ] 4. Avisos e trabalhos semanais (cadastro pelo admin)
- [ ] 5. Artes da semana e galeria de imagens e vídeos
- [ ] 6. Teste com a equipe
