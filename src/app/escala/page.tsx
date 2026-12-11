"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import {
  buscarCultos, buscarEquipe, buscarPostos, garantirCultos, montarInicio,
  type Culto, type Escala, type Posto, type StatusEscala,
} from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";
import { BotoesResposta, CartaoCulto, Selo } from "@/components/Escala";

export default function EscalaPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [cultos, setCultos] = useState<Culto[] | null>(null);
  const [postos, setPostos] = useState<Posto[]>([]);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [montar, setMontar] = useState(false);
  const [novo, setNovo] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    if (admin) await garantirCultos();
    const agora = new Date();
    const de = new Date(agora.getTime() - 3 * 3600 * 1000);
    const ate = new Date(agora.getFullYear(), agora.getMonth() + 2, 0, 23, 59);
    const [c, p, eq] = await Promise.all([buscarCultos(de, ate), buscarPostos(), buscarEquipe()]);
    setCultos(c);
    setPostos(p);
    setEquipe(eq);
  }, [admin]);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  const minhas = useMemo(() => {
    if (!cultos || !perfil) return [];
    return cultos.flatMap((c) =>
      c.escalas.filter((e) => e.perfil_id === perfil.id).map((e) => ({ culto: c, escala: e })),
    );
  }, [cultos, perfil]);

  if (!perfil) return null;

  async function responder(e: Escala, status: StatusEscala) {
    setErro("");
    const { error } = await supabase.from("escalas").update({ status }).eq("id", e.id);
    if (error) setErro("Não deu pra salvar sua resposta.");
    carregar();
  }

  async function definir(culto: Culto, posto: Posto, perfilId: string | null) {
    setErro("");
    const atual = culto.escalas.find((x) => x.posto_id === posto.id);
    let error;
    if (!perfilId) {
      if (atual) ({ error } = await supabase.from("escalas").delete().eq("id", atual.id));
    } else {
      ({ error } = await supabase
        .from("escalas")
        .upsert({ culto_id: culto.id, posto_id: posto.id, perfil_id: perfilId, status: "pendente" }, { onConflict: "culto_id,posto_id" }));
    }
    if (error) setErro("Não deu pra salvar a escala.");
    carregar();
  }

  async function apagarCulto(c: Culto) {
    if (!confirm(`Apagar "${c.titulo}"?`)) return;
    await supabase.from("cultos").delete().eq("id", c.id);
    carregar();
  }

  async function criarEspecial(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const { error } = await supabase.from("cultos").insert({
      titulo: String(f.get("titulo")),
      inicio: montarInicio(String(f.get("data")), String(f.get("hora"))),
      tipo: "especial",
    });
    if (error) setErro(/duplicate|unique/i.test(error.message) ? "Já existe um culto nesse dia e horário." : "Não deu pra criar o culto.");
    else setNovo(false);
    carregar();
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Escala</h1>
        {admin && (
          <button className={montar ? "btn !py-2 text-sm" : "btn-sec !py-2 text-sm"} onClick={() => setMontar(!montar)}>
            {montar ? "Pronto" : "Montar escala"}
          </button>
        )}
      </div>

      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}

      {!montar && (
        <>
          <h2 className="titulo-secao">Suas escalas</h2>
          {cultos === null ? null : minhas.length === 0 ? (
            <div className="card text-sm text-[var(--mut)]">Você não está escalado nos próximos cultos.</div>
          ) : (
            <ul className="flex flex-col gap-2">
              {minhas.map(({ culto, escala }) => {
                const d = new Date(culto.inicio);
                const posto = postos.find((p) => p.id === escala.posto_id);
                return (
                  <li key={escala.id} className="card">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold">{formatarDia(d)} · {formatarHora(d)}</div>
                        <div className="text-sm text-[var(--mut)]">{culto.titulo} · <b>{posto?.nome}</b></div>
                      </div>
                      <Selo status={escala.status} />
                    </div>
                    <BotoesResposta escala={escala} responder={responder} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {montar && admin && (
        <div className="mt-4">
          {novo ? (
            <form onSubmit={criarEspecial} className="card flex flex-col gap-3">
              <div className="font-medium">Novo culto ou evento especial</div>
              <input name="titulo" required className="campo" placeholder="Ex.: Culto de Natal" />
              <div className="flex gap-2">
                <input name="data" type="date" required className="campo" />
                <input name="hora" type="time" required className="campo" defaultValue="19:00" />
              </div>
              <div className="flex gap-2">
                <button className="btn">Criar</button>
                <button type="button" className="btn-sec" onClick={() => setNovo(false)}>Cancelar</button>
              </div>
            </form>
          ) : (
            <button className="btn-sec w-full" onClick={() => setNovo(true)}>+ Culto especial</button>
          )}
          <p className="mt-3 text-sm text-[var(--mut)]">
            Escolha quem vai em cada posto. A pessoa vê na hora e confirma pelo app.
          </p>
        </div>
      )}

      <h2 className="titulo-secao">{montar ? "Cultos" : "Escala completa"}</h2>
      {cultos === null ? null : cultos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">
          {admin ? "Nenhum culto ainda." : "A escala ainda não foi montada."}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {cultos.map((c) => (
            <CartaoCulto key={c.id} culto={c} postos={postos} equipe={equipe} meuId={perfil.id}
              admin={montar && admin} definir={definir} apagarCulto={apagarCulto} />
          ))}
        </ul>
      )}
    </div>
  );
}
