"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import type { Perfil } from "@/lib/supabase";
import { formatarDia, formatarHora, proximoCulto } from "@/lib/cultos";
import { buscarCultos, buscarEquipe, buscarPostos, fmtPrazo, garantirCultos, nomesResponsaveis, type Trabalho, type Culto, type Escala, type Posto, type StatusEscala } from "@/lib/dados";
import { BotoesResposta, CartaoCulto } from "@/components/Escala";
import { CalendarioPostagens } from "@/components/CalendarioPostagens";

type Aviso = { id: string; titulo: string; texto: string | null; fixado: boolean; criado_em: string };

function Cabecalho({ titulo, href, admin }: { titulo: string; href: string; admin: boolean }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between">
      <h2 className="text-sm font-medium text-[var(--mut)]">{titulo}</h2>
      <Link href={href} className="text-sm font-medium text-[var(--acc-txt)]">{admin ? "Gerenciar →" : "Ver todos →"}</Link>
    </div>
  );
}

export default function Inicio() {
  const { perfil } = useAuth();
  const [culto, setCulto] = useState<Culto | null>(null);
  const [fixo, setFixo] = useState<ReturnType<typeof proximoCulto> | null>(null);
  const [postos, setPostos] = useState<Posto[]>([]);
  const [pilhas, setPilhas] = useState<{ carregadas: number; descarregadas: number; criado_em: string } | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);

  async function carregarCulto(admin: boolean) {
    if (admin) await garantirCultos();
    const de = new Date(Date.now() - 2 * 3600 * 1000);
    const [c, p, eq] = await Promise.all([buscarCultos(de, new Date(Date.now() + 15 * 86400 * 1000)), buscarPostos(), buscarEquipe()]);
    setCulto(c[0] ?? null);
    const { data: pl } = await supabase.from("pilhas_registros").select("carregadas,descarregadas,criado_em").order("criado_em", { ascending: false }).limit(1);
    setPilhas(pl?.[0] ?? null);
    setPostos(p);
    setEquipe(eq);
  }

  async function responder(e: Escala, status: StatusEscala) {
    await supabase.from("escalas").update({ status }).eq("id", e.id);
    carregarCulto(false);
  }
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [trabalhos, setTrabalhos] = useState<Trabalho[] | null>(null);

  useEffect(() => {
    if (perfil) carregarCulto(perfil.papel === "admin");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil?.id]);

  useEffect(() => {
    setFixo(proximoCulto());
    supabase.from("avisos").select("*").order("fixado", { ascending: false }).order("criado_em", { ascending: false }).limit(5)
      .then(({ data }) => setAvisos((data as Aviso[]) ?? []));
    supabase.from("trabalhos").select("*").eq("status", "a_fazer").order("prazo").limit(5)
      .then(({ data }) => setTrabalhos((data as Trabalho[]) ?? []));
  }, []);

  const primeiroNome = perfil?.nome?.split(" ")[0] || "";

  return (
    <div>
      <p className="text-lg">Olá{primeiroNome ? `, ${primeiroNome}` : ""}!</p>

      {perfil && perfil.nome === perfil.email.split("@")[0] && (
        <Link href="/perfil" className="card mt-3 block border-l-4 border-[var(--acc)] text-sm">
          Coloca seu nome no perfil pra ele aparecer certinho na escala →
        </Link>
      )}

      <h2 className="titulo-secao">Próximo culto</h2>
      {culto && perfil ? (
        <>
          <Link href="/escala" aria-label="Abrir a escala do mês" className="block active:opacity-80">
            <ul><CartaoCulto culto={culto} postos={postos} equipe={equipe} meuId={perfil.id} admin={false} /></ul>
            <div className="mt-1 text-right text-sm font-medium text-[var(--acc-txt)]">Ver escala do mês →</div>
          </Link>
          {culto.escalas.filter((e) => e.perfil_id === perfil.id).map((e) => (
            <div key={e.id} className="card mt-2">
              <div className="text-sm">Você está escalado em <b>{postos.find((p) => p.id === e.posto_id)?.nome}</b>.</div>
              <BotoesResposta escala={e} responder={responder} />
            </div>
          ))}
        </>
      ) : (
        <div className="card">
          {fixo && (
            <>
              <div className="text-xl font-bold">{formatarDia(fixo.data)} · {formatarHora(fixo.data)}</div>
              <div className="mt-1 text-sm text-[var(--mut)]">{fixo.titulo}</div>
            </>
          )}
        </div>
      )}

      <Link href="/checklist" className="card mt-3 flex items-center justify-between">
        <span>
          <span className="block font-medium">🔋 Pilhas e baterias</span>
          <span className="block text-sm text-[var(--mut)]">
            {pilhas ? <>Pilhas: <b className="text-emerald-700 dark:text-emerald-300">{pilhas.carregadas}</b> carregadas · <b className="text-red-600 dark:text-red-300">{pilhas.descarregadas}</b> descarregadas</> : "Registre a contagem no fim do culto"}
          </span>
        </span>
        <span className="text-[var(--mut)]">→</span>
      </Link>

      {perfil && <CalendarioPostagens meuId={perfil.id} admin={perfil.papel === "admin"} />}

      <Cabecalho titulo="Avisos" href="/avisos" admin={perfil?.papel === "admin"} />
      {avisos === null ? null : avisos.length === 0 ? (
        <Link href="/avisos" className="card card-toque block text-sm text-[var(--mut)]">Nenhum aviso por enquanto.</Link>
      ) : (
        <ul className="flex flex-col gap-2">
          {avisos.map((a) => (
            <li key={a.id}>
              <Link href="/avisos" aria-label={`Abrir avisos: ${a.titulo}`} className="card card-toque block border-l-4 border-[var(--acc)]">
                <div className="font-medium">{a.fixado && "📌 "}{a.titulo}</div>
                {a.texto && <div className="mt-1 whitespace-pre-line text-sm text-[var(--mut)]">{a.texto}</div>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Cabecalho titulo="Trabalhos da semana" href="/trabalhos" admin={perfil?.papel === "admin"} />
      {trabalhos === null ? null : trabalhos.length === 0 ? (
        <Link href="/trabalhos" className="card card-toque block text-sm text-[var(--mut)]">Nenhum trabalho pendente.</Link>
      ) : (
        <ul className="flex flex-col gap-2">
          {trabalhos.map((t) => (
            <li key={t.id}>
              <Link href="/trabalhos" aria-label={`Abrir trabalhos: ${t.titulo}`} className="card card-toque flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate">{t.titulo}</span>
                  <span className="text-xs text-[var(--mut)]">{nomesResponsaveis(equipe, t, perfil?.id)}</span>
                </span>
                {t.prazo && <span className="shrink-0 text-xs text-[var(--mut)]">{fmtPrazo(t.prazo)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
