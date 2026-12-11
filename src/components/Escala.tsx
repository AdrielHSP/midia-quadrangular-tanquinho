"use client";

import type { Perfil } from "@/lib/supabase";
import { STATUS_ROTULO, nomeDe, type Culto, type Escala, type Posto, type StatusEscala } from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";

export function Selo({ status }: { status: StatusEscala }) {
  const cor =
    status === "confirmado"
      ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
      : status === "recusado"
        ? "bg-red-600/15 text-red-700 dark:text-red-300"
        : "bg-black/5 text-[var(--mut)] dark:bg-white/10";
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${cor}`}>{STATUS_ROTULO[status]}</span>;
}

export function BotoesResposta({ escala, responder }: { escala: Escala; responder: (e: Escala, s: StatusEscala) => void }) {
  return (
    <div className="mt-3 flex gap-2">
      <button
        className={escala.status === "confirmado" ? "btn !py-2 text-sm" : "btn-sec !py-2 text-sm"}
        onClick={() => responder(escala, "confirmado")}
      >
        {escala.status === "confirmado" ? "Confirmado ✓" : "Confirmar"}
      </button>
      <button
        className={`btn-sec !py-2 text-sm ${escala.status === "recusado" ? "!border-red-500 text-red-600 dark:text-red-300" : ""}`}
        onClick={() => responder(escala, "recusado")}
      >
        Não posso
      </button>
    </div>
  );
}

type Props = {
  culto: Culto;
  postos: Posto[];
  equipe: Perfil[];
  meuId: string;
  admin: boolean;
  definir?: (culto: Culto, posto: Posto, perfilId: string | null) => void;
  apagarCulto?: (culto: Culto) => void;
  passado?: boolean;
};

export function CartaoCulto({ culto, postos, equipe, meuId, admin, definir, apagarCulto, passado }: Props) {
  const d = new Date(culto.inicio);
  const destaque = culto.tipo === "santa_ceia" || culto.tipo === "especial";
  return (
    <li className={`card ${destaque ? "border-l-4 border-[var(--acc)]" : ""} ${passado ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold">{formatarDia(d)} · {formatarHora(d)}</div>
          <div className="text-sm text-[var(--mut)]">{culto.titulo}</div>
        </div>
        {admin && culto.tipo === "especial" && apagarCulto && (
          <button className="text-xs text-[var(--mut)] underline" onClick={() => apagarCulto(culto)}>Apagar</button>
        )}
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {postos.map((p) => {
          const e = culto.escalas.find((x) => x.posto_id === p.id);
          const eu = e?.perfil_id === meuId;
          return (
            <li key={p.id} className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-sm text-[var(--mut)]">{p.nome}</span>
              {admin && definir ? (
                <select
                  className="campo !px-3 !py-2 text-sm"
                  value={e?.perfil_id ?? ""}
                  onChange={(ev) => definir(culto, p, ev.target.value || null)}
                >
                  <option value="">— ninguém —</option>
                  {equipe.map((m) => (
                    <option key={m.id} value={m.id}>{m.nome || m.email}</option>
                  ))}
                </select>
              ) : (
                <span className={`flex-1 truncate text-sm ${eu ? "font-semibold" : ""}`}>
                  {nomeDe(equipe, e?.perfil_id ?? null) ?? <span className="text-[var(--mut)]">—</span>}
                  {eu && " (você)"}
                </span>
              )}
              {e?.perfil_id && <Selo status={e.status} />}
            </li>
          );
        })}
      </ul>
    </li>
  );
}
