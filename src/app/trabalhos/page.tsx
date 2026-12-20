"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarEquipe, fmtPrazo, nomeDe, nomesResponsaveis, type Trabalho } from "@/lib/dados";
import { MAX_RESPONSAVEIS, responsaveisDe } from "@/lib/trabalhos";
import { notificar } from "@/lib/push";

export default function TrabalhosPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [lista, setLista] = useState<Trabalho[] | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [filtro, setFiltro] = useState<"todos" | "meus" | "feitos">("todos");
  const [editando, setEditando] = useState<Trabalho | "novo" | null>(null);
  const [erro, setErro] = useState("");
  const [resp, setResp] = useState<string[]>([]);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("trabalhos").select("*").order("prazo", { ascending: true, nullsFirst: false }).order("criado_em");
    setLista((data as Trabalho[]) ?? []);
    setEquipe(await buscarEquipe());
  }, []);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  if (!perfil) return null;

  function abrir(t: Trabalho | "novo") {
    setErro("");
    setResp(t === "novo" ? [] : responsaveisDe(t));
    setEditando(t);
  }

  async function salvar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    const f = new FormData(ev.currentTarget);
    const dados = {
      titulo: String(f.get("titulo")).trim(),
      descricao: String(f.get("descricao") || "").trim() || null,
      link: normalizarLink(String(f.get("link") || "")),
      responsaveis: [...new Set(resp)],
      prazo: String(f.get("prazo") || "") || null,
    };
    if (dados.link === undefined) return setErro("Esse link não parece válido. Cola o endereço completo (ex.: https://drive.google.com/...).");
    if (dados.responsaveis.length > MAX_RESPONSAVEIS) return setErro(`No máximo ${MAX_RESPONSAVEIS} responsáveis por trabalho.`);
    const falhou = (msg: string) =>
      setErro(/responsaveis|link/i.test(msg) ? "Falta atualizar o banco: rode o supabase/schema.sql de novo no Supabase." : "Não deu pra salvar o trabalho.");
    if (editando === "novo") {
      const { data, error } = await supabase.from("trabalhos").insert(dados).select("id").single();
      if (error) return falhou(error.message);
      if (dados.responsaveis.length) notificar({ tipo: "trabalho", id: data.id });
    } else {
      const antes = editando as Trabalho;
      const { error } = await supabase.from("trabalhos").update(dados).eq("id", antes.id);
      if (error) return falhou(error.message);
      // avisa só quem entrou agora no trabalho
      const novos = dados.responsaveis.filter((id) => !responsaveisDe(antes).includes(id));
      if (novos.length) notificar({ tipo: "trabalho", id: antes.id, para: novos });
    }
    setEditando(null);
    carregar();
  }

  async function alternar(t: Trabalho) {
    setErro("");
    const { error } = await supabase.from("trabalhos").update({ status: t.status === "feito" ? "a_fazer" : "feito" }).eq("id", t.id);
    if (error) setErro("Só o responsável ou o admin podem marcar esse trabalho.");
    carregar();
  }

  async function apagar(t: Trabalho) {
    if (!confirm(`Apagar "${t.titulo}"?`)) return;
    await supabase.from("trabalhos").delete().eq("id", t.id);
    carregar();
  }

  const atual = editando && editando !== "novo" ? editando : null;
  const visiveis = (lista ?? []).filter((t) =>
    filtro === "feitos" ? t.status === "feito" : t.status === "a_fazer" && (filtro === "todos" || responsaveisDe(t).includes(perfil.id)),
  );

  const aba = (f: typeof filtro, r: string) => (
    <button onClick={() => setFiltro(f)} className={`flex-1 rounded-full py-1.5 text-sm ${filtro === f ? "bg-[var(--card)] font-medium shadow-sm" : "text-[var(--mut)]"}`}>{r}</button>
  );

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Trabalhos da semana</h1>
        {admin && !editando && <button className="btn !py-2 text-sm" onClick={() => abrir("novo")}>+ Novo</button>}
      </div>

      {editando && (
        <form key={atual?.id ?? "novo"} onSubmit={salvar} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">{atual ? "Editar trabalho" : "Novo trabalho"}</div>
          <input name="titulo" required className="campo" placeholder="Obrigação (ex.: Editar vídeo do culto)" defaultValue={atual?.titulo} />
          <textarea name="descricao" rows={2} className="campo" placeholder="Detalhes (opcional)" defaultValue={atual?.descricao ?? ""} />
          <input name="link" type="text" inputMode="url" autoComplete="off" className="campo" placeholder="Link (opcional, ex.: pasta do Drive, vídeo)" defaultValue={atual?.link ?? ""} />
          <div className="flex flex-col gap-2">
            <div className="text-sm text-[var(--mut)]">Responsáveis (até {MAX_RESPONSAVEIS})</div>
            {resp.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {resp.map((id) => (
                  <span key={id} className="flex items-center gap-1 rounded-full bg-black/5 py-1 pl-3 pr-1 text-sm dark:bg-white/10">
                    {nomeDe(equipe, id)}
                    <button type="button" aria-label="Tirar" className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--mut)] hover:bg-black/10 dark:hover:bg-white/10" onClick={() => setResp(resp.filter((x) => x !== id))}>×</button>
                  </span>
                ))}
              </div>
            )}
            {resp.length < MAX_RESPONSAVEIS ? (
              <select
                className="campo"
                value=""
                onChange={(e) => e.target.value && setResp([...resp, e.target.value].slice(0, MAX_RESPONSAVEIS))}
              >
                <option value="">{resp.length ? "+ Adicionar mais alguém" : "Responsável: ninguém ainda"}</option>
                {equipe.filter((m) => !resp.includes(m.id)).map((m) => <option key={m.id} value={m.id}>{m.nome || m.email}</option>)}
              </select>
            ) : (
              <div className="text-xs text-[var(--mut)]">Limite de {MAX_RESPONSAVEIS} pessoas atingido.</div>
            )}
          </div>
          <label className="flex flex-col gap-1 text-sm text-[var(--mut)]">
            Prazo (opcional)
            <input name="prazo" type="date" className="campo" defaultValue={atual?.prazo ?? ""} />
          </label>
          <div className="flex gap-2">
            <button className="btn">Salvar</button>
            <button type="button" className="btn-sec" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}

      <div className="mt-4 flex gap-1 rounded-full bg-black/5 p-1 dark:bg-white/10">
        {aba("todos", "A fazer")}
        {aba("meus", "Meus")}
        {aba("feitos", "Feitos")}
      </div>

      {lista === null ? null : visiveis.length === 0 ? (
        <div className="card mt-3 text-sm text-[var(--mut)]">
          {filtro === "feitos" ? "Nada concluído ainda." : "Nenhum trabalho pendente."}
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {visiveis.map((t) => {
            const pode = admin || responsaveisDe(t).includes(perfil.id);
            const feito = t.status === "feito";
            return (
              <li key={t.id} className="card flex gap-3">
                <button
                  aria-label={feito ? "Desmarcar" : "Marcar como feito"}
                  disabled={!pode}
                  onClick={() => alternar(t)}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${feito ? "border-emerald-600 bg-emerald-600 text-white" : "border-[var(--acc)]"} disabled:opacity-40`}
                >
                  {feito && "✓"}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={`font-medium ${feito ? "text-[var(--mut)] line-through" : ""}`}>{t.titulo}</div>
                  {t.descricao && <div className="whitespace-pre-line text-sm text-[var(--mut)]">{t.descricao}</div>}
                  {t.link && (
                    <a href={t.link} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-sm text-[var(--acc)] underline">
                      🔗 {t.link.replace(/^https?:\/\//i, "")}
                    </a>
                  )}
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-[var(--mut)]">
                    <span>{nomesResponsaveis(equipe, t, perfil.id)}</span>
                    {t.prazo && <span className={!feito && fmtPrazo(t.prazo).includes("atrasado") ? "text-red-600 dark:text-red-300" : ""}>Prazo: {fmtPrazo(t.prazo)}</span>}
                  </div>
                  {admin && (
                    <div className="mt-2 flex gap-3 text-xs text-[var(--mut)]">
                      <button className="underline" onClick={() => abrir(t)}>Editar</button>
                      <button className="underline" onClick={() => apagar(t)}>Apagar</button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// "" vira null; sem http(s) na frente ganha https://; inválido vira undefined
function normalizarLink(bruto: string): string | null | undefined {
  const v = bruto.trim();
  if (!v) return null;
  const comEsquema = /^https?:\/\//i.test(v) ? v : /^[a-z][a-z0-9+.-]*:/i.test(v) ? "" : `https://${v}`;
  try {
    const u = new URL(comEsquema);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}
