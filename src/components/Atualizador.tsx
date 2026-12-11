"use client";

import { useEffect } from "react";

// Confere se saiu versão nova do app (ao abrir, ao voltar pro app e a cada 5 min) e recarrega.
export function Atualizador() {
  useEffect(() => {
    const minha = process.env.NEXT_PUBLIC_VERSAO;
    if (!minha || minha === "dev") return;
    let recarregando = false;
    const checar = async () => {
      if (recarregando || document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/versao.json?t=${Date.now()}`, { cache: "no-store" });
        const { v } = await r.json();
        if (v && v !== "dev" && v !== minha) {
          recarregando = true;
          const reg = await navigator.serviceWorker?.getRegistration();
          await reg?.update().catch(() => {});
          window.location.reload();
        }
      } catch {}
    };
    checar();
    document.addEventListener("visibilitychange", checar);
    const t = setInterval(checar, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", checar);
      clearInterval(t);
    };
  }, []);
  return null;
}
