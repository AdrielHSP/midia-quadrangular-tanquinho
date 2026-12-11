"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase, type Perfil } from "@/lib/supabase";

type Permitido = { email: string; papel: "admin" | "membro" };

export default function Admin() {
  const { perfil } = useAuth();
  const [membros, setMembros] = useState<Perfil[]>([]);
  const [permitidos, setPermitidos] = useState<Permitido[]>([]);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  const carregar = useCallback(async () => {
    const [m, p] = await Promise.all([
      supabase.from("perfis").select("*").order("nome"),
      supabase.from("emails_permitidos").select("email,papel").order("email"),
    ]);
    setMembros((m.data as Perfil[]) ?? []);
    setPermitidos((p.data as Permitido[]) ?? []);
  }, []);

  useEffect(() => {
    if (perfil?.papel === "admin") carregar();
  }, [perfil, carregar]);

  if (perfil?.papel !== "admin") return <p className="card">Só o admin acessa essa tela.</p>;

  async function liberar(e: React.FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    const { error } = await supabase.from("emails_permitidos").upsert({ email: em, papel: "membro" });
    setMsg(error ? "Não deu pra liberar esse e-mail." : `Liberado! Manda o link do app pra ${em} entrar em "Primeiro acesso".`);
    setEmail("");
    carregar();
  }

  async function alterar(m: Perfil, mudanca: Partial<Perfil>) {
    await supabase.from("perfis").update(mudanca).eq("id", m.id);
    if (mudanca.ativo === false) await supabase.from("emails_permitidos").delete().eq("email", m.email);
    carregar();
  }

  async function removerConvite(em: string) {
    await supabase.from("emails_permitidos").delete().eq("email", em);
    carregar();
  }

  const emailsComConta = new Set(membros.map((m) => m.email));
  const convitesPendentes = permitidos.filter((p) => !emailsComConta.has(p.email));
  const ativos = membros.filter((m) => m.ativo);
  const aguardando = membros.filter((m) => !m.ativo);

  return (
    <div>
      <h1 className="text-xl font-bold">Membros da equipe</h1>
      <p className="mt-1 text-sm text-[var(--mut)]">Libere o e-mail da pessoa e mande o link do app. No primeiro acesso ela cria a própria senha.</p>

      <form onSubmit={liberar} className="card mt-4 flex flex-col gap-3">
        <input type="email" inputMode="email" required className="campo" placeholder="email@da.pessoa"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn self-start">Liberar acesso</button>
        {msg && <p className="text-sm text-[var(--mut)]">{msg}</p>}
      </form>

      {aguardando.length > 0 && (
        <>
          <h2 className="titulo-secao">Pediram acesso</h2>
          <ul className="flex flex-col gap-2">
            {aguardando.map((m) => (
              <li key={m.id} className="card flex items-center gap-3">
                <div className="flex-1 truncate text-sm">{m.email}</div>
                <button className="btn !px-4 !py-1.5 text-sm" onClick={async () => {
                  await supabase.from("emails_permitidos").upsert({ email: m.email, papel: "membro" });
                  carregar();
                }}>Liberar</button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="titulo-secao">Equipe ({ativos.length})</h2>
      <ul className="flex flex-col gap-2">
        {ativos.map((m) => (
          <li key={m.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{m.nome || m.email}</div>
              <div className="truncate text-xs text-[var(--mut)]">{m.email} · {m.papel === "admin" ? "Admin" : "Membro"}</div>
            </div>
            {m.id !== perfil.id && (
              <div className="flex gap-2 text-xs">
                <button className="btn-sec !px-3 !py-1.5" onClick={() => alterar(m, { papel: m.papel === "admin" ? "membro" : "admin" })}>
                  {m.papel === "admin" ? "Tirar admin" : "Tornar admin"}
                </button>
                <button className="btn-sec !px-3 !py-1.5" onClick={() => {
                  if (confirm(`Remover o acesso de ${m.nome || m.email}?`)) alterar(m, { ativo: false });
                }}>Remover</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {convitesPendentes.length > 0 && (
        <>
          <h2 className="titulo-secao">Liberados que ainda não entraram</h2>
          <ul className="flex flex-col gap-2">
            {convitesPendentes.map((p) => (
              <li key={p.email} className="card flex items-center gap-3 text-sm">
                <span className="flex-1 truncate">{p.email}</span>
                <button className="text-[var(--mut)] underline" onClick={() => removerConvite(p.email)}>Cancelar</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
