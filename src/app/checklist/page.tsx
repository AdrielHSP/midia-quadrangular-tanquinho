"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarCultos, buscarEquipe, nomeDe, type Culto } from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";

type Pilhas = { id: string; culto_id: string | null; carregadas: number; descarregadas: number; observacao: string | null; perfil_id: string | null; criado_em: string };

const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default function PilhasPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [cultoId, setCultoId] = useState<string>("");
  const [pilhas, setPilhas] = useState<Pilhas[]>([]);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [msg, setMsg] = useState("");

  // cultos de 10 dias atrás até 10 dias à frente; escolhe o de hoje/mais recente
  const carregarBase = useCallback(async () => {
    const agora = Date.now();
    const c = await buscarCultos(new Date(agora - 10 * 86400000), new Date(agora + 10 * 86400000));
    setCultos(c);
    const atual = [...c].reverse().find((x) => new Date(x.inicio).getTime() < agora + 6 * 3600000) ?? c[0];
    setCultoId((id) => id || atual?.id || "");
    const [eq, pl] = await Promise.all([
      buscarEquipe(),
      supabase.from("pilhas_registros").select("*").order("criado_em", { ascending: false }).limit(10),
    ]);
    setEquipe(eq);
    setPilhas((pl.data as Pilhas[]) ?? []);
  }, []);

  useEffect(() => {
    if (perfil) carregarBase();
  }, [perfil, carregarBase]);

  if (!perfil) return null;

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

  const culto = cultos.find((c) => c.id === cultoId);
  const ultima = pilhas[0];

  return (
    <div>
      <h1 className="text-xl font-bold">Pilhas e baterias</h1>
      <p className="mt-1 text-sm text-[var(--mut)]">No fim do culto, testa as pilhas e registra quantas ficaram carregadas e descarregadas pro próximo culto.</p>

      <select className="campo mt-4" value={cultoId} onChange={(e) => setCultoId(e.target.value)}>
        {cultos.length === 0 && <option value="">Nenhum culto por perto</option>}
        {cultos.map((c) => (
          <option key={c.id} value={c.id}>{formatarDia(new Date(c.inicio))} · {formatarHora(new Date(c.inicio))} · {c.titulo}</option>
        ))}
      </select>

      {(
        <>
          <div className="mt-4" />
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
