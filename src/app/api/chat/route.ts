// Chat da equipe (teste): avisa todo mundo, menos quem escreveu, que chegou mensagem nova.
import { enviarPara, quemChamou, sbAdmin, servidorConfigurado, variaveisFaltando } from "@/lib/servidor";

export async function POST(req: Request) {
  if (!servidorConfigurado)
    return Response.json({ ok: false, motivo: `Faltam variáveis na Vercel: ${variaveisFaltando().join(", ")}` }, { status: 503 });
  const { perfil: eu, motivo } = await quemChamou(req);
  if (!eu) return Response.json({ ok: false, motivo }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id) return Response.json({ ok: false }, { status: 400 });

  const sb = sbAdmin();
  const { data: m } = await sb.from("chat_mensagens").select("autor_id,texto,criado_em").eq("id", id).maybeSingle();
  // só quem escreveu dispara, e só logo depois de mandar (evita reenvio)
  if (!m || m.autor_id !== eu.id || Date.now() - new Date(m.criado_em).getTime() > 2 * 60 * 1000)
    return Response.json({ ok: false }, { status: 403 });

  const { data: equipe } = await sb.from("perfis").select("id").eq("ativo", true).neq("id", eu.id);
  const texto = m.texto.replace(/\s+/g, " ").trim();
  const res = await enviarPara((equipe ?? []).map((p) => p.id as string), {
    titulo: `💬 ${eu.nome || "Alguém"}`,
    texto: texto.length > 140 ? `${texto.slice(0, 139)}…` : texto,
    url: "/chat",
    tag: "chat",
  });
  return Response.json({ ok: true, ...res });
}
