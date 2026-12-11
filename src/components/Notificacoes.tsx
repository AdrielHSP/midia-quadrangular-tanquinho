"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ativarPush, desativarPush, estadoPush, notificar, resumoEnvio, type EstadoPush } from "@/lib/push";

export function Notificacoes({ perfilId }: { perfilId: string }) {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    estadoPush().then(setEstado);
  }, []);

  async function ligar() {
    setOcupado(true);
    setMsg("");
    const ok = await ativarPush(perfilId).catch(() => false);
    setEstado(await estadoPush());
    setOcupado(false);
    if (ok) {
      const r = await notificar({ tipo: "teste" });
      setMsg(r.ok && r.enviados ? "Pronto! Mandamos uma notificação de teste pra este aparelho." : resumoEnvio(r, "seus"));
    } else setMsg("Não deu pra ativar. Se você negou a permissão, libera nos ajustes do celular.");
  }

  async function desligar() {
    setOcupado(true);
    await desativarPush();
    setEstado(await estadoPush());
    setOcupado(false);
  }

  if (estado === null) return <div className="card text-sm text-[var(--mut)]">Verificando…</div>;

  return (
    <div className="card flex flex-col gap-3 text-sm">
      {estado === "ligado" && (
        <>
          <p>✅ Notificações ativadas neste aparelho. Você recebe quando for escalado, o lembrete na véspera, avisos e artes novas.</p>
          <div className="flex gap-2">
            <button className="btn-sec !py-2" disabled={ocupado} onClick={async () => {
              setMsg("Enviando…");
              const r = await notificar({ tipo: "teste" });
              setMsg(r.ok && r.enviados ? `Teste enviado pra ${r.enviados} aparelho(s) seu(s). Se não chegou, confira se o celular não está no modo Foco/Não perturbe.` : resumoEnvio(r, "seus"));
            }}>Enviar teste</button>
            <button className="btn-sec !py-2" disabled={ocupado} onClick={desligar}>Desativar</button>
          </div>
        </>
      )}
      {estado === "desligado" && (
        <>
          <p className="text-[var(--mut)]">Receba no celular quando for escalado, o lembrete na véspera do culto, avisos e artes novas.</p>
          <button className="btn self-start" disabled={ocupado} onClick={ligar}>{ocupado ? "Ativando…" : "Ativar notificações"}</button>
        </>
      )}
      {estado === "precisa-instalar" && (
        <p className="text-[var(--mut)]">
          No iPhone, as notificações só funcionam com o app instalado na tela inicial.{" "}
          <Link href="/instalar" className="underline">Veja como instalar</Link> e depois volte aqui pelo ícone do app.
        </p>
      )}
      {estado === "bloqueado" && (
        <p className="text-[var(--mut)]">
          As notificações estão bloqueadas. iPhone: Ajustes &gt; Notificações &gt; Mídia QT &gt; Permitir. Android: segure o ícone do app &gt; Informações &gt; Notificações.
        </p>
      )}
      {estado === "sem-suporte" && (
        <p className="text-[var(--mut)]">Esse navegador não aceita notificações. No iPhone, atualize pro iOS 16.4 ou mais novo e use o app instalado. No Android, use o Chrome.</p>
      )}
      {estado === "sem-chave" && <p className="text-[var(--mut)]">As notificações ainda não foram configuradas pelo admin.</p>}
      {msg && <p className="text-[var(--mut)]">{msg}</p>}
    </div>
  );
}
