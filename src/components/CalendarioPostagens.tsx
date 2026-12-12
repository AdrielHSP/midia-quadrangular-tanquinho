"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { STATUS_PEDIDO, dataISO, type PedidoArte, type StatusPedido } from "@/lib/dados";

type Arte = { id: string; titulo: string; data_postagem: string | null };
type Entrada = { id: string; titulo: string; status: StatusPedido; pedido?: PedidoArte };

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

// Calendário dos próximos 14 dias com os pedidos de arte e as artes já subidas
export function CalendarioPostagens({ meuId, admin }: { meuId: string; admin: boolean }) {
  const [porDia, setPorDia] = useState<Record<string, Entrada[]>>({});
  const [semData, setSemData] = useState(0);
  const [dias, setDias] = useState<Date[]>([]);
  const [sel, setSel] = useState("");
  const router = useRouter();

  // Tocar em qualquer lugar do cartão abre os pedidos, menos nos botões (dias, "Marcar postada")
  function abrirPedidos(ev: React.MouseEvent) {
    if ((ev.target as HTMLElement).closest("button, a")) return;
    router.push("/pedidos");
  }

  const carregar = useCallback(async () => {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const lista = Array.from({ length: 14 }, (_, i) => new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i));
    setDias(lista);
    setSel((s) => s || dataISO(lista[0]));
    const de = dataISO(lista[0]);
    const ate = dataISO(lista[13]);
    const [{ data: ps }, { data: as }, { count }] = await Promise.all([
      supabase.from("pedidos_arte").select("*").gte("data_postagem", de).lte("data_postagem", ate),
      supabase.from("artes").select("id,titulo,data_postagem").gte("data_postagem", de).lte("data_postagem", ate),
      supabase.from("pedidos_arte").select("id", { count: "exact", head: true }).is("data_postagem", null).neq("status", "postada"),
    ]);
    const mapa: Record<string, Entrada[]> = {};
    const ligadas = new Set<string>();
    for (const p of (ps as PedidoArte[]) ?? []) {
      (mapa[p.data_postagem!] ??= []).push({ id: p.id, titulo: p.titulo, status: p.status, pedido: p });
      if (p.arte_id) ligadas.add(p.arte_id);
    }
    for (const a of (as as Arte[]) ?? []) {
      if (ligadas.has(a.id)) continue;
      (mapa[a.data_postagem!] ??= []).push({ id: a.id, titulo: a.titulo || "Arte sem título", status: "pronta" });
    }
    setPorDia(mapa);
    setSemData(count ?? 0);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const itens = useMemo(() => porDia[sel] ?? [], [porDia, sel]);

  async function postada(p: PedidoArte) {
    await supabase.from("pedidos_arte").update({ status: "postada" }).eq("id", p.id);
    carregar();
  }

  const pendente = (e: Entrada) => e.status === "pedido" || e.status === "em_andamento";

  return (
    <div>
      <div className="mb-2 mt-5 flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--mut)]">Calendário de postagens</h2>
        <Link href="/pedidos" className="text-sm font-medium text-[var(--acc-txt)]">Pedidos →</Link>
      </div>
      <div className="card cursor-pointer !p-3 transition-shadow hover:shadow-md" onClick={abrirPedidos} title="Abrir pedidos de arte">
        <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
          {dias.map((d) => {
            const k = dataISO(d);
            const es = porDia[k] ?? [];
            const ativo = k === sel;
            return (
              <button key={k} onClick={() => setSel(k)}
                className={`flex w-11 shrink-0 flex-col items-center rounded-xl py-1.5 text-xs ${ativo ? "bg-[var(--pri)] text-white" : ""}`}>
                <span className={ativo ? "opacity-80" : "text-[var(--mut)]"}>{DIAS[d.getDay()]}</span>
                <span className="text-base font-bold">{d.getDate()}</span>
                <span className="flex h-2 gap-0.5">
                  {es.slice(0, 3).map((e) => (
                    <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${pendente(e) ? "bg-amber-500" : e.status === "postada" ? "bg-emerald-500" : "bg-sky-500"}`} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="mt-2 flex flex-col gap-2">
          {itens.length === 0 && <li className="py-2 text-sm text-[var(--mut)]">Nada pra postar nesse dia.</li>}
          {itens.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-sm">
              <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_PEDIDO[e.status].cor}`}>{STATUS_PEDIDO[e.status].rotulo}</span>
              <span className="min-w-0 flex-1 truncate">{e.titulo}</span>
              {e.pedido && e.status === "pronta" && (admin || e.pedido.responsavel_id === meuId || e.pedido.solicitante_id === meuId) && (
                <button className="shrink-0 text-xs text-[var(--acc-txt)] underline" onClick={() => postada(e.pedido!)}>Marcar postada</button>
              )}
            </li>
          ))}
        </ul>
        {semData > 0 && <p className="mt-2 text-xs text-[var(--mut)]">{semData} pedido(s) sem data de postagem.</p>}
      </div>
    </div>
  );
}
