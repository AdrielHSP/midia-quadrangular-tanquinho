"use client";

// Chat da equipe (teste): uma conversa em grupo, só texto, em tempo real.
// Pra remover: apague esta pasta, a rota src/app/api/chat, a linha "Chat" no Shell
// e rode supabase/chat-remover.sql no Supabase.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarEquipe, nomeDe } from "@/lib/dados";

type Mensagem = { id: string; autor_id: string | null; texto: string; criado_em: string };

const LIMITE = 200;
const TZ = "America/Sao_Paulo";
const fHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const fDiaChave = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });
const fDia = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: TZ });

function rotuloDia(iso: string) {
  const chave = fDiaChave.format(new Date(iso));
  if (chave === fDiaChave.format(new Date())) return "Hoje";
  if (chave === fDiaChave.format(new Date(Date.now() - 86400000))) return "Ontem";
  const s = fDia.format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Avisa a equipe por notificação. Não trava a tela se falhar.
async function avisarEquipe(id: string) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
  } catch {}
}

export default function ChatPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const colarNoFim = useRef(true);
  const campo = useRef<HTMLTextAreaElement>(null);

  const carregar = useCallback(async () => {
    const [{ data, error }, eq] = await Promise.all([
      supabase.from("chat_mensagens").select("*").order("criado_em", { ascending: false }).limit(LIMITE),
      buscarEquipe(),
    ]);
    if (error) setErro("O chat ainda não foi ativado no banco. Peça pro admin rodar o supabase/chat.sql.");
    setMsgs(((data as Mensagem[]) ?? []).reverse());
    setEquipe(eq);
  }, []);

  useEffect(() => {
    if (!perfil) return;
    carregar();
    const canal = supabase
      .channel("chat-equipe")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_mensagens" }, (p) => {
        const m = p.new as Mensagem;
        setMsgs((l) => (l && !l.some((x) => x.id === m.id) ? [...l, m] : l));
        // alguém novo na equipe? atualiza os nomes
        setEquipe((eq) => {
          if (m.autor_id && !eq.some((x) => x.id === m.autor_id)) buscarEquipe().then(setEquipe);
          return eq;
        });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_mensagens" }, (p) => {
        const id = (p.old as Partial<Mensagem>).id;
        if (id) setMsgs((l) => l?.filter((x) => x.id !== id) ?? l);
      })
      .subscribe((status) => {
        // voltou a conexão (ex.: celular saiu do bloqueio): busca o que perdeu
        if (status === "SUBSCRIBED") carregar();
      });
    return () => {
      supabase.removeChannel(canal);
    };
  }, [perfil, carregar]);

  // acompanha se a pessoa está lendo lá no fim
  useEffect(() => {
    const aoRolar = () => {
      colarNoFim.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  useLayoutEffect(() => {
    if (colarNoFim.current) fim.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  if (!perfil) return null;

  async function enviar() {
    const t = texto.trim();
    if (!t || enviando) return;
    if (t.length > 2000) return setErro("Mensagem muito longa (máximo 2000 letras).");
    setEnviando(true);
    setErro("");
    const { data, error } = await supabase.from("chat_mensagens").insert({ autor_id: perfil!.id, texto: t }).select("*").single();
    setEnviando(false);
    if (error) return setErro("Não deu pra enviar. Confira a internet e tenta de novo.");
    setTexto("");
    colarNoFim.current = true;
    const m = data as Mensagem;
    setMsgs((l) => (l && !l.some((x) => x.id === m.id) ? [...l, m] : l));
    campo.current?.focus();
    avisarEquipe(m.id);
  }

  async function apagar(m: Mensagem) {
    if (!confirm("Apagar esta mensagem pra todo mundo?")) return;
    const { error } = await supabase.from("chat_mensagens").delete().eq("id", m.id);
    if (error) return setErro("Não deu pra apagar.");
    setAberta(null);
    setMsgs((l) => l?.filter((x) => x.id !== m.id) ?? l);
  }

  return (
    <div className="pb-20">
      <h1 className="text-xl font-bold">Chat da equipe</h1>
      <p className="text-xs text-[var(--mut)]">Conversa com todo mundo da mídia. Só texto.</p>

      {msgs === null ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Carregando…</div>
      ) : msgs.length === 0 && !erro ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Nenhuma mensagem ainda. Manda um oi pra equipe! 👋</div>
      ) : (
        <ul className="mt-3 flex flex-col">
          {msgs.length >= LIMITE && (
            <li className="mb-2 text-center text-xs text-[var(--mut)]">Mostrando as últimas {LIMITE} mensagens.</li>
          )}
          {msgs.map((m, i) => {
            const ant = msgs[i - 1];
            const novoDia = !ant || rotuloDia(ant.criado_em) !== rotuloDia(m.criado_em);
            const minha = m.autor_id === perfil.id;
            // junta mensagens seguidas da mesma pessoa (até 5 min)
            const continua = !novoDia && ant?.autor_id === m.autor_id && new Date(m.criado_em).getTime() - new Date(ant.criado_em).getTime() < 5 * 60000;
            const podeApagar = minha || admin;
            return (
              <li key={m.id} className="flex flex-col">
                {novoDia && (
                  <div className="my-3 self-center rounded-full bg-black/5 px-3 py-1 text-xs text-[var(--mut)] dark:bg-white/10">
                    {rotuloDia(m.criado_em)}
                  </div>
                )}
                <div className={`flex ${minha ? "justify-end" : "justify-start"} ${continua ? "mt-0.5" : "mt-2"}`}>
                  <button
                    type="button"
                    onClick={() => podeApagar && setAberta(aberta === m.id ? null : m.id)}
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-left shadow-sm ${
                      minha ? "rounded-br-md bg-[var(--sec)] text-white" : "rounded-bl-md bg-[var(--card)]"
                    } ${podeApagar ? "cursor-pointer" : "cursor-default"}`}
                  >
                    {!minha && !continua && (
                      <div className="mb-0.5 text-xs font-semibold text-[var(--acc-txt)]">{nomeDe(equipe, m.autor_id) ?? "Ex-membro"}</div>
                    )}
                    <span className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.texto}</span>
                    <span className={`ml-2 inline-block translate-y-0.5 text-[10px] ${minha ? "text-white/75" : "text-[var(--mut)]"}`}>
                      {fHora.format(new Date(m.criado_em))}
                    </span>
                  </button>
                </div>
                {aberta === m.id && (
                  <div className={`mt-1 flex ${minha ? "justify-end" : "justify-start"}`}>
                    <button className="text-xs text-red-600 underline dark:text-red-300" onClick={() => apagar(m)}>
                      Apagar mensagem
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}
      <div ref={fim} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
        className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-10 border-t border-[var(--borda)] bg-[var(--bg)]"
      >
        <div className="mx-auto flex max-w-xl items-end gap-2 px-4 py-2">
          <textarea
            ref={campo}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              // no computador, Enter envia (Shift+Enter pula linha); no celular, Enter pula linha
              if (e.key === "Enter" && !e.shiftKey && !window.matchMedia("(pointer: coarse)").matches) {
                e.preventDefault();
                enviar();
              }
            }}
            rows={Math.min(5, texto.split("\n").length)}
            maxLength={2000}
            placeholder="Escreva uma mensagem…"
            className="campo !rounded-2xl !py-2.5 resize-none"
          />
          <button className="btn !px-4 shrink-0" disabled={enviando || !texto.trim()} aria-label="Enviar">
            {enviando ? "…" : "Enviar"}
          </button>
        </div>
      </form>
    </div>
  );
}
