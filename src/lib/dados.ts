import { supabase, type Perfil } from "@/lib/supabase";

export type Posto = { id: number; nome: string; ordem: number };
export type StatusEscala = "pendente" | "confirmado" | "recusado";
export type Escala = { id: string; culto_id: string; posto_id: number; perfil_id: string | null; status: StatusEscala };
export type Culto = {
  id: string;
  inicio: string;
  tipo: "quarta" | "domingo" | "santa_ceia" | "especial";
  titulo: string;
  observacao: string | null;
  escalas: Escala[];
};
export type Evento = { id: string; titulo: string; inicio: string; fim: string | null; local: string | null; descricao: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
export const dataISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Brasil não tem horário de verão desde 2019: -03:00 fixo.
export const montarInicio = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`).toISOString();

// Admin: garante que os cultos fixos existam do início do mês atual até o fim do mês seguinte.
// Se passar um mês (ano, mês 0-11), gera só aquele mês.
export async function garantirCultos(ano?: number, mes?: number) {
  const hoje = new Date();
  const de = ano !== undefined ? new Date(ano, mes!, 1) : new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const ate = ano !== undefined ? new Date(ano, mes! + 1, 0) : new Date(hoje.getFullYear(), hoje.getMonth() + 2, 0);
  await supabase.rpc("gerar_cultos", { de: dataISO(de), ate: dataISO(ate) });
}

// Limites de um mês no horário de Brasília
export const limitesMes = (ano: number, mes: number) => ({
  de: new Date(`${ano}-${pad(mes + 1)}-01T00:00:00-03:00`),
  ate: new Date(new Date(`${mes === 11 ? ano + 1 : ano}-${pad(mes === 11 ? 1 : mes + 2)}-01T00:00:00-03:00`).getTime() - 1),
});

export async function buscarCultos(de: Date, ate: Date): Promise<Culto[]> {
  const { data } = await supabase
    .from("cultos")
    .select("*, escalas(id,culto_id,posto_id,perfil_id,status)")
    .gte("inicio", de.toISOString())
    .lte("inicio", ate.toISOString())
    .order("inicio");
  return (data as Culto[]) ?? [];
}

export async function buscarPostos(): Promise<Posto[]> {
  const { data } = await supabase.from("postos").select("*").order("ordem");
  return (data as Posto[]) ?? [];
}

export async function buscarEquipe(): Promise<Perfil[]> {
  const { data } = await supabase.from("perfis").select("*").eq("ativo", true).order("nome");
  return (data as Perfil[]) ?? [];
}

export async function buscarEventos(de: Date, ate: Date): Promise<Evento[]> {
  const { data } = await supabase
    .from("eventos")
    .select("*")
    .gte("inicio", de.toISOString())
    .lte("inicio", ate.toISOString())
    .order("inicio");
  return (data as Evento[]) ?? [];
}

export const nomeDe = (equipe: Perfil[], id: string | null) => {
  if (!id) return null;
  const p = equipe.find((m) => m.id === id);
  return p ? p.nome || p.email : "Ex-membro";
};

export const STATUS_ROTULO: Record<StatusEscala, string> = {
  pendente: "Aguardando",
  confirmado: "Confirmado",
  recusado: "Não pode",
};

export type Trabalho = {
  id: string;
  titulo: string;
  descricao: string | null;
  responsavel_id: string | null;
  prazo: string | null;
  status: "a_fazer" | "feito";
  criado_em: string;
};

export const fmtPrazo = (d: string) => {
  const [y, m, dia] = d.split("-").map(Number);
  const dt = new Date(y, m - 1, dia);
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const diff = Math.round((dt.getTime() - hoje.getTime()) / 86400000);
  const s = `${String(dia).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  if (diff === 0) return `hoje (${s})`;
  if (diff === 1) return `amanhã (${s})`;
  if (diff < 0) return `${s} · atrasado`;
  return s;
};

