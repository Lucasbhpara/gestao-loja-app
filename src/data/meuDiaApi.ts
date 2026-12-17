import { supabase } from '../lib/supabase';

// ---------------------------------------------------------------------------
// "Meu Dia" — aba pessoal do Lucas (finanças, contas, agenda, cozinha).
//
// Os dados ficam no esquema privado "meudia" do Supabase, fora da API: nem
// anon, nem authenticated, nem outro administrador conseguem ler as tabelas.
// Tudo passa por funções public.meudia_* que exigem o PIN pessoal a cada
// chamada (5 erros = 15 min bloqueado). O PIN fica só na memória enquanto o
// app está aberto — nunca é salvo no celular.
//
// Regra do Lucas: essa aba NUNCA é liberada para outra pessoa, nem quando
// ele pedir "liberar todos os meus acessos" para alguém.
// ---------------------------------------------------------------------------

export const MATRICULA_MEU_DIA = '7990353';
export function podeVerMeuDia(matricula: string | number | null | undefined): boolean {
  return String(matricula ?? '') === MATRICULA_MEU_DIA;
}

let pinSessao: string | null = null;
export function pinAtual() {
  return pinSessao;
}
export function esquecerPin() {
  pinSessao = null;
}

export type ErroMeuDia = 'sem_pin' | 'incorreto' | 'bloqueado' | 'codigo_ativacao_invalido' | string;

export class MeuDiaErro extends Error {
  constructor(public codigo: ErroMeuDia) {
    super(codigo);
  }
}

export function mensagemErro(codigo: ErroMeuDia): string {
  switch (codigo) {
    case 'sem_pin':
      return 'Você ainda não criou seu PIN.';
    case 'incorreto':
      return 'PIN incorreto.';
    case 'bloqueado':
      return 'Muitas tentativas erradas. Tente de novo em 15 minutos.';
    case 'codigo_ativacao_invalido':
      return 'Código de ativação inválido.';
    default:
      return codigo;
  }
}

async function chamar<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  if (data && typeof data === 'object' && !Array.isArray(data) && 'erro' in data) {
    throw new MeuDiaErro(String((data as { erro: string }).erro));
  }
  return data as T;
}

function comPin(): string {
  if (!pinSessao) throw new MeuDiaErro('incorreto');
  return pinSessao;
}

// ----- PIN -----
export async function entrarComPin(pin: string): Promise<Painel> {
  const painel = await chamar<Painel>('meudia_painel', { p_pin: pin });
  pinSessao = pin;
  return painel;
}

export async function criarPin(codigoAtivacao: string, pinNovo: string): Promise<void> {
  await chamar('meudia_definir_pin', { p_pin_novo: pinNovo, p_codigo_ativacao: codigoAtivacao.trim().toUpperCase() });
  pinSessao = pinNovo;
}

export async function trocarPin(pinAtualDigitado: string, pinNovo: string): Promise<void> {
  await chamar('meudia_definir_pin', { p_pin_novo: pinNovo, p_pin_atual: pinAtualDigitado });
  pinSessao = pinNovo;
}

// ----- Painel -----
export type ContaPendente = { id: number; nome: string; valor: number | null; vencimento: string; atrasada: boolean };
export type EventoAgenda = {
  id: number;
  dia?: string;
  titulo: string;
  hora: string | null;
  descricao: string | null;
  categoria: string;
  concluido: boolean;
  repetir: string;
};
export type PratoCardapio = {
  dia_semana: number;
  prato: string;
  carne: string | null;
  quantidade_kg: number | null;
  acompanhamentos: string | null;
  dica: string | null;
};
export type Painel = {
  hoje: string;
  inicio_controle: string;
  base_dia: number;
  base_referencia: string;
  gasto_hoje: number;
  economia_hoje: number | null;
  mercado_hoje: number;
  economia_mercado_hoje: number | null;
  gasto_mes: number;
  dias_controlados_mes: number;
  economia_mes: number;
  mercado_semana: number;
  teto_mercado_semana: number;
  contas_pendentes: ContaPendente[];
  total_pendente: number;
  contas_pagas: number;
  agenda_hoje: EventoAgenda[];
  cardapio_hoje: PratoCardapio | null;
  freezer_para_amanha: PratoCardapio | null;
};

export function buscarPainel(): Promise<Painel> {
  return chamar<Painel>('meudia_painel', { p_pin: comPin() });
}

// ----- Gastos -----
export const CATEGORIAS_GASTO = [
  { id: 'mercado', nome: 'Mercado' },
  { id: 'padaria', nome: 'Padaria' },
  { id: 'online', nome: 'Compras online' },
  { id: 'combustivel', nome: 'Combustível' },
  { id: 'lazer', nome: 'Lazer' },
  { id: 'farmacia', nome: 'Farmácia' },
  { id: 'casa', nome: 'Casa' },
  { id: 'filhos', nome: 'Filhos' },
  { id: 'outros', nome: 'Outros' },
] as const;

export const FORMAS_PAGAMENTO = [
  { id: 'nubank', nome: 'Nubank' },
  { id: 'mastercard', nome: 'Mastercard' },
  { id: 'pix', nome: 'Pix' },
  { id: 'debito', nome: 'Débito' },
  { id: 'dinheiro', nome: 'Dinheiro' },
] as const;

export type Gasto = {
  id: number;
  data: string;
  valor: number;
  categoria: string;
  descricao: string | null;
  loja: string | null;
  forma_pagamento: string | null;
  origem: string;
};

export function lancarGasto(g: { valor: number; categoria: string; descricao?: string; formaPagamento?: string; data?: string }) {
  return chamar<{ ok: boolean; id: number }>('meudia_lancar_gasto', {
    p_pin: comPin(),
    p_valor: g.valor,
    p_categoria: g.categoria,
    p_descricao: g.descricao || null,
    p_forma_pagamento: g.formaPagamento || null,
    p_data: g.data || null,
  });
}

export function listarGastos(de?: string, ate?: string): Promise<Gasto[]> {
  return chamar<Gasto[]>('meudia_listar_gastos', { p_pin: comPin(), p_de: de ?? null, p_ate: ate ?? null });
}

export function excluirGasto(id: number) {
  return chamar('meudia_excluir_gasto', { p_pin: comPin(), p_id: id });
}

// ----- Contas -----
export function marcarContaPaga(contaMesId: number, valor?: number | null, pago = true) {
  return chamar('meudia_pagar_conta', { p_pin: comPin(), p_conta_mes_id: contaMesId, p_valor: valor ?? null, p_pago: pago });
}

// ----- Agenda -----
export const CATEGORIAS_AGENDA = [
  { id: 'pessoal', nome: 'Pessoal' },
  { id: 'familia', nome: 'Família' },
  { id: 'trabalho', nome: 'Trabalho' },
  { id: 'saude', nome: 'Saúde' },
  { id: 'financeiro', nome: 'Financeiro' },
  { id: 'casa', nome: 'Casa' },
] as const;

export const REPETICOES = [
  { id: 'nao', nome: 'Não repete' },
  { id: 'diario', nome: 'Todo dia' },
  { id: 'semanal', nome: 'Toda semana' },
  { id: 'mensal', nome: 'Todo mês' },
  { id: 'anual', nome: 'Todo ano' },
] as const;

export function listarAgenda(de?: string, ate?: string): Promise<EventoAgenda[]> {
  return chamar<EventoAgenda[]>('meudia_agenda_listar', { p_pin: comPin(), p_de: de ?? null, p_ate: ate ?? null });
}

export function salvarEvento(e: {
  id?: number;
  titulo: string;
  data: string;
  hora?: string | null;
  descricao?: string;
  repetir?: string;
  categoria?: string;
}) {
  return chamar('meudia_agenda_salvar', {
    p_pin: comPin(),
    p_id: e.id ?? null,
    p_titulo: e.titulo,
    p_data: e.data,
    p_hora: e.hora || null,
    p_descricao: e.descricao || null,
    p_repetir: e.repetir ?? 'nao',
    p_categoria: e.categoria ?? 'pessoal',
  });
}

export function concluirEvento(id: number, concluido: boolean) {
  return chamar('meudia_agenda_concluir', { p_pin: comPin(), p_id: id, p_concluido: concluido });
}

export function excluirEvento(id: number) {
  return chamar('meudia_agenda_excluir', { p_pin: comPin(), p_id: id });
}

// ----- Utilidades -----
export function reais(v: number | null | undefined): string {
  if (v == null) return '—';
  return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function hojeIso(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
