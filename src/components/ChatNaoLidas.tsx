"use client";

// Chat da equipe (teste): bolinha com quantas mensagens a pessoa ainda não viu.
// Cada um só enxerga a própria contagem.

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

export function ChatNaoLidas({ perfilId }: { perfilId: string }) {
  const path = usePathname();
  const noChat = path.startsWith("/chat");
  const [n, setN] = useState(0);

  const contar = useCallback(async () => {
    const { data: l } = await supabase.from("chat_leituras").select("lido_ate").eq("perfil_id", perfilId).maybeSingle();
    let q = supabase
      .from("chat_mensagens")
      .select("id", { count: "exact", head: true })
      .or(`autor_id.is.null,autor_id.neq.${perfilId}`);
    if (l?.lido_ate) q = q.gt("criado_em", l.lido_ate);
    const { count, error } = await q;
    setN(error ? 0 : (count ?? 0));
  }, [perfilId]);

  useEffect(() => {
    if (noChat) return;
    contar();
    const canal = supabase
      .channel("chat-nao-lidas")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_mensagens" }, () => contar())
      .subscribe();
    const aoVoltar = () => document.visibilityState === "visible" && contar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      supabase.removeChannel(canal);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [noChat, contar]);

  if (noChat || n === 0) return null;
  return (
    <span className="absolute -right-2 -top-1 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[18px] text-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}
