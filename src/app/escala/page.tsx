"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import {
  buscarCultos, buscarEquipe, buscarPostos, garantirCultos, limitesMes, montarInicio, nomeDe,
  type Culto, type Escala, type Posto, type StatusEscala,
} from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";
import { BotoesResposta, CartaoCulto, Selo } from "@/components/Escala";
import { notificar } from "@/lib/push";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

// "quarta#2" = 2ª quarta do mês. Usado pra copiar a escala do mês anterior.
function chaves(cultos: Culto[]) {
  const cont: Record<string, number> = {};
  return cultos.map((c) => {
    const k = c.tipo;
    cont[k] = (cont[k] ?? 0) + 1;
    return `${k}#${cont[k]}`;
  });
}

export default function EscalaPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth());
  const [cultos, setCultos] = useState<Culto[] | null>(null);
  const [postos, setPostos] = useState<Posto[]>([]);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [montar, setMontar] = useState(false);
  const [novo, setNovo] = useState(false);
  const [campanha, setCampanha] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [corte, setCorte] = useState(0); // cultos antes disso já passaram

  const carregar = useCallback(async () => {
    if (admin) await garantirCultos(ano, mes);
    const { de, ate } = limitesMes(ano, mes);
    const [c, p, eq] = await Promise.all([buscarCultos(de, ate), buscarPostos(), buscarEquipe()]);
    setCorte(Date.now() - 3 * 3600 * 1000);
    setCultos(c);
    setPostos(p);
    setEquipe(eq);
  }, [admin, ano, mes]);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  const minhas = useMemo(() => {
    if (!cultos || !perfil) return [];
    return cultos
      .filter((c) => new Date(c.inicio).getTime() > corte)
      .flatMap((c) => c.escalas.filter((e) => e.perfil_id === perfil.id).map((e) => ({ culto: c, escala: e })));
  }, [cultos, perfil, corte]);

  if (!perfil) return null;

  function mudarMes(delta: number) {
    const d = new Date(ano, mes + delta, 1);
    setCultos(null);
    setAviso("");
    setAno(d.getFullYear());
    setMes(d.getMonth());
  }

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
      let data;
      ({ data, error } = await supabase
        .from("escalas")
        .upsert({ culto_id: culto.id, posto_id: posto.id, perfil_id: perfilId, status: "pendente" }, { onConflict: "culto_id,posto_id" })
        .select("id"));
      // avisa a pessoa (só se é culto que ainda vai acontecer)
      if (!error && data?.length && new Date(culto.inicio).getTime() > Date.now()) notificar({ tipo: "escala", escalaIds: data.map((d) => d.id) });
    }
    if (error) setErro("Não deu pra salvar a escala.");
    carregar();
  }

  async function copiarMesAnterior() {
    if (!cultos) return;
    setErro("");
    setAviso("");
    setOcupado(true);
    const d = new Date(ano, mes - 1, 1);
    const { de, ate } = limitesMes(d.getFullYear(), d.getMonth());
    const anteriores = await buscarCultos(de, ate);
    const kAnt = chaves(anteriores);
    const kAtual = chaves(cultos);
    const novas: { culto_id: string; posto_id: number; perfil_id: string; status: string }[] = [];
    cultos.forEach((c, i) => {
      const origem = anteriores[kAnt.indexOf(kAtual[i])];
      if (!origem) return;
      for (const e of origem.escalas) {
        if (!e.perfil_id || c.escalas.some((x) => x.posto_id === e.posto_id)) continue;
        novas.push({ culto_id: c.id, posto_id: e.posto_id, perfil_id: e.perfil_id, status: "pendente" });
      }
    });
    if (novas.length) {
      const { data: criadas, error } = await supabase
        .from("escalas")
        .upsert(novas, { onConflict: "culto_id,posto_id", ignoreDuplicates: true })
        .select("id");
      if (!error && criadas?.length) notificar({ tipo: "escala", escalaIds: criadas.map((d) => d.id) });
      if (error) setErro("Não deu pra copiar a escala.");
      else setAviso(`${novas.length} posto(s) preenchidos com base em ${MESES[d.getMonth()]}. Só os vazios foram preenchidos.`);
    } else {
      setAviso(anteriores.length ? "Nada pra copiar: os postos já estão preenchidos ou o mês anterior estava vazio." : `${MESES[d.getMonth()]} não tem escala.`);
    }
    setOcupado(false);
    carregar();
  }

  async function compartilhar() {
    if (!cultos) return;
    const linhas = [`*Escala da Mídia · ${MESES[mes]} ${ano}*`, ""];
    for (const c of cultos) {
      const d = new Date(c.inicio);
      linhas.push(`*${formatarDia(d)} · ${formatarHora(d)}* (${c.titulo})`);
      for (const p of postos) {
        const e = c.escalas.find((x) => x.posto_id === p.id);
        linhas.push(`${p.nome}: ${nomeDe(equipe, e?.perfil_id ?? null) ?? "—"}`);
      }
      linhas.push("");
    }
    const texto = linhas.join("\n").trim();
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else {
        await navigator.clipboard.writeText(texto);
        setAviso("Escala copiada! É só colar no WhatsApp.");
      }
    } catch {}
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

  // Campanha: um culto por dia entre as datas, no mesmo horário. Se já existe culto
  // naquele dia e hora (quarta/domingo), ele só ganha o nome da campanha, sem duplicar.
  async function criarCampanha(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    setAviso("");
    const f = new FormData(ev.currentTarget);
    const nome = String(f.get("nome")).trim();
    const ini = String(f.get("inicio"));
    const fim = String(f.get("fim"));
    const hora = String(f.get("hora"));
    const dias: string[] = [];
    for (let d = new Date(`${ini}T12:00:00`); d <= new Date(`${fim}T12:00:00`); d.setDate(d.getDate() + 1)) {
      dias.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
    }
    if (!dias.length || dias.length > 60) return setErro("Confere as datas (máximo de 60 dias).");
    setOcupado(true);
    // garante os cultos fixos dos meses da campanha antes, pra não duplicar depois
    const meses = new Set(dias.map((d) => d.slice(0, 7)));
    for (const m of meses) await garantirCultos(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1);
    const inicios = dias.map((d) => montarInicio(d, hora));
    const { data: existentes } = await supabase.from("cultos").select("id,inicio").in("inicio", inicios);
    const porInicio = new Map((existentes ?? []).map((c) => [new Date(c.inicio).getTime(), c.id as string]));
    let criados = 0, renomeados = 0, falhas = 0;
    for (let i = 0; i < dias.length; i++) {
      const titulo = `${nome} · dia ${i + 1}`;
      const id = porInicio.get(new Date(inicios[i]).getTime());
      const { error } = id
        ? await supabase.from("cultos").update({ titulo }).eq("id", id)
        : await supabase.from("cultos").insert({ titulo, inicio: inicios[i], tipo: "especial" });
      if (error) falhas++;
      else if (id) renomeados++;
      else criados++;
    }
    setOcupado(false);
    setCampanha(false);
    setAviso(`Campanha "${nome}": ${criados} culto(s) novo(s)${renomeados ? ` e ${renomeados} culto(s) fixo(s) que já caíam nesses dias` : ""}.${falhas ? ` ${falhas} falharam.` : ""}`);
    const [a, m] = ini.split("-").map(Number);
    setAno(a);
    setMes(m - 1);
    carregar();
  }

  const vazios = (cultos ?? []).reduce((n, c) => n + postos.length - c.escalas.filter((e) => e.perfil_id).length, 0);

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

      <div className="card mt-4 flex items-center justify-between !py-2">
        <button aria-label="Mês anterior" className="px-3 py-2 text-xl" onClick={() => mudarMes(-1)}>‹</button>
        <div className="text-center">
          <div className="font-bold">{MESES[mes]} {ano}</div>
          {cultos && (
            <div className="text-xs text-[var(--mut)]">
              {cultos.length} culto(s){montar && vazios > 0 ? ` · ${vazios} posto(s) vazio(s)` : ""}
            </div>
          )}
        </div>
        <button aria-label="Próximo mês" className="px-3 py-2 text-xl" onClick={() => mudarMes(1)}>›</button>
      </div>

      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}
      {aviso && <p className="mt-3 text-sm text-[var(--mut)]">{aviso}</p>}

      {!montar && minhas.length > 0 && (
        <>
          <h2 className="titulo-secao">Suas escalas em {MESES[mes]}</h2>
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
        </>
      )}

      {montar && admin && (
        <div className="mt-4 flex flex-col gap-2">
          <button className="btn-sec w-full" onClick={copiarMesAnterior} disabled={ocupado}>
            {ocupado ? "Copiando..." : `Repetir escala de ${MESES[(mes + 11) % 12]}`}
          </button>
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
          {campanha ? (
            <form onSubmit={criarCampanha} className="card flex flex-col gap-3">
              <div className="font-medium">Nova campanha (um culto por dia)</div>
              <input name="nome" required className="campo" placeholder="Nome (ex.: Campanha 12 dias)" />
              <div className="flex gap-2">
                <label className="flex flex-1 flex-col gap-1 text-sm text-[var(--mut)]">De
                  <input name="inicio" type="date" required className="campo" />
                </label>
                <label className="flex flex-1 flex-col gap-1 text-sm text-[var(--mut)]">Até
                  <input name="fim" type="date" required className="campo" />
                </label>
              </div>
              <label className="flex flex-col gap-1 text-sm text-[var(--mut)]">Horário
                <input name="hora" type="time" required className="campo" defaultValue="19:00" />
              </label>
              <div className="flex gap-2">
                <button className="btn" disabled={ocupado}>{ocupado ? "Criando..." : "Criar cultos"}</button>
                <button type="button" className="btn-sec" onClick={() => setCampanha(false)}>Cancelar</button>
              </div>
            </form>
          ) : (
            <button className="btn-sec w-full" onClick={() => setCampanha(true)}>+ Campanha (vários dias seguidos)</button>
          )}
          <p className="mt-1 text-sm text-[var(--mut)]">
            Escolha quem vai em cada posto. O &quot;Repetir&quot; copia quem estava na 1ª quarta, 2º domingo etc. do mês anterior, só nos postos vazios.
          </p>
        </div>
      )}

      <div className="mb-2 mt-5 flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--mut)]">Escala do mês</h2>
        {cultos && cultos.length > 0 && (
          <button className="text-sm font-medium text-[var(--acc-txt)]" onClick={compartilhar}>Enviar no WhatsApp</button>
        )}
      </div>
      {cultos === null ? null : cultos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">
          {admin ? "Nenhum culto nesse mês." : "A escala desse mês ainda não foi montada."}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {cultos.map((c) => (
            <CartaoCulto key={c.id} culto={c} postos={postos} equipe={equipe} meuId={perfil.id}
              admin={montar && admin} definir={definir} apagarCulto={apagarCulto}
              passado={new Date(c.inicio).getTime() < corte} />
          ))}
        </ul>
      )}
    </div>
  );
}
