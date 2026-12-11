"use client";

import { useEffect, useState } from "react";
import { cultosEntre, formatarDia, formatarHora, type CultoFixo } from "@/lib/cultos";

export default function Agenda() {
  const [cultos, setCultos] = useState<CultoFixo[]>([]);
  useEffect(() => setCultos(cultosEntre(new Date(), 28)), []);

  return (
    <div>
      <h1 className="text-xl font-bold">Agenda</h1>
      <p className="mt-1 text-sm text-[var(--mut)]">Próximas 4 semanas. Eventos extras entram na etapa 2.</p>
      <ul className="mt-4 flex flex-col gap-2">
        {cultos.map((c) => (
          <li key={c.data.toISOString()} className={`card flex items-center gap-4 ${c.tipo === "santa_ceia" ? "border-l-4 border-[var(--acc)]" : ""}`}>
            <div className="w-14 text-center font-bold text-[var(--sec-txt)]">{formatarHora(c.data)}</div>
            <div>
              <div className="font-medium">{c.titulo}</div>
              <div className="text-sm text-[var(--mut)]">{formatarDia(c.data)}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
