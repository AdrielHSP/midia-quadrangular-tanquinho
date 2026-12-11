"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";
import { formatarDia, formatarHora, proximoCulto, type CultoFixo } from "@/lib/cultos";

type Aviso = { id: string; titulo: string; texto: string | null; fixado: boolean; criado_em: string };
type Trabalho = { id: string; titulo: string; prazo: string | null; status: string; responsavel_id: string | null };

export default function Inicio() {
  const { perfil } = useAuth();
  const [culto, setCulto] = useState<CultoFixo | null>(null);
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [trabalhos, setTrabalhos] = useState<Trabalho[] | null>(null);

  useEffect(() => {
    setCulto(proximoCulto());
    supabase.from("avisos").select("*").order("fixado", { ascending: false }).order("criado_em", { ascending: false }).limit(5)
      .then(({ data }) => setAvisos((data as Aviso[]) ?? []));
    supabase.from("trabalhos").select("id,titulo,prazo,status,responsavel_id").eq("status", "a_fazer").order("prazo").limit(5)
      .then(({ data }) => setTrabalhos((data as Trabalho[]) ?? []));
  }, []);

  const primeiroNome = perfil?.nome?.split(" ")[0] || "";

  return (
    <div>
      <p className="text-lg">Olá{primeiroNome ? `, ${primeiroNome}` : ""}!</p>

      <h2 className="titulo-secao">Próximo culto</h2>
      <div className="card">
        {culto && (
          <>
            <div className="text-xl font-bold">{formatarDia(culto.data)} · {formatarHora(culto.data)}</div>
            <div className="mt-1 text-sm text-[var(--mut)]">{culto.titulo}</div>
            <div className="mt-3 text-sm text-[var(--mut)]">A escala aparece aqui na próxima etapa.</div>
          </>
        )}
      </div>

      <h2 className="titulo-secao">Avisos</h2>
      {avisos === null ? null : avisos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">Nenhum aviso por enquanto.</div>
      ) : (
        <ul className="flex flex-col gap-2">
          {avisos.map((a) => (
            <li key={a.id} className="card border-l-4 border-[var(--acc)]">
              <div className="font-medium">{a.titulo}</div>
              {a.texto && <div className="mt-1 whitespace-pre-line text-sm text-[var(--mut)]">{a.texto}</div>}
            </li>
          ))}
        </ul>
      )}

      <h2 className="titulo-secao">Trabalhos da semana</h2>
      {trabalhos === null ? null : trabalhos.length === 0 ? (
        <div className="card text-sm text-[var(--mut)]">Nenhum trabalho pendente.</div>
      ) : (
        <ul className="flex flex-col gap-2">
          {trabalhos.map((t) => (
            <li key={t.id} className="card flex items-center justify-between">
              <span>{t.titulo}</span>
              {t.prazo && <span className="text-xs text-[var(--mut)]">até {t.prazo.split("-").reverse().slice(0, 2).join("/")}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
