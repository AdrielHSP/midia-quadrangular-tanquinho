import { dia, enviarPara, hora, quemChamou, sbAdmin, servidorConfigurado, variaveisFaltando } from "@/lib/servidor";
import type { Trabalho } from "@/lib/dados";
import { responsaveisDe } from "@/lib/trabalhos";

type Corpo =
  | { tipo: "escala"; escalaIds: string[] }
  | { tipo: "aviso"; id: string }
  | { tipo: "trabalho"; id: string; para?: string[] }
  | { tipo: "pedido"; id: string }
  | { tipo: "arte" | "midia"; quantidade: number }
  | { tipo: "teste" };

type LinhaEscala = {
  perfil_id: string | null;
  cultos: { inicio: string; titulo: string } | null;
  postos: { nome: string } | null;
};

export async function POST(req: Request) {
  if (!servidorConfigurado)
    return Response.json({ ok: false, motivo: `Faltam variáveis na Vercel: ${variaveisFaltando().join(", ")}` }, { status: 503 });
  const { perfil: eu, motivo } = await quemChamou(req);
  if (!eu) return Response.json({ ok: false, motivo }, { status: 401 });
  const corpo = (await req.json()) as Corpo;
  const sb = sbAdmin();

  if (corpo.tipo === "teste") {
    const res = await enviarPara([eu.id], { titulo: "Notificações ativadas ✓", texto: "Você vai receber avisos da escala por aqui.", url: "/perfil" });
    return Response.json({ ok: true, ...res });
  }

  if (corpo.tipo === "escala") {
    if (eu.papel !== "admin") return Response.json({ ok: false }, { status: 403 });
    const ids = (corpo.escalaIds ?? []).slice(0, 500);
    if (!ids.length) return Response.json({ ok: true, enviados: 0 });
    const { data } = await sb.from("escalas").select("perfil_id, cultos(inicio,titulo), postos(nome)").in("id", ids);
    const porPessoa = new Map<string, LinhaEscala[]>();
    for (const l of (data ?? []) as unknown as LinhaEscala[]) {
      if (!l.perfil_id || !l.cultos) continue;
      porPessoa.set(l.perfil_id, [...(porPessoa.get(l.perfil_id) ?? []), l]);
    }
    for (const lista of porPessoa.values()) lista.sort((a, b) => a.cultos!.inicio.localeCompare(b.cultos!.inicio));
    const res = await enviarPara([...porPessoa.keys()], (pid) => {
      const l = porPessoa.get(pid)!;
      if (l.length === 1) {
        const c = l[0].cultos!;
        return { titulo: `Você foi escalado: ${l[0].postos?.nome}`, texto: `${dia(c.inicio)} às ${hora(c.inicio)} · ${c.titulo}. Confirma no app.`, url: "/escala" };
      }
      const primeiros = l.slice(0, 3).map((x) => `${dia(x.cultos!.inicio).split(",")[1]?.trim() ?? ""} ${x.postos?.nome}`).join(", ");
      return { titulo: `Você foi escalado em ${l.length} cultos`, texto: `${primeiros}${l.length > 3 ? "…" : ""}. Confirma no app.`, url: "/escala" };
    });
    return Response.json({ ok: true, ...res });
  }

  // Trabalho da semana: só o responsável
  if (corpo.tipo === "trabalho") {
    if (eu.papel !== "admin") return Response.json({ ok: false }, { status: 403 });
    const { data } = await sb.from("trabalhos").select("*").eq("id", corpo.id).maybeSingle();
    const t = data as Trabalho | null;
    // "para" limita aos responsáveis novos (na edição), mas nunca fora da lista do trabalho
    const ids = t ? responsaveisDe(t).filter((id) => !corpo.para || corpo.para.includes(id)) : [];
    if (!t || !ids.length) return Response.json({ ok: true, enviados: 0 });
    const prazo = t.prazo ? ` Prazo: ${t.prazo.split("-").reverse().slice(0, 2).join("/")}.` : "";
    const res = await enviarPara(ids, { titulo: "📝 Trabalho pra você", texto: `${t.titulo}.${prazo}`, url: "/trabalhos" });
    return Response.json({ ok: true, ...res });
  }

  // Pedido de arte: só o responsável
  if (corpo.tipo === "pedido") {
    const { data: pa } = await sb.from("pedidos_arte").select("titulo,data_postagem,responsavel_id,solicitante_id").eq("id", corpo.id).maybeSingle();
    if (!pa?.responsavel_id) return Response.json({ ok: true, pessoas: 0, aparelhos: 0, enviados: 0, erros: [] });
    if (eu.papel !== "admin" && pa.solicitante_id !== eu.id) return Response.json({ ok: false }, { status: 403 });
    const quando = pa.data_postagem ? ` Postagem: ${pa.data_postagem.split("-").reverse().slice(0, 2).join("/")}.` : "";
    const res = await enviarPara([pa.responsavel_id], { titulo: "🎨 Pedido de arte pra você", texto: `${pa.titulo}.${quando}`, url: "/pedidos" });
    return Response.json({ ok: true, ...res });
  }

  // Avisos e uploads: todo mundo da equipe, menos quem fez
  const { data: equipe } = await sb.from("perfis").select("id").eq("ativo", true).neq("id", eu.id);
  const todos = (equipe ?? []).map((p) => p.id as string);
  const quem = eu.nome || "Alguém";

  if (corpo.tipo === "aviso") {
    if (eu.papel !== "admin") return Response.json({ ok: false }, { status: 403 });
    const { data: a } = await sb.from("avisos").select("titulo,texto").eq("id", corpo.id).maybeSingle();
    if (!a) return Response.json({ ok: false }, { status: 404 });
    const res = await enviarPara(todos, { titulo: `📢 ${a.titulo}`, texto: (a.texto ?? "").slice(0, 140) || "Novo aviso da mídia.", url: "/avisos" });
    return Response.json({ ok: true, ...res });
  }

  if (corpo.tipo === "arte" || corpo.tipo === "midia") {
    const q = Math.max(1, Math.min(99, Number(corpo.quantidade) || 1));
    const arte = corpo.tipo === "arte";
    const res = await enviarPara(todos, {
      titulo: arte ? "🎨 Arte nova" : "📷 Mídia nova",
      texto: `${quem} subiu ${q} arquivo(s) em ${arte ? "Artes da semana" : "Imagens e vídeos"}.`,
      url: arte ? "/artes" : "/midia",
    });
    return Response.json({ ok: true, ...res });
  }

  return Response.json({ ok: false }, { status: 400 });
}
