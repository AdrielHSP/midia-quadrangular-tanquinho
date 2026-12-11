// Cultos fixos da Quadrangular Tanquinho (horário de Brasília):
// quarta 19h, domingo 19h e, no 2º domingo do mês, Santa Ceia às 8h.
export type CultoFixo = { data: Date; titulo: string; tipo: "quarta" | "domingo" | "santa_ceia" };

export function cultosEntre(inicio: Date, dias: number): CultoFixo[] {
  const lista: CultoFixo[] = [];
  const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  for (let i = 0; i < dias; i++, d.setDate(d.getDate() + 1)) {
    const dow = d.getDay();
    // horário de Brasília (-03:00), independente do fuso do aparelho
    const em = (h: number) =>
      new Date(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00-03:00`);
    if (dow === 3) lista.push({ data: em(19), titulo: "Culto de quarta", tipo: "quarta" });
    if (dow === 0) {
      if (d.getDate() >= 8 && d.getDate() <= 14) lista.push({ data: em(8), titulo: "Santa Ceia", tipo: "santa_ceia" });
      lista.push({ data: em(19), titulo: "Culto de domingo", tipo: "domingo" });
    }
  }
  return lista;
}

export function proximoCulto(agora = new Date()): CultoFixo {
  // considera o culto "em andamento" até 2h depois do início
  const limite = new Date(agora.getTime() - 2 * 3600 * 1000);
  return cultosEntre(limite, 15).find((c) => c.data > limite)!;
}

const fmtDia = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export const formatarDia = (d: Date) => {
  const s = fmtDia.format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const formatarHora = (d: Date) => fmtHora.format(d).replace(":", "h");
