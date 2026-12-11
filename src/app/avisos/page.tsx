"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";
import { buscarEquipe, nomeDe } from "@/lib/dados";
import { notificar, resumoEnvio } from "@/lib/push";

type Aviso = { id: string; titulo: string; texto: string | null; fixado: boolean; autor_id: string | null; criado_em: string };

const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default function AvisosPage() {
  const { perfil } = useAuth();
  const admin = perfil?.papel === "admin";
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [equipe, setEquipe] = useState<Perfil[]>([]);
  const [editando, setEditando] = useState<Aviso | "novo" | null>(null);
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("avisos").select("*").order("fixado", { ascending: false }).order("criado_em", { ascending: false });
    setAvisos((data as Aviso[]) ?? []);
    setEquipe(await buscarEquipe());
  }, []);

  useEffect(() => {
    if (perfil) carregar();
  }, [perfil, carregar]);

  if (!perfil) return null;

  async function salvar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErro("");
    const f = new FormData(ev.currentTarget);
    const dados = { titulo: String(f.get("titulo")).trim(), texto: String(f.get("texto") || "").trim() || null, fixado: f.get("fixado") === "on" };
    if (editando === "novo") {
      const { data, error } = await supabase.from("avisos").insert({ ...dados, autor_id: perfil!.id }).select("id").single();
      if (error) return setErro("Não deu pra salvar o aviso.");
      setInfo("Aviso publicado. Enviando notificação…");
      notificar({ tipo: "aviso", id: data.id }).then((r) =>
        setInfo(`Aviso publicado. ${resumoEnvio(r, "da equipe")} (Quem publica não recebe o próprio aviso. Pra testar no seu celular, use Perfil > Enviar teste.)`),
      );
    } else {
      const { error } = await supabase.from("avisos").update(dados).eq("id", (editando as Aviso).id);
      if (error) return setErro("Não deu pra salvar o aviso.");
    }
    setEditando(null);
    carregar();
  }

  async function apagar(a: Aviso) {
    if (!confirm(`Apagar o aviso "${a.titulo}"?`)) return;
    await supabase.from("avisos").delete().eq("id", a.id);
    carregar();
  }

  const atual = editando && editando !== "novo" ? editando : null;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Avisos</h1>
        {admin && !editando && <button className="btn !py-2 text-sm" onClick={() => setEditando("novo")}>+ Novo aviso</button>}
      </div>

      {editando && (
        <form key={atual?.id ?? "novo"} onSubmit={salvar} className="card mt-4 flex flex-col gap-3">
          <div className="font-medium">{atual ? "Editar aviso" : "Novo aviso"}</div>
          <input name="titulo" required className="campo" placeholder="Título (ex.: Ensaio sábado 15h)" defaultValue={atual?.titulo} />
          <textarea name="texto" rows={4} className="campo" placeholder="Detalhes (opcional)" defaultValue={atual?.texto ?? ""} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="fixado" defaultChecked={atual?.fixado} className="h-5 w-5 accent-[var(--acc)]" />
            Fixar no topo
          </label>
          <div className="flex gap-2">
            <button className="btn">Publicar</button>
            <button type="button" className="btn-sec" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {erro && <p className="mt-3 text-sm text-red-600 dark:text-red-300">{erro}</p>}
      {info && <p className="card mt-3 text-sm text-[var(--mut)]">{info}</p>}

      {avisos === null ? null : avisos.length === 0 ? (
        <div className="card mt-4 text-sm text-[var(--mut)]">Nenhum aviso por enquanto.</div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {avisos.map((a) => (
            <li key={a.id} className="card border-l-4 border-[var(--acc)]">
              <div className="flex items-start justify-between gap-2">
                <div className="font-medium">{a.fixado && "📌 "}{a.titulo}</div>
              </div>
              {a.texto && <div className="mt-1 whitespace-pre-line text-sm">{a.texto}</div>}
              <div className="mt-2 flex items-center justify-between text-xs text-[var(--mut)]">
                <span>{nomeDe(equipe, a.autor_id) ?? "Admin"} · {fmt.format(new Date(a.criado_em))}</span>
                {admin && (
                  <span className="flex gap-3">
                    <button className="underline" onClick={() => setEditando(a)}>Editar</button>
                    <button className="underline" onClick={() => apagar(a)}>Apagar</button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
