"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/Auth";
import { supabaseConfigurado } from "@/lib/supabase";
import { ChatNaoLidas } from "@/components/ChatNaoLidas";
import { IcAgenda, IcArtes, IcChat, IcEscala, IcInicio, IcMidia, IcPerfil, Simbolo } from "@/components/Icones";

const ABAS = [
  { href: "/", rotulo: "Início", Icone: IcInicio },
  { href: "/escala", rotulo: "Escala", Icone: IcEscala },
  { href: "/agenda", rotulo: "Agenda", Icone: IcAgenda },
  { href: "/artes", rotulo: "Artes", Icone: IcArtes },
  { href: "/midia", rotulo: "Mídia", Icone: IcMidia },
  { href: "/chat", rotulo: "Chat", Icone: IcChat }, // teste: pra tirar, apague esta linha e a pasta src/app/chat
];

const PUBLICAS = ["/entrar", "/instalar"];

function Carregando() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <Simbolo className="h-14 w-14 animate-pulse text-[var(--pri)]" />
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { carregando, session, perfil, sair } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const publica = PUBLICAS.includes(path);

  useEffect(() => {
    if (!carregando && !session && !publica) router.replace("/entrar");
  }, [carregando, session, publica, router]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    // pede pro navegador não apagar os dados do app (mantém o login salvo)
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  if (!supabaseConfigurado) {
    return (
      <main className="m-6 rounded-2xl bg-[var(--card)] p-6">
        <h1 className="text-lg font-bold">Falta configurar o Supabase</h1>
        <p className="mt-2 text-sm text-[var(--mut)]">
          Preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY nas variáveis de ambiente.
        </p>
      </main>
    );
  }

  if (publica) return <>{children}</>;
  if (carregando || !session) return <Carregando />;

  if (!perfil?.ativo) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <Simbolo className="h-16 w-16 text-[var(--pri)]" />
        <h1 className="text-xl font-bold">Aguardando liberação</h1>
        <p className="text-[var(--mut)]">
          Seu acesso ({session.user.email}) ainda não foi liberado. Peça pro admin da mídia te adicionar.
        </p>
        <button onClick={sair} className="btn-sec">Sair</button>
      </main>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-10 bg-[var(--pri)] text-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link href="/" aria-label="Voltar pro Início" className="flex flex-1 items-center gap-3 active:opacity-70">
            <Simbolo className="h-9 w-9 text-[#E5E2DD]" />
            <div className="leading-tight">
              <div className="text-lg font-bold">Mídia</div>
              <div className="text-xs opacity-80">Quadrangular Tanquinho</div>
            </div>
          </Link>
          <Link href="/perfil" aria-label="Perfil" className="rounded-full p-2 hover:bg-white/10">
            <IcPerfil className="h-6 w-6" />
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--borda)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-xl">
          {ABAS.map(({ href, rotulo, Icone }) => {
            const ativa = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${ativa ? "font-semibold text-[var(--acc-txt)]" : "text-[var(--mut)]"}`}
              >
                <span className="relative">
                  <Icone className="h-6 w-6" />
                  {href === "/chat" && <ChatNaoLidas perfilId={perfil.id} />}
                </span>
                {rotulo}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
