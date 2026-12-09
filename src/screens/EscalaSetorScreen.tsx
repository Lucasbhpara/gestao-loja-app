import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, TextInput } from 'react-native';
import { Feather } from '@expo/vector-icons';
import CabecalhoTela from '../components/CabecalhoTela';
import { colors, radius, spacing } from '../theme/colors';
import { supabase } from '../lib/supabase';
import { ColaboradorLoja, buscarColaboradoresLoja } from '../data/colaboradoresLojaApi';
import {
  ModuloEscala,
  RegistroDia,
  VagaEscala,
  NOMES_DIA,
  MESES,
  carregarModulo,
  buscarRegistros,
  somarDias,
  segundaDaSemana,
  semanaEm5x2,
  diaSemana,
  hoje,
  ddmm,
} from '../data/escala5x2Api';
import { nomeCurto } from '../lib/pdvDistribuicao';
import { compartilharPdf } from '../lib/compartilharPdf';

// Escala do setor, só para ver — feita para o encarregado entender rápido:
//   Dia     → quem trabalha e quem folga no dia (por turno)
//   Semana  → os 7 dias de cada grupo, sem precisar arrastar a tela
//   Pessoa  → calendário do mês de uma pessoa, com as folgas pintadas
// Ninguém altera nada por aqui; as mudanças continuam no portal.

export const NOME_SETOR: Record<string, string> = {
  'frente-caixa': 'Operadoras de caixa',
  'encarregadas-caixa': 'Frentes de caixa',
  repositores: 'Repositores',
  acougue: 'Açougue',
  frios: 'Frios',
  flv: 'FLV',
  padaria: 'Padaria',
  deposito: 'Depósito',
  fiscais: 'Fiscais',
  faxina: 'Faxina',
  estacionamento: 'Estacionamento',
  administrativo: 'Administrativo',
};
export const TODOS_SETORES = Object.keys(NOME_SETOR);

// Setor do login (tabela colaboradores) → escalas que a pessoa vê.
export function escalasDoLogin(setorLogin: string | null | undefined): string[] {
  switch (setorLogin) {
    case 'frente-caixa': return ['frente-caixa', 'encarregadas-caixa'];
    case 'acougue': return ['acougue'];
    case 'frios': return ['frios'];
    case 'flv': return ['flv'];
    case 'padaria': return ['padaria'];
    case 'deposito': return ['deposito'];
    case 'mercearia': return ['repositores'];
    case 'cpd': return ['administrativo'];
    case 'gerencia': return TODOS_SETORES;
    default: return [];
  }
}

const VERDE = '#2E9E6B';
const VERDE_CLARO = '#E8F7EF';
const LARANJA = '#D9622B';
const LARANJA_CLARO = '#FDE6DA';
const CINZA = '#E4E7EC';
const VERMELHO = '#C62828';
const AZUL = '#2F7BFF';
const SIGLA: Record<string, string> = { folga: 'X', folga_feriado: 'F', falta: 'FA', atestado: 'AT', ferias_licenca_inss: 'FÉR' };
const NOME_TIPO: Record<string, string> = { falta: 'falta', atestado: 'atestado', ferias_licenca_inss: 'férias' };
const NOME_TURNO_LONGO: Record<string, string> = { M: 'Manhã', I: 'Intermediário', T: 'Tarde', U: 'Equipe' };

type Aba = 'dia' | 'semana' | 'pessoa';
interface Horario { turno: string; entrada: string; saida: string }

const hm = (s: string) => (s || '').slice(0, 5);
const ultimoDia = (ano: number, mes: number) => new Date(ano, mes, 0).getDate();
const ymd = (ano: number, mes: number, dia: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

export default function EscalaSetorScreen({ onVoltar, setores }: { onVoltar: () => void; setores: string[] }) {
  const lista = setores.length ? setores : ['frente-caixa'];
  const [setor, setSetor] = useState(lista[0]);
  const [aba, setAba] = useState<Aba>('dia');
  const [data, setData] = useState(hoje());
  const [mod, setMod] = useState<ModuloEscala | null>(null);
  const [colabs, setColabs] = useState<ColaboradorLoja[]>([]);
  const [regs, setRegs] = useState<RegistroDia[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pessoa, setPessoa] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  // Até que dia a escala está liberada para consulta (system_config 'escala_visivel_ate').
  const [limite, setLimite] = useState<string | null>(null);

  const ano = Number(data.slice(0, 4));
  const mes = Number(data.slice(5, 7));
  // janela carregada: o mês inteiro + a semana que encosta no começo e no fim
  const ini = segundaDaSemana(ymd(ano, mes, 1));
  const fim = somarDias(segundaDaSemana(ymd(ano, mes, ultimoDia(ano, mes))), 6);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const [m, c, h, lim] = await Promise.all([
        carregarModulo(setor),
        colabs.length ? Promise.resolve(colabs) : buscarColaboradoresLoja(),
        supabase.from('escala_horarios').select('turno,entrada,saida').eq('setor', setor).eq('dia_tipo', 'semana'),
        supabase.from('system_config').select('value').eq('key', 'escala_visivel_ate').maybeSingle(),
      ]);
      setLimite(((lim as any).data?.value as string) || null);
      const ids = m.vagas.map((v) => v.colaboradorLojaId).filter(Boolean) as string[];
      const r = await buscarRegistros(ids, ini, fim);
      setMod(m);
      if (!colabs.length) setColabs(c);
      setHorarios((h as any).data ?? []);
      setRegs(r);
    } catch (e: any) {
      setErro(e?.message ?? 'Não consegui carregar a escala.');
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }, [setor, ini, fim]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setCarregando(true); carregar(); }, [carregar]);

  const nomeDe = useMemo(() => new Map(colabs.map((c) => [String(c.id), c.nome])), [colabs]);
  const reg = useMemo(() => {
    const m = new Map<string, Map<string, string>>();
    regs.forEach((r) => {
      if (!m.has(r.colaboradorLojaId)) m.set(r.colaboradorLojaId, new Map());
      m.get(r.colaboradorLojaId)!.set(r.data, r.tipo);
    });
    return m;
  }, [regs]);
  const fechados = useMemo(() => new Set((mod?.feriados ?? []).filter((f) => f.tipo === 'fechada').map((f) => f.data)), [mod]);
  const picos = useMemo(() => new Map((mod?.feriados ?? []).filter((f) => f.tipo === 'pico').map((f) => [f.data, f.descricao ?? ''])), [mod]);
  const grupoDe = useMemo(() => new Map((mod?.grupos ?? []).map((g) => [g.id, g])), [mod]);
  const pessoas = useMemo(
    () => (mod?.vagas ?? []).filter((v) => v.colaboradorLojaId).sort((a, b) => (nomeDe.get(a.colaboradorLojaId!) ?? '').localeCompare(nomeDe.get(b.colaboradorLojaId!) ?? '')),
    [mod, nomeDe],
  );
  const nome = (v: VagaEscala) => nomeCurto(nomeDe.get(v.colaboradorLojaId as string) ?? v.nomePlanilha ?? '?');
  const bloqueado = (d: string) => !!limite && d > limite;
  const tipo = (v: VagaEscala, d: string) => (v.colaboradorLojaId && !bloqueado(d) ? reg.get(v.colaboradorLojaId)?.get(d) : undefined);
  const horarioDe = (t: string) => {
    const h = horarios.find((x) => x.turno === t);
    return h ? `${hm(h.entrada)}–${hm(h.saida)}` : '';
  };
  const segunda = segundaDaSemana(data);
  const semana = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const ehSemana5x2 = mod ? semanaEm5x2(mod.config, segunda) : true;

  function trocarSetor(s: string) {
    if (s === setor) return;
    setSetor(s);
    setPessoa(null);
    setBusca('');
  }
  function andar(dias: number) {
    setData(somarDias(data, dias));
  }
  function mudarMes(n: number) {
    let a = ano, m = mes + n;
    if (m < 1) { m = 12; a--; }
    if (m > 12) { m = 1; a++; }
    setData(ymd(a, m, Math.min(Number(data.slice(8)), ultimoDia(a, m))));
  }

  async function imprimirSemana() {
    if (!mod) return;
    const cab = semana.map((d) => `<th>${NOMES_DIA[diaSemana(d)]}<br>${d.slice(8)}</th>`).join('');
    const corpo = mod.grupos.map((g) => {
      const vs = mod.vagas.filter((v) => v.grupoId === g.id && v.colaboradorLojaId);
      if (!vs.length) return '';
      return `<tr><td colspan="8" style="background:${g.corForte};font-weight:700;text-align:left">Grupo ${g.letra}</td></tr>` +
        vs.map((v) => `<tr><td style="text-align:left">${nome(v)}</td>${semana.map((d) => {
          const t = tipo(v, d); const fe = fechados.has(d);
          return `<td style="background:${fe ? '#ddd' : t === 'folga' ? '#F4B183' : t ? '#F4CCCC' : '#fff'}">${fe ? 'F' : t ? SIGLA[t] ?? '' : ''}</td>`;
        }).join('')}</tr>`).join('');
    }).join('');
    const html = `<html><body style="font-family:Arial"><h2>Escala · ${NOME_SETOR[setor] ?? setor}</h2><p>Semana de ${ddmm(semana[0])} a ${ddmm(semana[6])} · ${ehSemana5x2 ? '5x2' : '6x1'}</p>
      <table border="1" cellspacing="0" cellpadding="5" style="border-collapse:collapse;font-size:12px;text-align:center"><tr><th>Nome</th>${cab}</tr>${corpo}</table>
      <p style="font-size:11px">X = folga · F = feriado/loja fechada · FA = falta · AT = atestado · FÉR = férias</p></body></html>`;
    await compartilharPdf(html, `escala-${setor}-${semana[0]}`, 'Compartilhar escala');
  }

  // ---------------------------------------------------------------
  const cabecalho = (
    <CabecalhoTela titulo="Escala" subtitulo={NOME_SETOR[setor] ?? setor} icone="calendar" onVoltar={onVoltar}>
      {lista.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {lista.map((s) => (
            <TouchableOpacity key={s} onPress={() => trocarSetor(s)} style={[styles.setorChip, s === setor && styles.setorChipOn]}>
              <Text style={[styles.setorChipTexto, s === setor && { color: colors.navy900 }]}>{NOME_SETOR[s] ?? s}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.abas}>
        {(['dia', 'semana', 'pessoa'] as Aba[]).map((a) => (
          <TouchableOpacity key={a} style={[styles.aba, aba === a && styles.abaOn]} onPress={() => setAba(a)}>
            <Text style={[styles.abaTexto, aba === a && { color: colors.navy900 }]}>{a === 'dia' ? 'Dia' : a === 'semana' ? 'Semana' : 'Pessoa'}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </CabecalhoTela>
  );

  if (carregando || !mod) {
    return (
      <View style={styles.flex}>
        {cabecalho}
        <View style={styles.centro}>
          {erro ? <Text style={{ color: VERMELHO, textAlign: 'center' }}>{erro}</Text> : <ActivityIndicator color={colors.navy700} />}
          {erro ? (
            <TouchableOpacity style={[styles.btn, { marginTop: 12 }]} onPress={() => { setCarregando(true); carregar(); }}>
              <Text style={styles.btnTexto}>Tentar de novo</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }

  // Faixa com os 7 dias da semana (com setas para andar)
  const faixaDias = (
    <View style={styles.linhaDias}>
      <TouchableOpacity style={styles.seta} onPress={() => andar(-7)} accessibilityLabel="Semana anterior"><Feather name="chevron-left" size={20} color={colors.navy700} /></TouchableOpacity>
      {semana.map((d) => {
        const on = d === data, dom = diaSemana(d) === 0, fe = fechados.has(d);
        return (
          <TouchableOpacity key={d} style={[styles.dia, on && styles.diaOn, fe && !on && { backgroundColor: CINZA }]} onPress={() => setData(d)}>
            <Text style={[styles.diaSem, dom && { color: VERMELHO }, on && { color: '#DCE7FF' }]}>{NOMES_DIA[diaSemana(d)]}</Text>
            <Text style={[styles.diaNum, on && { color: colors.white }]}>{Number(d.slice(8))}</Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity style={styles.seta} onPress={() => andar(7)} accessibilityLabel="Próxima semana"><Feather name="chevron-right" size={20} color={colors.navy700} /></TouchableOpacity>
    </View>
  );

  const avisoSemana = (
    <View style={styles.aviso}>
      <Text style={styles.avisoTexto}>
        <Text style={{ fontWeight: '800' }}>Semana de {ddmm(semana[0])} a {ddmm(semana[6])} · {ehSemana5x2 ? '5x2: 2 folgas cada' : '6x1: 1 folga cada'}</Text>
        {semana.filter((d) => fechados.has(d)).map((d) => ` · ${ddmm(d)} loja fechada`).join('')}
        {semana.filter((d) => picos.has(d)).map((d) => ` · ${ddmm(d)} movimento forte`).join('')}
      </Text>
    </View>
  );

  // ------------------------------ DIA ------------------------------
  function telaDia() {
    if (bloqueado(data)) return <Bloqueada limite={limite!} />;
    if (fechados.has(data)) {
      return (
        <View style={styles.box}>
          <Text style={styles.boxTitulo}>{NOMES_DIA[diaSemana(data)]}, {ddmm(data)}</Text>
          <Text style={styles.texto}>Loja fechada — ninguém trabalha neste dia.</Text>
        </View>
      );
    }
    const comNome = pessoas;
    const folga = comNome.filter((v) => tipo(v, data) === 'folga' || tipo(v, data) === 'folga_feriado');
    const ausentes = comNome.filter((v) => { const t = tipo(v, data); return t && t !== 'folga' && t !== 'folga_feriado'; });
    const trab = comNome.filter((v) => !tipo(v, data));
    const contam = trab.filter((v) => v.conta);
    const turnos = Array.from(new Set(trab.map((v) => v.turno))).sort((a, b) => 'MITU'.indexOf(a) - 'MITU'.indexOf(b));
    return (
      <>
        <View style={styles.resumo}>
          <View style={styles.kpi}><Text style={[styles.kpiNum, { color: VERDE }]}>{contam.length}</Text><Text style={styles.kpiTexto}>trabalhando</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiNum, { color: LARANJA }]}>{folga.length}</Text><Text style={styles.kpiTexto}>de folga</Text></View>
          {ausentes.length ? <View style={styles.kpi}><Text style={[styles.kpiNum, { color: VERMELHO }]}>{ausentes.length}</Text><Text style={styles.kpiTexto}>falta / atestado</Text></View> : null}
        </View>
        {picos.has(data) ? <View style={styles.aviso}><Text style={styles.avisoTexto}>{picos.get(data) || 'Dia de movimento forte'}</Text></View> : null}
        <View style={styles.box}>
          <View style={styles.boxCab}><Text style={styles.boxTitulo}>De folga</Text><Text style={styles.boxSub}>{NOMES_DIA[diaSemana(data)]}, {ddmm(data)}</Text></View>
          {folga.length ? (
            <View style={styles.chips}>{folga.map((v) => <View key={v.id} style={styles.chip}><Text style={styles.chipTexto}>{nome(v)}</Text></View>)}</View>
          ) : <Text style={styles.texto}>Ninguém de folga.</Text>}
        </View>
        {ausentes.length ? (
          <View style={styles.box}>
            <Text style={styles.boxTitulo}>Falta, atestado ou férias</Text>
            <View style={styles.chips}>{ausentes.map((v) => <View key={v.id} style={[styles.chip, { backgroundColor: '#FBEAEA' }]}><Text style={[styles.chipTexto, { color: VERMELHO }]}>{nome(v)} · {NOME_TIPO[tipo(v, data) as string] ?? ''}</Text></View>)}</View>
          </View>
        ) : null}
        {turnos.map((t) => {
          const L = trab.filter((v) => v.turno === t);
          return (
            <View key={t} style={styles.box}>
              <View style={styles.boxCab}>
                <Text style={styles.boxTitulo}>{NOME_TURNO_LONGO[t]}{horarioDe(t) ? ` · ${horarioDe(t)}` : ''}</Text>
                <Text style={styles.boxSub}>{L.filter((v) => v.conta).length} pessoas</Text>
              </View>
              {L.map((v) => {
                const g = grupoDe.get(v.grupoId);
                return (
                  <View key={v.id} style={styles.pessoa}>
                    <View style={[styles.bolinha, { backgroundColor: g?.corForte ?? '#ccc' }]} />
                    <Text style={styles.pessoaNome}>{nome(v)}{!v.conta ? <Text style={styles.naoConta}> · não conta</Text> : null}</Text>
                    <Text style={styles.pessoaGrupo}>Grupo {g?.letra}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </>
    );
  }

  // ----------------------------- SEMANA -----------------------------
  function telaSemana() {
    if (bloqueado(semana[0])) return <Bloqueada limite={limite!} />;
    return (
      <>
        {avisoSemana}
        {bloqueado(semana[6]) ? <View style={styles.aviso}><Text style={styles.avisoTexto}>Os dias depois de {ddmm(limite!)} ainda não foram liberados.</Text></View> : null}
        {mod!.grupos.map((g) => {
          const vs = pessoas.filter((v) => v.grupoId === g.id);
          if (!vs.length) return null;
          return (
            <View key={g.id} style={styles.box}>
              <View style={styles.boxCab}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.bolinha, { backgroundColor: g.corForte }]} />
                  <Text style={styles.boxTitulo}>Grupo {g.letra}</Text>
                </View>
                <Text style={styles.boxSub}>{vs.length} pessoas</Text>
              </View>
              <View style={styles.linhaTab}>
                <View style={styles.colNome} />
                {semana.map((d) => (
                  <View key={d} style={styles.colDia}>
                    <Text style={[styles.cabSem, diaSemana(d) === 0 && { color: VERMELHO }]}>{NOMES_DIA[diaSemana(d)]}</Text>
                    <Text style={styles.cabNum}>{Number(d.slice(8))}</Text>
                  </View>
                ))}
              </View>
              {vs.map((v) => (
                <TouchableOpacity key={v.id} style={styles.linhaTab} onPress={() => { setPessoa(v.colaboradorLojaId); setAba('pessoa'); }}>
                  <Text style={styles.colNomeTexto} numberOfLines={1}>{nome(v)}</Text>
                  {semana.map((d) => {
                    const t = tipo(v, d), fe = fechados.has(d), bl = bloqueado(d);
                    const fundo = bl ? '#F3F4F7' : fe ? CINZA : t === 'folga' ? LARANJA : t === 'folga_feriado' ? '#ECE7FB' : t ? '#FBEAEA' : VERDE_CLARO;
                    const cor = bl ? colors.gray400 : fe ? '#5F6B7D' : t === 'folga' ? colors.white : t === 'folga_feriado' ? '#5B3FC4' : t ? VERMELHO : VERDE;
                    return (
                      <View key={d} style={styles.colDia}>
                        <View style={[styles.celula, { backgroundColor: fundo }]}>
                          <Text style={[styles.celulaTexto, { color: cor }]}>{bl ? '–' : fe ? 'F' : t ? SIGLA[t] ?? '' : ''}</Text>
                        </View>
                      </View>
                    );
                  })}
                </TouchableOpacity>
              ))}
            </View>
          );
        })}
        <View style={styles.legenda}>
          <Legenda cor={LARANJA} texto="X = folga" />
          <Legenda cor={VERDE_CLARO} texto="trabalha" />
          <Legenda cor={CINZA} texto="F = loja fechada" />
          <Legenda cor="#FBEAEA" texto="FA/AT = falta, atestado" />
        </View>
        <TouchableOpacity style={[styles.btnSec, { marginTop: spacing.md }]} onPress={imprimirSemana}>
          <Feather name="printer" size={16} color={colors.navy700} />
          <Text style={styles.btnSecTexto}>Imprimir esta semana</Text>
        </TouchableOpacity>
      </>
    );
  }

  // ----------------------------- PESSOA -----------------------------
  function telaPessoa() {
    const v = pessoas.find((x) => x.colaboradorLojaId === pessoa);
    if (!v) {
      const t = busca.trim().toLowerCase();
      const achados = pessoas.filter((x) => !t || (nomeDe.get(x.colaboradorLojaId!) ?? '').toLowerCase().includes(t));
      return (
        <View style={styles.box}>
          <Text style={styles.boxTitulo}>Escolha a pessoa</Text>
          <TextInput style={styles.input} value={busca} onChangeText={setBusca} placeholder="Buscar pelo nome" placeholderTextColor={colors.gray400} />
          {achados.map((x) => {
            const g = grupoDe.get(x.grupoId);
            return (
              <TouchableOpacity key={x.id} style={styles.pessoa} onPress={() => setPessoa(x.colaboradorLojaId)}>
                <View style={[styles.bolinha, { backgroundColor: g?.corForte ?? '#ccc' }]} />
                <Text style={styles.pessoaNome}>{nome(x)}</Text>
                <Text style={styles.pessoaGrupo}>Grupo {g?.letra}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }
    const g = grupoDe.get(v.grupoId);
    const n = ultimoDia(ano, mes);
    const primeiro = diaSemana(ymd(ano, mes, 1)); // 0 = domingo
    const vazios = (primeiro + 6) % 7; // semana começa na segunda
    const diasMes = Array.from({ length: n }, (_, i) => ymd(ano, mes, i + 1));
    const folgasMes = diasMes.filter((d) => tipo(v, d) === 'folga').length;
    const proximas = diasMes.filter((d) => d >= hoje() && tipo(v, d) === 'folga').slice(0, 6);
    return (
      <>
        <TouchableOpacity style={[styles.box, { flexDirection: 'row', alignItems: 'center', gap: 10 }]} onPress={() => setPessoa(null)}>
          <View style={[styles.bolinha, { width: 14, height: 14, backgroundColor: g?.corForte ?? '#ccc' }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.boxTitulo}>{nome(v)}</Text>
            <Text style={styles.boxSub}>Grupo {g?.letra} · {NOME_TURNO_LONGO[v.turno]}{horarioDe(v.turno) ? ` · ${horarioDe(v.turno)}` : ''}</Text>
          </View>
          <Text style={[styles.boxSub, { color: AZUL, fontWeight: '700' }]}>Trocar</Text>
        </TouchableOpacity>
        <View style={styles.box}>
          <View style={styles.boxCab}>
            <TouchableOpacity onPress={() => mudarMes(-1)} accessibilityLabel="Mês anterior"><Feather name="chevron-left" size={20} color={colors.navy700} /></TouchableOpacity>
            <Text style={styles.boxTitulo}>{MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)} de {ano} · {folgasMes} folgas</Text>
            <TouchableOpacity onPress={() => mudarMes(1)} accessibilityLabel="Próximo mês"><Feather name="chevron-right" size={20} color={colors.navy700} /></TouchableOpacity>
          </View>
          <View style={styles.cal}>
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <Text key={d} style={[styles.calCab, d === 'Dom' && { color: VERMELHO }]}>{d}</Text>)}
            {Array.from({ length: vazios }, (_, i) => <View key={'v' + i} style={styles.calVazio} />)}
            {diasMes.map((d) => {
              const t = tipo(v, d), fe = fechados.has(d), bl = bloqueado(d);
              const fundo = bl ? '#F3F4F7' : fe ? CINZA : t === 'folga' ? LARANJA : t === 'folga_feriado' ? '#ECE7FB' : t ? '#FBEAEA' : VERDE_CLARO;
              const cor = bl ? colors.gray400 : fe ? '#5F6B7D' : t === 'folga' ? colors.white : t === 'folga_feriado' ? '#5B3FC4' : t ? VERMELHO : VERDE;
              const rot = bl ? '' : fe ? 'FECHADA' : t === 'folga' ? 'FOLGA' : t ? (SIGLA[t] ?? '') : '';
              return (
                <View key={d} style={[styles.calDia, { backgroundColor: fundo }, d === hoje() && { borderWidth: 2, borderColor: AZUL }]}>
                  <Text style={[styles.calNum, { color: cor }]}>{Number(d.slice(8))}</Text>
                  {rot ? <Text style={[styles.calRot, { color: cor }]}>{rot}</Text> : null}
                </View>
              );
            })}
          </View>
        </View>
        {limite && diasMes[diasMes.length - 1] > limite ? (
          <View style={styles.aviso}><Text style={styles.avisoTexto}>A escala depois de {ddmm(limite)} ainda não foi liberada.</Text></View>
        ) : null}
        <View style={styles.box}>
          <Text style={styles.boxTitulo}>Próximas folgas</Text>
          {proximas.length ? proximas.map((d) => (
            <View key={d} style={styles.pessoa}><Text style={styles.pessoaNome}>{NOMES_DIA[diaSemana(d)]}, {ddmm(d)}</Text></View>
          )) : <Text style={styles.texto}>Nenhuma folga daqui para frente neste mês.</Text>}
        </View>
      </>
    );
  }

  return (
    <View style={styles.flex}>
      {cabecalho}
      <ScrollView contentContainerStyle={styles.conteudo} refreshControl={<RefreshControl refreshing={atualizando} onRefresh={() => { setAtualizando(true); carregar(); }} />}>
        {aba !== 'pessoa' ? faixaDias : null}
        {aba === 'dia' ? telaDia() : aba === 'semana' ? telaSemana() : telaPessoa()}
        <Text style={styles.rodape}>Só para consulta · as mudanças são feitas pela gerência no portal</Text>
      </ScrollView>
    </View>
  );
}

function Bloqueada({ limite }: { limite: string }) {
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitulo}>Escala ainda não liberada</Text>
      <Text style={styles.texto}>A escala está disponível até {ddmm(limite)}. Os dias seguintes aparecem aqui quando a gerência liberar.</Text>
    </View>
  );
}

function Legenda({ cor, texto }: { cor: string; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: cor }} />
      <Text style={{ fontSize: 12, color: colors.gray600 }}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray50 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  conteudo: { padding: spacing.md, paddingBottom: 40, gap: spacing.md },
  setorChip: { borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.15)' },
  setorChipOn: { backgroundColor: colors.white },
  setorChipTexto: { color: '#DCE3F5', fontWeight: '700', fontSize: 13 },
  abas: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: radius.md, padding: 4 },
  aba: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  abaOn: { backgroundColor: colors.white },
  abaTexto: { color: '#DCE3F5', fontWeight: '800', fontSize: 14 },
  linhaDias: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seta: { padding: 2 },
  dia: { flex: 1, alignItems: 'center', backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.gray100, paddingVertical: 6 },
  diaOn: { backgroundColor: AZUL, borderColor: AZUL },
  diaSem: { fontSize: 10, fontWeight: '700', color: colors.gray600 },
  diaNum: { fontSize: 17, fontWeight: '800', color: colors.gray900 },
  resumo: { flexDirection: 'row', gap: spacing.sm },
  kpi: { flex: 1, backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.gray100, padding: spacing.md },
  kpiNum: { fontSize: 26, fontWeight: '800' },
  kpiTexto: { fontSize: 12, color: colors.gray600, fontWeight: '600' },
  aviso: { backgroundColor: '#FFF1D6', borderLeftWidth: 4, borderLeftColor: '#F2B544', borderRadius: 10, padding: 10 },
  avisoTexto: { fontSize: 13, color: '#4A3A10' },
  box: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.gray100, padding: spacing.md, gap: 6 },
  boxCab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boxTitulo: { fontSize: 15, fontWeight: '800', color: colors.gray900 },
  boxSub: { fontSize: 12, color: colors.gray600, fontWeight: '600' },
  texto: { fontSize: 14, color: colors.gray600 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: LARANJA_CLARO, borderRadius: radius.full, paddingVertical: 4, paddingHorizontal: 10 },
  chipTexto: { color: '#9A3412', fontWeight: '700', fontSize: 13 },
  pessoa: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderTopWidth: 1, borderTopColor: '#F0F2F6' },
  bolinha: { width: 10, height: 10, borderRadius: 5 },
  pessoaNome: { fontSize: 14, color: colors.gray900, flex: 1 },
  pessoaGrupo: { fontSize: 11, color: colors.gray600, fontWeight: '700' },
  naoConta: { fontSize: 12, color: colors.gray400 },
  linhaTab: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  colNome: { width: 104 },
  colNomeTexto: { width: 104, fontSize: 12, fontWeight: '700', color: colors.gray900, paddingRight: 4 },
  colDia: { flex: 1, alignItems: 'center', paddingHorizontal: 1.5 },
  cabSem: { fontSize: 10, fontWeight: '700', color: colors.gray600 },
  cabNum: { fontSize: 13, fontWeight: '800', color: colors.gray900 },
  celula: { width: '100%', height: 28, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  celulaTexto: { fontSize: 12, fontWeight: '800' },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cal: { flexDirection: 'row', flexWrap: 'wrap' },
  calCab: { width: '14.2857%', textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.gray600, paddingVertical: 4 },
  calVazio: { width: '14.2857%', height: 46 },
  calDia: { width: '13.2857%', marginHorizontal: '0.5%', marginVertical: 2, height: 46, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  calNum: { fontSize: 14, fontWeight: '800' },
  calRot: { fontSize: 8, fontWeight: '800' },
  input: { borderWidth: 1, borderColor: colors.gray100, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, color: colors.gray900 },
  btn: { backgroundColor: colors.navy700, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 16 },
  btnTexto: { color: colors.white, fontWeight: '700' },
  btnSec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderColor: colors.navy700, borderRadius: radius.md, paddingVertical: 10 },
  btnSecTexto: { color: colors.navy700, fontWeight: '700' },
  rodape: { textAlign: 'center', fontSize: 11, color: colors.gray400, marginTop: spacing.sm },
});
