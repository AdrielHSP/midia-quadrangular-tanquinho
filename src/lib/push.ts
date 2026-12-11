"use client";

import { supabase } from "@/lib/supabase";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function b64ParaBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export type EstadoPush = "sem-suporte" | "precisa-instalar" | "bloqueado" | "desligado" | "ligado" | "sem-chave";

export const instalado = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export async function estadoPush(): Promise<EstadoPush> {
  if (!VAPID) return "sem-chave";
  if (ehIOS() && !instalado()) return "precisa-instalar";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "ligado" : "desligado";
}

// Precisa ser chamada a partir de um toque do usuário (exigência do iPhone).
export async function ativarPush(perfilId: string) {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return false;
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ParaBytes(VAPID) });
  const j = sub.toJSON();
  const { error } = await supabase
    .from("push_inscricoes")
    .upsert({ perfil_id: perfilId, endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, { onConflict: "endpoint" });
  return !error;
}

export async function desativarPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_inscricoes").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
}

export type RespostaNotificar = { ok: boolean; motivo?: string; pessoas?: number; aparelhos?: number; enviados?: number; erros?: string[] };

// Pede pro servidor mandar as notificações. Não trava a tela se falhar.
export async function notificar(corpo: Record<string, unknown>): Promise<RespostaNotificar> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, motivo: "sem login" };
    const r = await fetch("/api/notificar", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
    });
    return (await r.json().catch(() => ({ ok: false, motivo: `erro ${r.status} no servidor` }))) as RespostaNotificar;
  } catch {
    return { ok: false, motivo: "sem conexão" };
  }
}

// Texto curto pra mostrar na tela o que aconteceu com o envio
export function resumoEnvio(r: RespostaNotificar, publico: string) {
  if (!r.ok) return `Notificação não enviada: ${r.motivo ?? "erro desconhecido"}.`;
  const base =
    r.aparelhos === 0
      ? `Ninguém ${publico} ativou as notificações ainda, então ninguém foi avisado.`
      : `Notificação enviada pra ${r.enviados} de ${r.aparelhos} aparelho(s) ${publico}.`;
  return r.erros?.length ? `${base} Problemas: ${r.erros.join("; ")}` : base;
}
