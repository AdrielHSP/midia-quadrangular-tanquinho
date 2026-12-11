"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";
import { Galeria } from "@/components/Galeria";
import { buscarCultos, type Culto } from "@/lib/dados";
import { formatarDia, formatarHora } from "@/lib/cultos";

type Album = { id: string; nome: string; data: string | null; culto_id: string | null; criado_por: string | null; total: number; capa?: string; capaVideo?: boolean };

const fmtData = (d: string) => d.split("-").reverse().join("/");

export default function MidiaPage() {
  const { perfil } = useAuth();
  const [albuns, setAlbuns] = useState<Album[] | null>(null);
  const [semAlbum, setSemAlbum] = useState(0);
  const [aberto, setAberto] = useState<Album | "sem" | null>(null);
  const [novo, setNovo] = useState(false);
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const [{ data: als }, { data: mids }] = await Promise.all([
      supabase.from("albuns").select("id,nome,data,culto_id,criado_por").order("data", { ascending: false, nullsFirst: false }).order("criado_em", { ascending: false }),
      supabase.from("midias").select("album_id,arquivo,tipo,criado_em").order("criado_em", { ascending: false }).limit(1000),
    ]);
    const lista: Album[] = ((als as Album[]) ?? []).map((a) => ({ ...a, total: 0 }));
    const capas: { a: Album; arquivo: string; video: boolean }[] = [];
    let sem = 0;
    for (const m of mids ?? []) {
      if (!m.album_id) { sem++; continue; }
      const a = lista.find((x) => x.id === m.album_id);
      if (!a) continue;
      a.total++;
      if (!capas.some((c) => c.a === a) && m.tipo === "foto") capas.push({ a, arquivo: m.arquivo, video: false });
    }
    if (capas.length) {
      const { data: urls } = await supabase.storage.from("midias").createSignedUrls(capas.map((c) => c.arquivo), 3600);
      urls?.forEach((u, i) => (capas[i].a.capa = u.signedUrl ?? undefined));
    }
    setAlbuns(lista);
    setSemAlbum(sem);
  }, []);

  useEffect(() => {
    if (perfil && !aberto) carregar();
  }, [perfil, aberto, carregar]);

  async function abrirNovo() {
    setNovo(true);
    const agora = Date.now();
    setCultos((await buscarCultos(new Date(agora - 30 * 86400000), new Date(agora + 86400000))).reverse());
  }

  async function criar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    const f = new FormData(ev.currentTarget);
    const cultoId = String(f.get("culto") || "");
    const culto = cultos.find((c) => c.id === cultoId);
    const nome = String(f.get("nome") || "").trim() || (culto ? `${culto.titulo} ${formatarDia(new Date(culto.inicio)).split(", ")[1] ?? ""}`.trim() : "");
    if (!nome) return setErro("Escolhe um culto ou dá um nome pro álbum.");
    const data = String(f.get("data") || "") || (culto ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(culto.inicio)) : null);
    const { data: novoAlbum, error } = await supabase.from("albuns").insert({ nome, data, culto_id: cultoId || null, criado_por: perfil!.id }).select("*").single();
    if (error) return setErro("Não deu pra criar o álbum.");
    setNovo(false);
    setAberto({ ...(novoAlbum as Album), total: 0 });
  }

  async function apagarAlbum(a: Album) {
    if (!confirm(`Apagar o álbum "${a.nome}"? As fotos e vídeos continuam no app, em "Sem álbum".`)) return;
    await supabase.from("albuns").delete().eq("id", a.id);
    setAberto(null);
  }

  if (!perfil) return null;

  if (aberto) {
    const a = aberto === "sem" ? null : aberto;
    return (
      <div>
        <button className="mb-3 text-sm text-[var(--mut)]" onClick={() => setAberto(null)}>‹ Álbuns</button>
        <Galeria
          tabela="midias"
          bucket="midias"
          titulo={a ? a.nome : "Sem álbum"}
          descricao={a ? `${a.data ? fmtData(a.data) + " · " : ""}Todo mundo da equipe pode subir e baixar.` : "Fotos e vídeos que não estão em nenhum álbum."}
          campoTexto="legenda"
          placeholderTexto="Legenda (opcional)"
          albumId={a ? a.id : ""}
          tituloExtra={
            a && (perfil.papel === "admin" || a.criado_por === perfil.id) ? (
              <button className="mt-2 text-xs text-[var(--mut)] underline" onClick={() => apagarAlbum(a)}>Apagar álbum</button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Imagens e vídeos</h1>
        {!novo && <button className="btn !py-2 text-sm" onClick={abrirNovo}>+ Álbum</button>}
      </div>
      <p className="mt-1 text-sm text-[var(--mut)]">Um álbum por culto ou evento. Abre o álbum pra subir fotos e vídeos.</p>

      {novo && (
        <form onSubmit={criar} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">Novo álbum</div>
          <select name="culto" className="campo" defaultValue="">
            <option value="">É de um culto? (opcional)</option>
            {cultos.map((c) => (
              <option key={c.id} value={c.id}>{formatarDia(new Date(c.inicio))} · {formatarHora(new Date(c.inicio))} · {c.titulo}</option>
            ))}
          </select>
          <input name="nome" className="campo" placeholder="Nome (ex.: Batismo, Retiro de jovens)" />
          <label className="flex flex-col gap-1 text-sm text-[var(--mut)]">Data (opcional)
            <input name="data" type="date" className="campo" />
          </label>
          <div className="flex gap-2">
            <button className="btn">Criar e abrir</button>
            <button type="button" className="btn-sec" onClick={() => setNovo(false)}>Cancelar</button>
          </div>
          {erro && <p className="text-sm text-red-600 dark:text-red-300">{erro}</p>}
        </form>
      )}

      {albuns === null ? null : albuns.length === 0 && semAlbum === 0 ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Nenhum álbum ainda. Toque em + Álbum pra criar o primeiro.</div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {albuns.map((a) => (
            <li key={a.id}>
              <button onClick={() => setAberto(a)} className="block w-full text-left">
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-[var(--card)]">
                  {a.capa ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.capa} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-3xl text-[var(--mut)]">📷</div>
                  )}
                </div>
                <div className="mt-1 truncate text-sm font-medium">{a.nome}</div>
                <div className="text-xs text-[var(--mut)]">{a.data ? `${fmtData(a.data)} · ` : ""}{a.total} arquivo(s)</div>
              </button>
            </li>
          ))}
          {semAlbum > 0 && (
            <li>
              <button onClick={() => setAberto("sem")} className="block w-full text-left">
                <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-[var(--card)] text-3xl text-[var(--mut)]">🗂️</div>
                <div className="mt-1 text-sm font-medium">Sem álbum</div>
                <div className="text-xs text-[var(--mut)]">{semAlbum} arquivo(s)</div>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
