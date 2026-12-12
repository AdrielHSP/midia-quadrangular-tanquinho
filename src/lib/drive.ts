// Só roda no servidor. Teste: vídeos vão pro Google Drive da conta da mídia e o app guarda só o id.
// Usa um "refresh token" da conta da mídia (escopo drive.file: o app só enxerga o que ele mesmo criou).
import "server-only";

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
const REFRESH = process.env.GOOGLE_REFRESH_TOKEN ?? "";
const NOME_PASTA = process.env.GOOGLE_DRIVE_PASTA || "App Mídia QT - vídeos";

export const driveConfigurado = Boolean(CLIENT_ID && CLIENT_SECRET && REFRESH);
export const driveFaltando = () =>
  Object.entries({ GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: CLIENT_SECRET, GOOGLE_REFRESH_TOKEN: REFRESH })
    .filter(([, v]) => !v)
    .map(([k]) => k);

let cache: { token: string; ate: number } | null = null;
async function token() {
  if (cache && cache.ate > Date.now() + 60_000) return cache.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: REFRESH, grant_type: "refresh_token" }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!j.access_token) throw new Error(`Google recusou o login da conta da mídia (${j.error ?? r.status}: ${j.error_description ?? ""}). Gere o GOOGLE_REFRESH_TOKEN de novo.`);
  cache = { token: j.access_token, ate: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cache.token;
}

async function api(caminho: string, init: RequestInit = {}) {
  const r = await fetch(`https://www.googleapis.com${caminho}`, {
    ...init,
    headers: { authorization: `Bearer ${await token()}`, ...(init.headers ?? {}) },
  });
  return r;
}

let pastaId: string | null = null;
async function pasta() {
  if (pastaId) return pastaId;
  const q = `name = '${NOME_PASTA.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const r = await api(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`);
  const j = (await r.json()) as { files?: { id: string }[] };
  if (j.files?.[0]) return (pastaId = j.files[0].id);
  const c = await api("/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: NOME_PASTA, mimeType: "application/vnd.google-apps.folder" }),
  });
  const cj = (await c.json()) as { id?: string; error?: { message: string } };
  if (!cj.id) throw new Error(`não consegui criar a pasta no Drive (${cj.error?.message ?? c.status})`);
  return (pastaId = cj.id);
}

// Abre um envio "resumable": o celular manda o arquivo direto pro Google (não passa pela Vercel).
// O Origin precisa ser o do app pra o navegador conseguir mandar o arquivo (CORS).
export async function abrirEnvio(nome: string, tipo: string, tamanho: number, origin: string) {
  const r = await api("/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": tipo || "video/mp4",
      "x-upload-content-length": String(tamanho),
      origin,
    },
    body: JSON.stringify({ name: nome, parents: [await pasta()] }),
  });
  const url = r.headers.get("location");
  if (!url) throw new Error(`Drive recusou o envio (${r.status}: ${(await r.text()).slice(0, 160)})`);
  return url;
}

// Libera "qualquer pessoa com o link pode ver" (pra tocar no app sem login do Google).
export async function liberarLink(id: string) {
  const r = await api(`/drive/v3/files/${encodeURIComponent(id)}/permissions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
  if (!r.ok) throw new Error(`não consegui liberar o link (${r.status}: ${(await r.text()).slice(0, 160)})`);
}

export async function apagarArquivo(id: string) {
  const r = await api(`/drive/v3/files/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`Drive não apagou (${r.status})`);
}
