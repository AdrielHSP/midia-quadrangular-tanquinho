// Sem dependências de navegador: usado também nas rotas do servidor.
import type { Trabalho } from "@/lib/dados";

export const MAX_RESPONSAVEIS = 3;

// Lista de responsáveis do trabalho (cai pro responsavel_id se o banco ainda não foi atualizado)
export const responsaveisDe = (t: Pick<Trabalho, "responsaveis" | "responsavel_id">) =>
  t.responsaveis?.length ? t.responsaveis : t.responsavel_id ? [t.responsavel_id] : [];
