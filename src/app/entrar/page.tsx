"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/Auth";
import { Simbolo } from "@/components/Icones";

// Login com e-mail e senha. "Primeiro acesso" cria a senha; só e-mails liberados pelo admin
// entram de fato no app (os outros ficam em "aguardando liberação").
// Traduz o erro do Supabase pra algo que dá pra agir. Mostra o detalhe técnico no fim.
function explicarErro(code: string | undefined, msg: string): string {
  const m: Record<string, string> = {
    invalid_credentials: "E-mail ou senha incorretos.",
    email_not_confirmed: "E-mail não confirmado. O admin precisa desligar \"Confirmar e-mail\" no Supabase.",
    user_already_exists: "Esse e-mail já tem acesso. Use a aba Entrar.",
    email_exists: "Esse e-mail já tem acesso. Use a aba Entrar.",
    weak_password: "Senha fraca para as regras do Supabase. Use uma senha maior, com letras e números.",
    signup_disabled: "Cadastro desligado no Supabase. O admin precisa ligar \"Permitir novos usuários\".",
    email_provider_disabled: "Login por e-mail desligado no Supabase. O admin precisa ligar o provedor E-mail.",
    over_email_send_rate_limit: "O Supabase bloqueou por excesso de e-mails. Desligue \"Confirmar e-mail\" no Supabase e tente de novo em alguns minutos.",
    over_request_rate_limit: "Muitas tentativas seguidas. Espere alguns minutos.",
    email_address_invalid: "E-mail inválido.",
    validation_failed: "Confira o e-mail e a senha.",
    unexpected_failure: "Erro no banco ao criar o perfil. Confira se o schema.sql rodou inteiro sem erro.",
  };
  const amigavel = (code && m[code]) ||
    (/database error/i.test(msg) ? m.unexpected_failure :
     /invalid api key|no api key/i.test(msg) ? "Chave do Supabase errada na Vercel (NEXT_PUBLIC_SUPABASE_ANON_KEY)." :
     /failed to fetch|network/i.test(msg) ? "Sem conexão com o Supabase. Confira a internet e a URL do Supabase na Vercel." :
     "Não deu certo.");
  return `${amigavel} (${code || msg})`;
}

export default function Entrar() {
  const { session } = useAuth();
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "primeiro">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [esqueci, setEsqueci] = useState(false);

  useEffect(() => {
    if (session) router.replace("/");
  }, [session, router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    const em = email.trim().toLowerCase();

    if (modo === "primeiro") {
      if (senha.length < 6) return setErro("A senha precisa ter pelo menos 6 caracteres.");
      if (senha !== senha2) return setErro("As senhas não são iguais.");
      setEnviando(true);
      const { data, error } = await supabase.auth.signUp({ email: em, password: senha });
      setEnviando(false);
      if (error) {
        setErro(explicarErro(error.code, error.message));
      } else if (data.user && data.user.identities?.length === 0) {
        setErro("Esse e-mail já tem acesso. Use a aba Entrar.");
      } else if (!data.session) {
        setErro("Acesso criado, mas o Supabase está pedindo confirmação por e-mail. O admin precisa desligar \"Confirmar e-mail\" no Supabase.");
      }
      return;
    }

    setEnviando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: em, password: senha });
    setEnviando(false);
    if (error) setErro(explicarErro(error.code, error.message));
  }

  const aba = (m: "entrar" | "primeiro", rotulo: string) => (
    <button type="button" onClick={() => { setModo(m); setErro(""); }}
      className={`flex-1 rounded-full py-2 text-sm font-medium ${modo === m ? "bg-[var(--card)] shadow-sm" : "text-[var(--mut)]"}`}>
      {rotulo}
    </button>
  );

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 pb-10 pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <div className="rounded-3xl bg-[var(--pri)] p-5">
          <Simbolo className="h-16 w-16 text-[#E5E2DD]" />
        </div>
        <h1 className="text-2xl font-bold">Mídia</h1>
        <p className="-mt-2 text-[var(--mut)]">Quadrangular Tanquinho</p>
      </div>

      <div className="mb-4 flex w-full max-w-sm gap-1 rounded-full bg-black/5 p-1 dark:bg-white/10">
        {aba("entrar", "Entrar")}
        {aba("primeiro", "Primeiro acesso")}
      </div>

      <form onSubmit={enviar} method="post" action="#" className="flex w-full max-w-sm flex-col gap-3">
        {modo === "primeiro" && (
          <p className="text-sm text-[var(--mut)]">Use o e-mail que o admin liberou e crie sua senha.</p>
        )}
        <input type="email" name="email" id="email" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" required aria-label="E-mail"
          className="campo" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" name="password" id="password" required aria-label="Senha"
          autoComplete={modo === "primeiro" ? "new-password" : "current-password"}
          className="campo" placeholder={modo === "primeiro" ? "Crie uma senha (mín. 6)" : "Senha"}
          value={senha} onChange={(e) => setSenha(e.target.value)} />
        {modo === "primeiro" && (
          <input type="password" name="password2" required aria-label="Repita a senha" autoComplete="new-password"
            className="campo" placeholder="Repita a senha" value={senha2} onChange={(e) => setSenha2(e.target.value)} />
        )}
        <button className="btn mt-2" disabled={enviando}>
          {enviando ? "Aguarde..." : modo === "primeiro" ? "Criar meu acesso" : "Entrar"}
        </button>
        {modo === "entrar" && (
          <button type="button" className="text-sm text-[var(--mut)] underline" onClick={() => setEsqueci(!esqueci)}>
            Esqueci a senha
          </button>
        )}
        {esqueci && modo === "entrar" && (
          <p className="text-center text-sm text-[var(--mut)]">Fala com o admin da mídia que ele libera uma senha nova pra você.</p>
        )}
      </form>

      {erro && <p className="mt-4 max-w-sm text-center text-sm text-red-600 dark:text-red-300">{erro}</p>}

      <Link href="/instalar" className="mt-10 text-sm text-[var(--mut)] underline">Como instalar no celular</Link>
    </main>
  );
}
