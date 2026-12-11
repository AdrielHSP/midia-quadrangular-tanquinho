import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseConfigurado = Boolean(url && key);

// Cliente único no navegador. A segurança fica no banco (RLS), então a chave pública é segura aqui.
export const supabase = createClient(url || "http://localhost", key || "sem-chave", {
  // Sessão fica salva no aparelho e se renova sozinha: a pessoa só digita a senha de novo se tocar em Sair.
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export type Perfil = {
  id: string;
  user_id: string | null; // vazio = cadastrado pelo admin, ainda não fez o 1º acesso
  nome: string;
  email: string;
  papel: "admin" | "membro";
  ativo: boolean;
  criado_em: string;
};
