// Só roda no servidor (rotas /api). Usa a chave secreta do Supabase e as chaves VAPID.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SECRETA = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const VAPID_PUB = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIV = process.env.VAPID_PRIVATE_KEY ?? "";

export const servidorConfigurado = Boolean(URL_SB && SECRETA && VAPID_PUB && VAPID_PRIV);

export const sbAdmin = () =>
  createClient(URL_SB, SECRETA, { auth: { persistSession: false, autoRefreshToken: false } });

let vapidOk = false;
function vapid() {
  if (!vapidOk) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://midia-quadrangular-tanquinho.vercel.app", VAPID_PUB, VAPID_PRIV);
    vapidOk = true;
  }
}

export type Aviso = { titulo: string; texto: string; url?: string };

// Manda pra todos os aparelhos de cada perfil. Remove inscrições que expiraram.
export async function enviarPara(perfilIds: string[], msg: Aviso | ((perfilId: string) => Aviso)) {
  if (!perfilIds.length) return 0;
  vapid();
  const sb = sbAdmin();
  const { data: subs } = await sb.from("push_inscricoes").select("id,perfil_id,endpoint,p256dh,auth").in("perfil_id", [...new Set(perfilIds)]);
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
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) mortos.push(s.id);
      }
    }),
  );
  if (mortos.length) await sb.from("push_inscricoes").delete().in("id", mortos);
  return enviados;
}

// Descobre quem chamou a rota a partir do token de login do app
export async function quemChamou(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return null;
  const sb = sbAdmin();
  const { data } = await sb.auth.getUser(token);
  if (!data.user) return null;
  const { data: perfil } = await sb.from("perfis").select("id,nome,papel,ativo").eq("user_id", data.user.id).maybeSingle();
  return perfil?.ativo ? (perfil as { id: string; nome: string; papel: string; ativo: boolean }) : null;
}

const fDia = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const fHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
export const dia = (iso: string) => {
  const s = fDia.format(new Date(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const hora = (iso: string) => fHora.format(new Date(iso)).replace(":", "h");
