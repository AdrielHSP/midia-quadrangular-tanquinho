// Só roda no servidor (rotas /api). Usa a chave secreta do Supabase e as chaves VAPID.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const VAPID_PUB = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIV = process.env.VAPID_PRIVATE_KEY ?? "";

export const servidorConfigurado = Boolean(URL_SB && SECRETA && VAPID_PUB && VAPID_PRIV);
export const variaveisFaltando = () =>
  Object.entries({ NEXT_PUBLIC_SUPABASE_URL: URL_SB, SUPABASE_SERVICE_ROLE_KEY: SECRETA, NEXT_PUBLIC_VAPID_PUBLIC_KEY: VAPID_PUB, VAPID_PRIVATE_KEY: VAPID_PRIV })
    .filter(([, v]) => !v)
    .map(([k]) => k);

export type Resultado = { pessoas: number; aparelhos: number; enviados: number; erros: string[] };

export const sbAdmin = () =>
  createClient(URL_SB, SECRETA, { auth: { persistSession: false, autoRefreshToken: false } });

let vapidOk = false;
function vapid() {
  if (!vapidOk) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://midia-quadrangular-tanquinho.vercel.app", VAPID_PUB, VAPID_PRIV);
    vapidOk = true;
  }
}

// tag: notificações com a mesma tag se substituem (não empilham)
export type Aviso = { titulo: string; texto: string; url?: string; tag?: string };

// Manda pra todos os aparelhos de cada perfil. Remove inscrições que expiraram.
export async function enviarPara(perfilIds: string[], msg: Aviso | ((perfilId: string) => Aviso)): Promise<Resultado> {
  const r: Resultado = { pessoas: new Set(perfilIds).size, aparelhos: 0, enviados: 0, erros: [] };
  if (!perfilIds.length) return r;
  try {
    vapid();
  } catch (e) {
    r.erros.push(`chave VAPID inválida: ${(e as Error).message}`);
    return r;
  }
  const sb = sbAdmin();
  const { data: subs, error } = await sb.from("push_inscricoes").select("id,perfil_id,endpoint,p256dh,auth").in("perfil_id", [...new Set(perfilIds)]);
  if (error) {
    r.erros.push(`Supabase: ${error.message} (confira SUPABASE_SERVICE_ROLE_KEY)`);
    return r;
  }
  r.aparelhos = subs?.length ?? 0;
  let enviados = 0;
  const mortos: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const m = typeof msg === "function" ? msg(s.perfil_id) : msg;
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(m),
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
        enviados++;
      } catch (e) {
        const err = e as { statusCode?: number; body?: string; message?: string };
        if (err.statusCode === 404 || err.statusCode === 410) mortos.push(s.id);
        else r.erros.push(`envio ${err.statusCode ?? ""}: ${(err.body || err.message || "").slice(0, 120)}`);
      }
    }),
  );
  if (mortos.length) {
    await sb.from("push_inscricoes").delete().in("id", mortos);
    r.erros.push(`${mortos.length} aparelho(s) com inscrição vencida foram removidos (precisam ativar de novo)`);
  }
  r.enviados = enviados;
  return r;
}

// Descobre quem chamou a rota a partir do token de login do app.
// O login é validado com a chave pública (funciona com chave nova sb_... ou antiga eyJ...);
// a chave secreta só é usada pra ler o perfil e mandar as notificações.
export async function quemChamou(req: Request): Promise<{ perfil: Perfil | null; motivo?: string }> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return { perfil: null, motivo: "sem login" };
  const publico = createClient(URL_SB, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await publico.auth.getUser(token);
  if (!data.user) return { perfil: null, motivo: `login não validado (${error?.message ?? "sem usuário"}). Saia e entre de novo no app.` };
  const { data: perfil, error: e2 } = await sbAdmin().from("perfis").select("id,nome,papel,ativo").eq("user_id", data.user.id).maybeSingle();
  if (e2) return { perfil: null, motivo: `chave secreta do Supabase recusada (${e2.message}). Confira SUPABASE_SERVICE_ROLE_KEY na Vercel.` };
  if (!perfil?.ativo) return { perfil: null, motivo: "perfil não encontrado ou não liberado" };
  return { perfil: perfil as Perfil };
}
type Perfil = { id: string; nome: string; papel: string; ativo: boolean };

const fDia = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const fHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
export const dia = (iso: string) => {
  const s = fDia.format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const hora = (iso: string) => fHora.format(new Date(iso)).replace(":", "h");
