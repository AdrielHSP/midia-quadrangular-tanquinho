"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function Instalar() {
  const [ios, setIos] = useState(true);
  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
  }, []);

  return (
    <main className="mx-auto w-full max-w-xl px-5 pb-12 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <h1 className="text-2xl font-bold">Instalar o app</h1>
      <p className="mt-1 text-[var(--mut)]">Não precisa de loja. Leva 30 segundos.</p>

      <div className="mt-5 flex gap-2">
        <button onClick={() => setIos(true)} className={ios ? "btn" : "btn-sec"}>iPhone</button>
        <button onClick={() => setIos(false)} className={!ios ? "btn" : "btn-sec"}>Android</button>
      </div>

      {ios ? (
        <ol className="card mt-4 list-decimal space-y-3 pl-9">
          <li>Abra este link no <b>Safari</b>.</li>
          <li>Toque em <b>Compartilhar</b> (o quadrado com a seta pra cima).</li>
          <li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li>
          <li>Abra o app pelo ícone novo e faça o login.</li>
          <li>No seu perfil, toque em <b>Ativar notificações</b> e permita.</li>
        </ol>
      ) : (
        <ol className="card mt-4 list-decimal space-y-3 pl-9">
          <li>Abra este link no <b>Chrome</b>.</li>
          <li>Toque nos <b>três pontinhos</b> no canto de cima.</li>
          <li>Escolha <b>Instalar app</b> (ou Adicionar à tela inicial).</li>
          <li>Abra o app pelo ícone e faça o login.</li>
          <li>No seu perfil, toque em <b>Ativar notificações</b> e permita.</li>
        </ol>
      )}

      {ios && (
        <p className="mt-4 text-sm text-[var(--mut)]">
          As notificações no iPhone precisam do iOS 16.4 ou mais novo. Pra conferir: Ajustes &gt; Geral &gt; Sobre &gt; Versão do iOS.
        </p>
      )}

      <Link href="/" className="btn-sec mt-8">Voltar</Link>
    </main>
  );
}
