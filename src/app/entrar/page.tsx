"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/Auth";
import { Simbolo } from "@/components/Icones";

// Login por código de 6 dígitos no e-mail. Funciona dentro do app instalado no iPhone
// (link mágico abriria no Safari e não logaria o app da tela inicial).
export default function Entrar() {
  const { session } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [etapa, setEtapa] = useState<"email" | "codigo">("email");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (session) router.replace("/");
  }, [session, router]);

  async function enviarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() });
    setEnviando(false);
    if (error) setErro("Não deu pra enviar o código. Confere o e-mail e tenta de novo em 1 minuto.");
    else setEtapa("codigo");
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: codigo.trim(),
      type: "email",
    });
    setEnviando(false);
    if (error) setErro("Código inválido ou vencido. Pede um novo.");
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 pb-10 pt-[calc(env(safe-area-inset-top)+2rem)]">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <div className="rounded-3xl bg-[var(--pri)] p-5">
          <Simbolo className="h-16 w-16 text-[#E5E2DD]" />
        </div>
        <h1 className="text-2xl font-bold">Mídia</h1>
        <p className="-mt-2 text-[var(--mut)]">Quadrangular Tanquinho</p>
      </div>

      {etapa === "email" ? (
        <form onSubmit={enviarCodigo} className="flex w-full max-w-sm flex-col gap-3">
          <label className="text-sm text-[var(--mut)]" htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" required
            className="campo" placeholder="voce@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn mt-2" disabled={enviando}>{enviando ? "Enviando..." : "Receber código"}</button>
        </form>
      ) : (
        <form onSubmit={confirmar} className="flex w-full max-w-sm flex-col gap-3">
          <p className="text-sm text-[var(--mut)]">
            Mandamos um código para <b>{email}</b>. Olha a caixa de entrada (e o spam).
          </p>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={8} required
            className="campo text-center text-2xl tracking-[0.4em]" placeholder="000000"
            value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} />
          <button className="btn mt-2" disabled={enviando}>{enviando ? "Entrando..." : "Entrar"}</button>
          <button type="button" className="text-sm text-[var(--mut)] underline" onClick={() => { setEtapa("email"); setCodigo(""); }}>
            Usar outro e-mail
          </button>
        </form>
      )}

      {erro && <p className="mt-4 text-center text-sm text-red-600 dark:text-red-300">{erro}</p>}

      <Link href="/instalar" className="mt-10 text-sm text-[var(--mut)] underline">Como instalar no celular</Link>
    </main>
  );
}
