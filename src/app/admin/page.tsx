"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";

export default function Admin() {
  const { perfil } = useAuth();
  const [membros, setMembros] = useState<Perfil[]>([]);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("perfis").select("*").order("nome");
    setMembros((data as Perfil[]) ?? []);
  }, []);

  useEffect(() => {
    if (perfil?.papel === "admin") carregar();
  }, [perfil, carregar]);

  if (perfil?.papel !== "admin") return <p className="card">Só o admin acessa essa tela.</p>;

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const em = email.trim().toLowerCase();
    const nm = nome.trim();
    const existente = membros.find((m) => m.email.toLowerCase() === em);
    let error;
    if (existente) {
      ({ error } = await supabase.from("perfis").update({ nome: nm, ativo: true }).eq("id", existente.id));
    } else {
      ({ error } = await supabase.from("perfis").insert({ nome: nm, email: em, ativo: true, papel: "membro" }));
    }
    if (!error) await supabase.from("emails_permitidos").upsert({ email: em, papel: existente?.papel ?? "membro" });
    setMsg(error ? "Não deu pra adicionar. Confere o e-mail." : `${nm} adicionado! Já dá pra escalar. Manda o link do app pra entrar em "Primeiro acesso" com ${em}.`);
    if (!error) {
      setNome("");
      setEmail("");
    }
    carregar();
  }

  async function renomear(m: Perfil) {
    const novo = prompt("Nome que aparece na escala:", m.nome);
    if (!novo?.trim()) return;
    await supabase.from("perfis").update({ nome: novo.trim() }).eq("id", m.id);
    carregar();
  }

  async function liberar(m: Perfil) {
    await supabase.from("emails_permitidos").upsert({ email: m.email, papel: "membro" });
    carregar();
  }

  async function remover(m: Perfil) {
    if (!confirm(`Remover ${m.nome || m.email} da equipe?`)) return;
    await supabase.from("emails_permitidos").delete().eq("email", m.email);
    if (m.user_id) await supabase.from("perfis").update({ ativo: false }).eq("id", m.id);
    else await supabase.from("perfis").delete().eq("id", m.id);
    carregar();
  }

  async function alternarAdmin(m: Perfil) {
    const papel = m.papel === "admin" ? "membro" : "admin";
    await supabase.from("perfis").update({ papel }).eq("id", m.id);
    await supabase.from("emails_permitidos").upsert({ email: m.email, papel });
    carregar();
  }

  const ativos = membros.filter((m) => m.ativo);
  const aguardando = membros.filter((m) => !m.ativo && m.user_id);

  return (
    <div>
      <h1 className="text-xl font-bold">Membros da equipe</h1>
      <p className="mt-1 text-sm text-[var(--mut)]">
        Cadastre nome e e-mail. A pessoa já aparece na escala na hora, e quando fizer o primeiro acesso com esse e-mail, as escalas dela já estão lá.
      </p>

      <form onSubmit={adicionar} className="card mt-4 flex flex-col gap-3">
        <input required className="campo" placeholder="Nome (ex.: Maria Souza)" value={nome} onChange={(e) => setNome(e.target.value)} />
        <input type="email" inputMode="email" required className="campo" placeholder="E-mail da pessoa"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn self-start">Adicionar à equipe</button>
        {msg && <p className="text-sm text-[var(--mut)]">{msg}</p>}
      </form>

      {aguardando.length > 0 && (
        <>
          <h2 className="titulo-secao">Pediram acesso</h2>
          <ul className="flex flex-col gap-2">
            {aguardando.map((m) => (
              <li key={m.id} className="card flex items-center gap-3">
                <div className="flex-1 truncate text-sm">{m.email}</div>
                <button className="btn !px-4 !py-1.5 text-sm" onClick={() => liberar(m)}>Liberar</button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="titulo-secao">Equipe ({ativos.length})</h2>
      <ul className="flex flex-col gap-2">
        {ativos.map((m) => (
          <li key={m.id} className="card">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{m.nome || m.email}</div>
                <div className="truncate text-xs text-[var(--mut)]">{m.email} · {m.papel === "admin" ? "Admin" : "Membro"}</div>
              </div>
              {!m.user_id && (
                <span className="shrink-0 whitespace-nowrap rounded-full bg-black/5 px-2 py-0.5 text-[11px] text-[var(--mut)] dark:bg-white/10">
                  Ainda não entrou
                </span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <button className="btn-sec !px-3 !py-1.5" onClick={() => renomear(m)}>Editar nome</button>
              {m.id !== perfil.id && (
                <>
                  <button className="btn-sec !px-3 !py-1.5" onClick={() => alternarAdmin(m)}>
                    {m.papel === "admin" ? "Tirar admin" : "Tornar admin"}
                  </button>
                  <button className="btn-sec !px-3 !py-1.5" onClick={() => remover(m)}>Remover</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
