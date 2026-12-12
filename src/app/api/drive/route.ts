// Teste: envio de vídeo pelo Google Drive.
// acao "sessao": abre o envio e devolve a URL pra onde o celular manda o vídeo.
// acao "publicar": libera o link do vídeo que acabou de subir.
// acao "apagar": apaga o vídeo do Drive (só quem subiu ou admin).
import { quemChamou, sbAdmin } from "@/lib/servidor";
import { abrirEnvio, apagarArquivo, driveConfigurado, driveFaltando, liberarLink } from "@/lib/drive";

type Corpo = { acao?: string; nome?: string; tipo?: string; tamanho?: number; id?: string };

export async function POST(req: Request) {
  if (!driveConfigurado)
    return Response.json({ ok: false, motivo: `Drive não configurado. Faltam na Vercel: ${driveFaltando().join(", ")}` }, { status: 503 });
  const { perfil: eu, motivo } = await quemChamou(req);
  if (!eu) return Response.json({ ok: false, motivo }, { status: 401 });
  const c = (await req.json().catch(() => ({}))) as Corpo;

  try {
    if (c.acao === "sessao") {
      if (!c.tipo?.startsWith("video/") || !c.tamanho) return Response.json({ ok: false, motivo: "só vídeo" }, { status: 400 });
      const origin = req.headers.get("origin") ?? new URL(req.url).origin;
      const nome = `${new Date().toISOString().slice(0, 10)} ${eu.nome || "equipe"} - ${(c.nome || "video.mp4").slice(0, 80)}`;
      return Response.json({ ok: true, url: await abrirEnvio(nome, c.tipo, c.tamanho, origin) });
    }
    if (c.acao === "publicar" && c.id) {
      await liberarLink(c.id);
      return Response.json({ ok: true });
    }
    if (c.acao === "apagar" && c.id) {
      const sb = sbAdmin();
      const arquivo = `drive:${c.id}`;
      const [a, m] = await Promise.all([
        sb.from("artes").select("enviado_por").eq("arquivo", arquivo).maybeSingle(),
        sb.from("midias").select("enviado_por").eq("arquivo", arquivo).maybeSingle(),
      ]);
      const dono = a.data?.enviado_por ?? m.data?.enviado_por;
      if (dono !== eu.id && eu.papel !== "admin") return Response.json({ ok: false }, { status: 403 });
      await apagarArquivo(c.id);
      return Response.json({ ok: true });
    }
    return Response.json({ ok: false }, { status: 400 });
  } catch (e) {
    return Response.json({ ok: false, motivo: (e as Error).message }, { status: 502 });
  }
}
