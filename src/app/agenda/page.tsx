"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";
import { cultosEntre, formatarDia, formatarHora } from "@/lib/cultos";
import { buscarCultos, buscarEventos, garantirCultos, montarInicio, type Evento } from "@/lib/dados";

type Item = { chave: string; inicio: Date; titulo: string; sub?: string | null; tipo: "culto" | "santa_ceia" | "especial" | "evento"; evento?: Evento };

const diaChave = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

export default function Agenda() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [itens, setItens] = useState<Item[] | null>(null);
  const [novo, setNovo] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    if (admin) await garantirCultos();
    const de = new Date(Date.now() - 3 * 3600 * 1000);
    const ate = new Date(Date.now() + 45 * 86400 * 1000);
    const [cultos, eventos] = await Promise.all([buscarCultos(de, ate), buscarEventos(de, ate)]);
    const lista: Item[] = cultos.length
      ? cultos.map((c) => ({
          chave: c.id, inicio: new Date(c.inicio), titulo: c.titulo, sub: c.observacao,
          tipo: c.tipo === "santa_ceia" ? "santa_ceia" : c.tipo === "especial" ? "especial" : "culto",
        }))
      : cultosEntre(new Date(), 45).map((c) => ({
          chave: c.data.toISOString(), inicio: c.data, titulo: c.titulo, tipo: c.tipo === "santa_ceia" ? "santa_ceia" : "culto",
        }));
    for (const e of eventos) {
      lista.push({ chave: e.id, inicio: new Date(e.inicio), titulo: e.titulo, sub: [e.local, e.descricao].filter(Boolean).join(" · "), tipo: "evento", evento: e });
    }
    lista.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
    setItens(lista);
  }, [admin]);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  async function criarEvento(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    const f = new FormData(ev.currentTarget);
    const { error } = await supabase.from("eventos").insert({
      titulo: String(f.get("titulo")),
      inicio: montarInicio(String(f.get("data")), String(f.get("hora"))),
      local: String(f.get("local") || "") || null,
      descricao: String(f.get("descricao") || "") || null,
    });
    if (error) setErro("Não deu pra criar o evento.");
    else setNovo(false);
    carregar();
  }

  async function apagar(e: Evento) {
    if (!confirm(`Apagar "${e.titulo}"?`)) return;
    await supabase.from("eventos").delete().eq("id", e.id);
    carregar();
  }

  // agrupa por dia
  const grupos: { dia: string; data: Date; itens: Item[] }[] = [];
  for (const it of itens ?? []) {
    const k = diaChave.format(it.inicio);
    const g = grupos.find((x) => x.dia === k);
    if (g) g.itens.push(it);
    else grupos.push({ dia: k, data: it.inicio, itens: [it] });
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Agenda</h1>
        {admin && !novo && <button className="btn !py-2 text-sm" onClick={() => setNovo(true)}>+ Evento</button>}
      </div>
      <p className="mt-1 text-sm text-[var(--mut)]">Próximas 6 semanas.</p>

      {novo && (
        <form onSubmit={criarEvento} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">Novo evento</div>
          <input name="titulo" required className="campo" placeholder="Ex.: Ensaio da equipe" />
          <div className="flex gap-2">
            <input name="data" type="date" required className="campo" />
            <input name="hora" type="time" required className="campo" defaultValue="15:00" />
          </div>
          <input name="local" className="campo" placeholder="Local (opcional)" />
          <textarea name="descricao" className="campo" rows={2} placeholder="Detalhes (opcional)" />
          <div className="flex gap-2">
            <button className="btn">Salvar</button>
            <button type="button" className="btn-sec" onClick={() => setNovo(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}

      <div className="mt-4 flex flex-col gap-4">
        {grupos.map((g) => (
          <section key={g.dia}>
            <h2 className="mb-2 text-sm font-semibold text-[var(--mut)]">{formatarDia(g.data)}</h2>
            <ul className="flex flex-col gap-2">
              {g.itens.map((it) => (
                <li key={it.chave} className={`card flex items-center gap-4 ${it.tipo !== "culto" ? "border-l-4 border-[var(--acc)]" : ""}`}>
                  <div className="w-14 shrink-0 text-center font-bold text-[var(--sec-txt)]">{formatarHora(it.inicio)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{it.titulo}</div>
                    {it.sub && <div className="truncate text-sm text-[var(--mut)]">{it.sub}</div>}
                    {it.tipo === "evento" && <div className="text-xs text-[var(--acc-txt)]">Evento</div>}
                  </div>
                  {admin && it.evento && (
                    <button className="text-xs text-[var(--mut)] underline" onClick={() => apagar(it.evento!)}>Apagar</button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
