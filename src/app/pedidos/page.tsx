"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { STATUS_PEDIDO, buscarEquipe, fmtPrazo, nomeDe, type PedidoArte, type StatusPedido } from "@/lib/dados";
import { notificar } from "@/lib/push";

const ORDEM: StatusPedido[] = ["pedido", "em_andamento", "pronta", "postada"];

export default function PedidosPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [lista, setLista] = useState<PedidoArte[] | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [editando, setEditando] = useState<PedidoArte | "novo" | null>(null);
  const [verPostadas, setVerPostadas] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("pedidos_arte").select("*").order("data_postagem", { ascending: true, nullsFirst: false }).order("criado_em");
    setLista((data as PedidoArte[]) ?? []);
    setEquipe(await buscarEquipe());
  }, []);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  if (!perfil) return null;

  const podeEditar = (p: PedidoArte) => admin || p.solicitante_id === perfil.id;
  const podeStatus = (p: PedidoArte) => podeEditar(p) || p.responsavel_id === perfil.id;

  async function salvar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    const f = new FormData(ev.currentTarget);
    const dados = {
      titulo: String(f.get("titulo")).trim(),
      descricao: String(f.get("descricao") || "").trim() || null,
      referencia: String(f.get("referencia") || "").trim() || null,
      data_postagem: String(f.get("data") || "") || null,
      responsavel_id: String(f.get("responsavel") || "") || null,
    };
    if (editando === "novo") {
      const { data, error } = await supabase.from("pedidos_arte").insert({ ...dados, solicitante_id: perfil!.id }).select("id").single();
      if (error) return setErro("Não deu pra criar o pedido.");
      if (dados.responsavel_id) notificar({ tipo: "pedido", id: data.id });
    } else {
      const antes = editando as PedidoArte;
      const { error } = await supabase.from("pedidos_arte").update(dados).eq("id", antes.id);
      if (error) return setErro("Não deu pra salvar o pedido.");
      if (dados.responsavel_id && dados.responsavel_id !== antes.responsavel_id) notificar({ tipo: "pedido", id: antes.id });
    }
    setEditando(null);
    carregar();
  }

  async function mudarStatus(p: PedidoArte, status: StatusPedido) {
    await supabase.from("pedidos_arte").update({ status }).eq("id", p.id);
    carregar();
  }

  async function pegar(p: PedidoArte) {
    await supabase.from("pedidos_arte").update({ responsavel_id: perfil!.id, status: "em_andamento" }).eq("id", p.id);
    carregar();
  }

  async function apagar(p: PedidoArte) {
    if (!confirm(`Apagar o pedido "${p.titulo}"?`)) return;
    await supabase.from("pedidos_arte").delete().eq("id", p.id);
    carregar();
  }

  const atual = editando && editando !== "novo" ? editando : null;
  const visiveis = (lista ?? []).filter((p) => verPostadas || p.status !== "postada");

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Pedidos de arte</h1>
        {!editando && <button className="btn !py-2 text-sm" onClick={() => setEditando("novo")}>+ Pedir arte</button>}
      </div>
      <p className="mt-1 text-sm text-[var(--mut)]">
        Quem faz a arte sobe ela em <Link href="/artes" className="underline">Artes</Link> escolhendo o pedido, e ele vira &quot;Pronta&quot; sozinho.
      </p>

      {editando && (
        <form key={atual?.id ?? "novo"} onSubmit={salvar} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">{atual ? "Editar pedido" : "Novo pedido de arte"}</div>
          <input name="titulo" required className="campo" placeholder="O que precisa (ex.: Arte do culto de Natal)" defaultValue={atual?.titulo} />
          <textarea name="descricao" rows={3} className="campo" placeholder="Detalhes: texto, versículo, formato (feed, story)…" defaultValue={atual?.descricao ?? ""} />
          <input name="referencia" type="url" className="campo" placeholder="Link de referência (opcional)" defaultValue={atual?.referencia ?? ""} />
          <label className="flex flex-col gap-1 text-sm text-[var(--mut)]">Data da postagem
            <input name="data" type="date" className="campo" defaultValue={atual?.data_postagem ?? ""} />
          </label>
          <select name="responsavel" className="campo" defaultValue={atual?.responsavel_id ?? ""}>
            <option value="">Quem faz: deixar em aberto</option>
            {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome || m.email}</option>)}
          </select>
          <div className="flex gap-2">
            <button className="btn">Salvar</button>
            <button type="button" className="btn-sec" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}

      {lista === null ? null : visiveis.length === 0 ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Nenhum pedido em aberto.</div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {visiveis.map((p) => {
            const st = STATUS_PEDIDO[p.status];
            return (
              <li key={p.id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium">{p.titulo}</div>
                  <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cor}`}>{st.rotulo}</span>
                </div>
                {p.descricao && <div className="mt-1 whitespace-pre-line text-sm">{p.descricao}</div>}
                {p.referencia && <a href={p.referencia} target="_blank" rel="noreferrer" className="mt-1 block truncate text-sm text-[var(--sec-txt)] underline">{p.referencia}</a>}
                <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-[var(--mut)]">
                  <span>Faz: {nomeDe(equipe, p.responsavel_id) ?? "em aberto"}{p.responsavel_id === perfil.id && " (você)"}</span>
                  {p.data_postagem && <span>Postar: {fmtPrazo(p.data_postagem)}</span>}
                  <span>Pediu: {nomeDe(equipe, p.solicitante_id) ?? "—"}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {!p.responsavel_id && (
                    <button className="btn !px-3 !py-1.5 text-xs" onClick={() => pegar(p)}>Eu faço</button>
                  )}
                  {podeStatus(p) && (
                    <select className="campo !w-auto !px-3 !py-1.5 text-xs" value={p.status} onChange={(e) => mudarStatus(p, e.target.value as StatusPedido)}>
                      {ORDEM.map((s) => <option key={s} value={s}>{STATUS_PEDIDO[s].rotulo}</option>)}
                    </select>
                  )}
                  {p.arte_id && <Link href="/artes" className="underline">Ver arte</Link>}
                  {podeEditar(p) && (
                    <>
                      <button className="text-[var(--mut)] underline" onClick={() => setEditando(p)}>Editar</button>
                      <button className="text-[var(--mut)] underline" onClick={() => apagar(p)}>Apagar</button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button className="mt-4 text-sm text-[var(--mut)] underline" onClick={() => setVerPostadas(!verPostadas)}>
        {verPostadas ? "Esconder as já postadas" : "Mostrar as já postadas"}
      </button>
    </div>
  );
}
