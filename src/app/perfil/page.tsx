"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/Auth";
import { supabase } from "@/lib/supabase";

export default function PerfilPage() {
  const { perfil, recarregarPerfil, sair } = useAuth();
  const [nome, setNome] = useState("");
  const [salvo, setSalvo] = useState(false);
  const [instalado, setInstalado] = useState(true);

  useEffect(() => {
    if (perfil) setNome(perfil.nome);
  }, [perfil]);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalado(standalone);
  }, []);

  if (!perfil) return null;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    await supabase.from("perfis").update({ nome: nome.trim() }).eq("id", perfil!.id);
    await recarregarPerfil();
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  }

  return (
    <div>
      <h1 className="text-xl font-bold">Seu perfil</h1>

      <form onSubmit={salvar} className="card mt-4 flex flex-col gap-3">
        <label className="text-sm text-[var(--mut)]" htmlFor="nome">Nome que aparece na escala</label>
        <input id="nome" className="campo" value={nome} onChange={(e) => setNome(e.target.value)} required />
        <p className="text-sm text-[var(--mut)]">{perfil.email} · {perfil.papel === "admin" ? "Admin" : "Membro"}</p>
        <button className="btn self-start">{salvo ? "Salvo!" : "Salvar"}</button>
      </form>

      <h2 className="titulo-secao">Notificações</h2>
      <div className="card text-sm text-[var(--mut)]">
        O botão de ativar notificações chega na próxima etapa do app.
        {!instalado && (
          <> Pra receber no celular, primeiro <Link href="/instalar" className="underline">instale o app na tela inicial</Link>.</>
        )}
      </div>

      {perfil.papel === "admin" && (
        <>
          <h2 className="titulo-secao">Administração</h2>
          <Link href="/admin" className="card block font-medium">Gerenciar membros da equipe →</Link>
        </>
      )}

      <div className="mt-8 flex flex-col gap-3">
        <Link href="/instalar" className="btn-sec">Como instalar no celular</Link>
        <button onClick={sair} className="btn-sec">Sair</button>
      </div>
    </div>
  );
}
