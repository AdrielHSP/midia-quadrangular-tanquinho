import { enviarPara, hora, sbAdmin, servidorConfigurado } from "@/lib/servidor";
import type { Trabalho } from "@/lib/dados";
import { responsaveisDe } from "@/lib/trabalhos";

type Linha = { perfil_id: string | null; status: string; cultos: { inicio: string; titulo: string } | null; postos: { nome: string } | null };

// Chamado 1x por dia pela Vercel (vercel.json). Lembra quem está escalado nos cultos de amanhã.
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) return new Response("não autorizado", { status: 401 });
  if (!servidorConfigurado) return Response.json({ ok: false, motivo: "faltam variáveis" }, { status: 503 });

  // "amanhã" no horário de Brasília
  const hojeSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const inicioAmanha = new Date(new Date(`${hojeSP}T00:00:00-03:00`).getTime() + 86400000);
  const fimAmanha = new Date(inicioAmanha.getTime() + 86400000 - 1);

  const sb = sbAdmin();
  const { data } = await sb
    .from("escalas")
    .select("perfil_id,status, cultos!inner(inicio,titulo), postos(nome)")
    .gte("cultos.inicio", inicioAmanha.toISOString())
    .lte("cultos.inicio", fimAmanha.toISOString());

  const porPessoa = new Map<string, Linha[]>();
  for (const l of (data ?? []) as unknown as Linha[]) {
    if (!l.perfil_id || !l.cultos || l.status === "recusado") continue;
    porPessoa.set(l.perfil_id, [...(porPessoa.get(l.perfil_id) ?? []), l]);
  }

  const n = await enviarPara([...porPessoa.keys()], (pid) => {
    const l = porPessoa.get(pid)!.sort((a, b) => a.cultos!.inicio.localeCompare(b.cultos!.inicio));
    const partes = l.map((x) => `${x.postos?.nome} às ${hora(x.cultos!.inicio)}`).join(" e ");
    const pendente = l.some((x) => x.status === "pendente");
    return {
      titulo: "⏰ Amanhã você está na escala",
      texto: `${partes} (${l[0].cultos!.titulo}).${pendente ? " Ainda falta confirmar!" : ""}`,
      url: "/escala",
    };
  });
  // Trabalhos com prazo amanhã e ainda não feitos: lembra o responsável
  const amanhaSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(inicioAmanha);
  const { data: trabs } = await sb.from("trabalhos").select("*").eq("status", "a_fazer").eq("prazo", amanhaSP);
  const porResp = new Map<string, string[]>();
  for (const t of (trabs ?? []) as Trabalho[])
    for (const pid of responsaveisDe(t)) porResp.set(pid, [...(porResp.get(pid) ?? []), t.titulo]);
  const nt = await enviarPara([...porResp.keys()], (pid) => {
    const l = porResp.get(pid)!;
    return { titulo: "📝 Prazo amanhã", texto: l.length === 1 ? l[0] : `${l.length} trabalhos: ${l.slice(0, 3).join(", ")}`, url: "/trabalhos" };
  });
  return Response.json({ ok: true, escala: n, trabalhos: nt });
}
