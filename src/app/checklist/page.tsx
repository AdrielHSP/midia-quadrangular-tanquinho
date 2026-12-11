"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarCultos, buscarEquipe, nomeDe, type Culto } from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";

type Item = { id: string; texto: string; momento: "antes" | "depois"; ordem: number };
type Marca = { id: string; item_id: string; perfil_id: string | null; marcado_em: string };
type Pilhas = { id: string; culto_id: string | null; carregadas: number; descarregadas: number; observacao: string | null; perfil_id: string | null; criado_em: string };

const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default function ChecklistPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [cultoId, setCultoId] = useState<string>("");
  const [itens, setItens] = useState<Item[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [pilhas, setPilhas] = useState<Pilhas[]>([]);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [editar, setEditar] = useState(false);
  const [msg, setMsg] = useState("");
  const [erroTopo, setErroTopo] = useState("");

  // cultos de 10 dias atrás até 10 dias à frente; escolhe o de hoje/mais recente
  const carregarBase = useCallback(async () => {
    const agora = Date.now();
    const c = await buscarCultos(new Date(agora - 10 * 86400000), new Date(agora + 10 * 86400000));
    setCultos(c);
    const atual = [...c].reverse().find((x) => new Date(x.inicio).getTime() < agora + 6 * 3600000) ?? c[0];
    setCultoId((id) => id || atual?.id || "");
    const [it, eq, pl] = await Promise.all([
      supabase.from("checklist_itens").select("*").order("momento").order("ordem"),
      buscarEquipe(),
      supabase.from("pilhas_registros").select("*").order("criado_em", { ascending: false }).limit(10),
    ]);
    setItens((it.data as Item[]) ?? []);
    setEquipe(eq);
    setPilhas((pl.data as Pilhas[]) ?? []);
  }, []);

  const carregarMarcas = useCallback(async () => {
    if (!cultoId) return setMarcas([]);
    const { data } = await supabase.from("checklist_marcas").select("id,item_id,perfil_id,marcado_em").eq("culto_id", cultoId);
    setMarcas((data as Marca[]) ?? []);
  }, [cultoId]);

  useEffect(() => {
    if (perfil) carregarBase();
  }, [perfil, carregarBase]);
  useEffect(() => {
    if (perfil) carregarMarcas();
  }, [perfil, carregarMarcas]);

  if (!perfil) return null;

  async function alternar(item: Item) {
    const m = marcas.find((x) => x.item_id === item.id);
    const { error } = m
      ? await supabase.from("checklist_marcas").delete().eq("id", m.id)
      : await supabase.from("checklist_marcas").insert({ culto_id: cultoId, item_id: item.id, perfil_id: perfil!.id });
    setErroTopo(error ? `Não deu pra marcar (${error.message}).` : "");
    carregarMarcas();
  }

  async function registrarPilhas(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget; // guardar antes do await (o React limpa o evento depois)
    const f = new FormData(form);
    setMsg("Salvando…");
    const { error } = await supabase.from("pilhas_registros").insert({
      culto_id: cultoId || null,
      carregadas: Number(f.get("carregadas")),
      descarregadas: Number(f.get("descarregadas")),
      observacao: String(f.get("obs") || "").trim() || null,
      perfil_id: perfil!.id,
    });
    setMsg(
      error
        ? /relation|does not exist|schema cache/i.test(error.message)
          ? "Falta atualizar o banco: rode o schema.sql de novo no Supabase."
          : `Não deu pra salvar a contagem (${error.message}).`
        : "Contagem salva! Ela aparece no Início pro próximo culto.",
    );
    if (!error) form.reset();
    carregarBase();
  }

  async function apagarPilhas(p: Pilhas) {
    if (!confirm("Apagar essa contagem?")) return;
    await supabase.from("pilhas_registros").delete().eq("id", p.id);
    carregarBase();
  }

  async function novoItem(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    const momento = String(f.get("momento")) as Item["momento"];
    const ordem = Math.max(0, ...itens.filter((i) => i.momento === momento).map((i) => i.ordem)) + 1;
    const { error } = await supabase.from("checklist_itens").insert({ texto: String(f.get("texto")).trim(), momento, ordem });
    setErroTopo(error ? `Não deu pra adicionar o item (${error.message}).` : "");
    if (!error) form.reset();
    carregarBase();
  }

  async function apagarItem(i: Item) {
    if (!confirm(`Tirar "${i.texto}" do checklist?`)) return;
    await supabase.from("checklist_itens").delete().eq("id", i.id);
    carregarBase();
  }

  async function renomearItem(i: Item) {
    const t = prompt("Item do checklist:", i.texto);
    if (!t?.trim()) return;
    await supabase.from("checklist_itens").update({ texto: t.trim() }).eq("id", i.id);
    carregarBase();
  }

  const culto = cultos.find((c) => c.id === cultoId);
  const ultima = pilhas[0];

  const secao = (momento: Item["momento"], titulo: string) => {
    const lista = itens.filter((i) => i.momento === momento);
    const feitos = lista.filter((i) => marcas.some((m) => m.item_id === i.id)).length;
    return (
      <>
        <div className="mb-2 mt-5 flex items-center justify-between">
          <h2 className="text-sm font-medium text-[var(--mut)]">{titulo}</h2>
          <span className="text-xs text-[var(--mut)]">{feitos}/{lista.length}</span>
        </div>
        <ul className="card flex flex-col divide-y divide-[var(--borda)] !py-1">
          {lista.length === 0 && <li className="py-3 text-sm text-[var(--mut)]">Nenhum item.</li>}
          {lista.map((i) => {
            const m = marcas.find((x) => x.item_id === i.id);
            return (
              <li key={i.id} className="flex items-center gap-3 py-3">
                {editar ? (
                  <>
                    <span className="flex-1 text-sm">{i.texto}</span>
                    <button className="text-xs text-[var(--mut)] underline" onClick={() => renomearItem(i)}>Editar</button>
                    <button className="text-xs text-[var(--mut)] underline" onClick={() => apagarItem(i)}>Tirar</button>
                  </>
                ) : (
                  <button className="flex flex-1 items-center gap-3 text-left" onClick={() => alternar(i)} disabled={!cultoId}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${m ? "border-emerald-600 bg-emerald-600 text-white" : "border-[var(--acc)]"}`}>
                      {m && "✓"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${m ? "text-[var(--mut)] line-through" : ""}`}>{i.texto}</span>
                      {m && <span className="block text-[11px] text-[var(--mut)]">{nomeDe(equipe, m.perfil_id) ?? "—"} · {fmt.format(new Date(m.marcado_em))}</span>}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Checklist do culto</h1>
        {admin && (
          <button className={editar ? "btn !py-2 text-sm" : "btn-sec !py-2 text-sm"} onClick={() => setEditar(!editar)}>
            {editar ? "Pronto" : "Editar itens"}
          </button>
        )}
      </div>

      {!editar && (
        <select className="campo mt-4" value={cultoId} onChange={(e) => setCultoId(e.target.value)}>
          {cultos.length === 0 && <option value="">Nenhum culto por perto</option>}
          {cultos.map((c) => (
            <option key={c.id} value={c.id}>{formatarDia(new Date(c.inicio))} · {formatarHora(new Date(c.inicio))} · {c.titulo}</option>
          ))}
        </select>
      )}

      {editar && (
        <form onSubmit={novoItem} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">Novo item</div>
          <input name="texto" required className="campo" placeholder="Ex.: Ligar a câmera da transmissão" />
          <select name="momento" className="campo" defaultValue="antes">
            <option value="antes">Antes do culto</option>
            <option value="depois">Depois do culto</option>
          </select>
          <button className="btn self-start">Adicionar</button>
        </form>
      )}

      {erroTopo && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erroTopo}</p>}
      {secao("antes", "Antes do culto")}
      {secao("depois", "Depois do culto")}

      {!editar && (
        <>
          <h2 className="titulo-secao">Pilhas e baterias</h2>
          {ultima && (
            <div className="card mb-2 border-l-4 border-[var(--acc)]">
              <div className="text-sm text-[var(--mut)]">Última contagem</div>
              <div className="mt-1 flex gap-6">
                <div><span className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{ultima.carregadas}</span> <span className="text-sm">carregadas</span></div>
                <div><span className="text-2xl font-bold text-red-600 dark:text-red-300">{ultima.descarregadas}</span> <span className="text-sm">descarregadas</span></div>
              </div>
              {ultima.observacao && <div className="mt-1 text-sm">{ultima.observacao}</div>}
              <div className="mt-1 text-xs text-[var(--mut)]">{nomeDe(equipe, ultima.perfil_id) ?? "—"} · {fmt.format(new Date(ultima.criado_em))}</div>
            </div>
          )}
          <form onSubmit={registrarPilhas} className="card flex flex-col gap-3">
            <div className="text-sm text-[var(--mut)]">Testou as pilhas no fim do culto? Registra aqui {culto ? `(${culto.titulo})` : ""}.</div>
            <div className="flex gap-2">
              <label className="flex flex-1 flex-col gap-1 text-sm">Carregadas
                <input name="carregadas" type="number" inputMode="numeric" min={0} required className="campo" placeholder="0" />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-sm">Descarregadas
                <input name="descarregadas" type="number" inputMode="numeric" min={0} required className="campo" placeholder="0" />
              </label>
            </div>
            <input name="obs" className="campo" placeholder="Observação (ex.: 2 colocadas pra carregar)" />
            <button className="btn self-start">Salvar contagem</button>
            {msg && <p className="text-sm text-[var(--mut)]">{msg}</p>}
          </form>

          {pilhas.length > 1 && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-medium text-[var(--mut)]">Histórico</h3>
              <ul className="card flex flex-col divide-y divide-[var(--borda)] !py-1 text-sm">
                {pilhas.slice(1).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2">
                    <span className="w-24 shrink-0 text-xs text-[var(--mut)]">{fmt.format(new Date(p.criado_em))}</span>
                    <span className="flex-1">
                      <b className="text-emerald-700 dark:text-emerald-300">{p.carregadas}</b> ok · <b className="text-red-600 dark:text-red-300">{p.descarregadas}</b> desc.
                      <span className="text-xs text-[var(--mut)]"> · {nomeDe(equipe, p.perfil_id) ?? "—"}</span>
                    </span>
                    {(admin || p.perfil_id === perfil.id) && (
                      <button className="text-xs text-[var(--mut)] underline" onClick={() => apagarPilhas(p)}>Apagar</button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
