"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarEquipe, nomeDe, type PedidoArte } from "@/lib/dados";
import { notificar } from "@/lib/push";

type Item = {
  id: string;
  tipo: "foto" | "video";
  arquivo: string;
  texto: string | null;
  data: string | null;
  enviado_por: string | null;
  criado_em: string;
  url?: string;
};

type Config = {
  tabela: "artes" | "midias";
  bucket: "artes" | "midias";
  titulo: string;
  descricao: string;
  campoTexto: "titulo" | "legenda";
  placeholderTexto: string;
  campoData?: "data_postagem";
  rotuloData?: string;
  albumId?: string | null; // Mídia: mostra/sobe só nesse álbum ("" = sem álbum)
  tituloExtra?: React.ReactNode;
};

const LIMITE_MB = 50;

// Teste Drive: vídeo vai pro Google Drive da mídia e aqui fica "drive:<id>".
const DRIVE = "drive:";
const doDrive = (arquivo: string) => (arquivo.startsWith(DRIVE) ? arquivo.slice(DRIVE.length) : null);
const driveMiniatura = (id: string) => `https://drive.google.com/thumbnail?id=${id}&sz=w400`;
const drivePlayer = (id: string) => `https://drive.google.com/file/d/${id}/preview`;
const driveBaixar = (id: string) => `https://drive.google.com/uc?export=download&id=${id}`;

async function chamarDrive(corpo: Record<string, unknown>) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/drive", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify(corpo),
  });
  return { status: r.status, ...((await r.json().catch(() => ({}))) as { ok?: boolean; motivo?: string; url?: string }) };
}

// Manda o vídeo direto do celular pro Google (com progresso). Devolve o id do arquivo no Drive.
function subirNoDrive(url: string, f: File, progresso: (p: number) => void) {
  return new Promise<string>((ok, falha) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("content-type", f.type || "video/mp4");
    x.upload.onprogress = (e) => e.lengthComputable && progresso(e.loaded / e.total);
    x.onload = () => {
      try {
        const id = (JSON.parse(x.responseText) as { id?: string }).id;
        if (x.status < 300 && id) return ok(id);
      } catch {}
      falha(new Error(`Drive respondeu ${x.status}`));
    };
    x.onerror = () => falha(new Error("caiu a conexão no envio pro Drive"));
    x.send(f);
  });
}

// Reduz fotos grandes antes de subir (economiza espaço e dados). Vídeo sobe como está.
async function comprimirFoto(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/") || f.type === "image/gif" || f.size < 800 * 1024) return f;
  try {
    const bmp = await createImageBitmap(f);
    const max = 2400;
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.88));
    return b && b.size < f.size ? b : f;
  } catch {
    return f;
  }
}

const fmtData = (iso: string) => iso.split("T")[0].split("-").reverse().join("/");

export function Galeria(cfg: Config) {
  const { perfil } = useAuth();
  const [itens, setItens] = useState<Item[] | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [aberto, setAberto] = useState<Item | null>(null);
  const [form, setForm] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [texto, setTexto] = useState("");
  const [data, setData] = useState("");
  const [enviando, setEnviando] = useState("");
  const [erro, setErro] = useState("");
  const [pedidos, setPedidos] = useState<PedidoArte[]>([]);
  const [pedidoId, setPedidoId] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    const cols = `id,tipo,arquivo,texto:${cfg.campoTexto},${cfg.campoData ? `data:${cfg.campoData},` : ""}enviado_por,criado_em`;
    let q = supabase.from(cfg.tabela).select(cols);
    if (cfg.albumId !== undefined) q = cfg.albumId ? q.eq("album_id", cfg.albumId) : q.is("album_id", null);
    q = cfg.campoData ? q.order(cfg.campoData, { ascending: false, nullsFirst: false }) : q;
    const { data: linhas } = await q.order("criado_em", { ascending: false }).limit(120);
    const lista = ((linhas as unknown as Item[]) ?? []).map((i) => ({ ...i, data: i.data ?? null }));
    const noSupabase = lista.filter((i) => !doDrive(i.arquivo));
    if (noSupabase.length) {
      const { data: urls } = await supabase.storage.from(cfg.bucket).createSignedUrls(noSupabase.map((i) => i.arquivo), 3600);
      urls?.forEach((u, k) => (noSupabase[k].url = u.signedUrl ?? undefined));
    }
    setItens(lista);
    setEquipe(await buscarEquipe());
    if (cfg.tabela === "artes") {
      const { data: ps } = await supabase.from("pedidos_arte").select("*").in("status", ["pedido", "em_andamento"]).order("data_postagem");
      setPedidos((ps as PedidoArte[]) ?? []);
    }
  }, [cfg.bucket, cfg.campoData, cfg.campoTexto, cfg.tabela, cfg.albumId]);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  if (!perfil) return null;

  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    setErro("");
    const fs = Array.from(e.target.files ?? []);
    // Vídeo vai pro Drive (sem limite de 50 MB). Se o Drive não estiver configurado, o envio avisa.
    setArquivos(fs);
    if (fs.length) setForm(true);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!arquivos.length) return;
    setErro("");
    let falhas = 0;
    const avisos: string[] = [];
    for (let i = 0; i < arquivos.length; i++) {
      const f = arquivos[i];
      const rotulo = `Enviando ${i + 1} de ${arquivos.length}`;
      setEnviando(`${rotulo}...`);
      const video = f.type.startsWith("video/");
      let caminho: string;
      if (video) {
        // Teste Drive: abre o envio no servidor e o celular manda o vídeo direto pro Google
        const s = await chamarDrive({ acao: "sessao", nome: f.name, tipo: f.type || "video/mp4", tamanho: f.size });
        if (!s.url) {
          if (s.status === 503 && f.size <= LIMITE_MB * 1024 * 1024) {
            caminho = ""; // Drive não configurado: vídeo pequeno ainda sobe no Supabase
          } else {
            falhas++;
            avisos.push(s.motivo ?? `Drive indisponível (erro ${s.status})`);
            continue;
          }
        } else {
          try {
            const id = await subirNoDrive(s.url, f, (p) => setEnviando(`${rotulo} · ${Math.round(p * 100)}%`));
            const pub = await chamarDrive({ acao: "publicar", id });
            if (!pub.ok) avisos.push(`vídeo subiu mas o link não foi liberado: ${pub.motivo ?? pub.status}`);
            caminho = `${DRIVE}${id}`;
          } catch (err) {
            falhas++;
            avisos.push((err as Error).message);
            continue;
          }
        }
      } else caminho = "";
      if (!caminho) {
        const corpo = video ? f : await comprimirFoto(f);
        const ext = video ? (f.name.split(".").pop() || "mp4").toLowerCase() : corpo === f ? (f.name.split(".").pop() || "jpg").toLowerCase() : "jpg";
        caminho = `${perfil!.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const up = await supabase.storage.from(cfg.bucket).upload(caminho, corpo, {
          contentType: video ? f.type || "video/mp4" : corpo === f ? f.type : "image/jpeg",
        });
        if (up.error) {
          falhas++;
          continue;
        }
      }
      const linha: Record<string, unknown> = {
        tipo: video ? "video" : "foto",
        arquivo: caminho,
        [cfg.campoTexto]: texto.trim() || (cfg.campoTexto === "titulo" ? "" : null),
        enviado_por: perfil!.id,
      };
      const pedido = pedidos.find((p) => p.id === pedidoId);
      if (cfg.campoData && (data || pedido?.data_postagem)) linha[cfg.campoData] = data || pedido?.data_postagem;
      if (cfg.campoTexto === "titulo" && !texto.trim() && pedido) linha.titulo = pedido.titulo;
      if (cfg.albumId) linha.album_id = cfg.albumId;
      const ins = await supabase.from(cfg.tabela).insert(linha).select("id").single();
      if (ins.error) {
        falhas++;
        if (!doDrive(caminho)) await supabase.storage.from(cfg.bucket).remove([caminho]);
      } else if (pedido) {
        // a arte do pedido chegou: marca como pronta
        await supabase.from("pedidos_arte").update({ status: "pronta", arte_id: ins.data.id, responsavel_id: pedido.responsavel_id ?? perfil!.id }).eq("id", pedido.id);
      }
    }
    setEnviando("");
    const ok = arquivos.length - falhas;
    if (ok > 0) notificar({ tipo: cfg.tabela === "artes" ? "arte" : "midia", quantidade: ok });
    if (falhas || avisos.length)
      setErro([falhas ? `${falhas} arquivo(s) não subiram. Confere a internet e tenta de novo.` : "", ...new Set(avisos)].filter(Boolean).join(" "));
    setArquivos([]);
    setTexto("");
    setPedidoId("");
    setForm(false);
    if (input.current) input.current.value = "";
    carregar();
  }

  async function apagar(i: Item) {
    if (!confirm("Apagar esse arquivo?")) return;
    const d = doDrive(i.arquivo);
    if (d) {
      const r = await chamarDrive({ acao: "apagar", id: d });
      if (!r.ok) return alert(`Não consegui apagar do Drive: ${r.motivo ?? r.status}`);
    } else await supabase.storage.from(cfg.bucket).remove([i.arquivo]);
    await supabase.from(cfg.tabela).delete().eq("id", i.id);
    setAberto(null);
    carregar();
  }

  const podeApagar = (i: Item) => i.enviado_por === perfil.id || perfil.papel === "admin";

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="min-w-0 truncate text-xl font-bold">{cfg.titulo}</h1>
        <button className="btn !py-2 text-sm" onClick={() => input.current?.click()} disabled={!!enviando}>
          + Adicionar
        </button>
      </div>
      <p className="mt-1 text-sm text-[var(--mut)]">{cfg.descricao}</p>
      {cfg.tituloExtra}

      <input ref={input} type="file" accept="image/*,video/*" multiple className="hidden" onChange={escolher} />

      {form && arquivos.length > 0 && (
        <form onSubmit={enviar} className="card mt-4 flex flex-col gap-3">
          <div className="text-sm">
            {arquivos.length} arquivo(s): {arquivos.filter((f) => f.type.startsWith("image/")).length} foto(s),{" "}
            {arquivos.filter((f) => f.type.startsWith("video/")).length} vídeo(s)
          </div>
          {cfg.tabela === "artes" && pedidos.length > 0 && (
            <select className="campo" value={pedidoId} onChange={(e) => setPedidoId(e.target.value)}>
              <option value="">É de algum pedido de arte? (opcional)</option>
              {pedidos.map((p) => <option key={p.id} value={p.id}>{p.titulo}</option>)}
            </select>
          )}
          <input className="campo" placeholder={cfg.placeholderTexto} value={texto} onChange={(e) => setTexto(e.target.value)} />
          {cfg.campoData && (
            <label className="flex flex-col gap-1 text-sm text-[var(--mut)]">
              {cfg.rotuloData}
              <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
            </label>
          )}
          <div className="flex gap-2">
            <button className="btn" disabled={!!enviando}>{enviando || "Enviar"}</button>
            {!enviando && (
              <button type="button" className="btn-sec" onClick={() => { setForm(false); setArquivos([]); }}>Cancelar</button>
            )}
          </div>
        </form>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}

      {itens === null ? null : itens.length === 0 ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Nada por aqui ainda. Toque em + Adicionar pra subir foto ou vídeo.</div>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-1.5">
          {itens.map((i) => (
            <li key={i.id}>
              <button onClick={() => setAberto(i)} className="relative block aspect-square w-full overflow-hidden rounded-lg bg-[var(--card)]">
                {i.url && i.tipo === "foto" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.url} alt={i.texto ?? ""} loading="lazy" className="h-full w-full object-cover" />
                )}
                {i.url && i.tipo === "video" && (
                  <video src={`${i.url}#t=0.1`} preload="metadata" muted playsInline className="h-full w-full object-cover" />
                )}
                {doDrive(i.arquivo) && (
                  // miniatura do Drive (pode levar uns minutos pra aparecer depois do envio)
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={driveMiniatura(doDrive(i.arquivo)!)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full bg-black object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                )}
                {i.tipo === "video" && (
                  <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 text-[10px] text-white">▶ vídeo</span>
                )}
                {i.data && (
                  <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] text-white">{fmtData(i.data)}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {aberto && (
        <div className="fixed inset-0 z-30 flex flex-col bg-black/95 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white" onClick={() => setAberto(null)}>
          <div className="flex items-center justify-between p-3" onClick={(e) => e.stopPropagation()}>
            <button className="px-2 py-1 text-sm" onClick={() => setAberto(null)}>✕ Fechar</button>
            <div className="flex gap-3 text-sm">
              {doDrive(aberto.arquivo) ? (
                <a href={driveBaixar(doDrive(aberto.arquivo)!)} target="_blank" rel="noreferrer" className="underline">Baixar</a>
              ) : (
                aberto.url && <a href={`${aberto.url}&download=`} className="underline">Baixar</a>
              )}
              {podeApagar(aberto) && <button className="text-red-300 underline" onClick={() => apagar(aberto)}>Apagar</button>}
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-hidden px-2" onClick={(e) => e.stopPropagation()}>
            {doDrive(aberto.arquivo) ? (
              <iframe src={drivePlayer(doDrive(aberto.arquivo)!)} allow="autoplay; fullscreen" allowFullScreen className="aspect-video w-full max-h-full rounded bg-black" />
            ) : aberto.tipo === "foto" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={aberto.url} alt="" className="max-h-full max-w-full object-contain" />
            ) : (
              <video src={aberto.url} controls playsInline autoPlay className="max-h-full max-w-full" />
            )}
          </div>
          <div className="p-4 text-sm" onClick={(e) => e.stopPropagation()}>
            {aberto.texto && <div className="font-medium">{aberto.texto}</div>}
            <div className="opacity-70">
              {nomeDe(equipe, aberto.enviado_por) ?? "—"} · enviado em {fmtData(aberto.criado_em)}
              {aberto.data && ` · postar em ${fmtData(aberto.data)}`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
