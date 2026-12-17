import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  BackHandler,
  RefreshControl,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  Painel,
  Gasto,
  EventoAgenda,
  MeuDiaErro,
  mensagemErro,
  pinAtual,
  esquecerPin,
  entrarComPin,
  criarPin,
  buscarPainel,
  lancarGasto,
  listarGastos,
  excluirGasto,
  marcarContaPaga,
  listarAgenda,
  salvarEvento,
  concluirEvento,
  excluirEvento,
  CATEGORIAS_GASTO,
  FORMAS_PAGAMENTO,
  CATEGORIAS_AGENDA,
  REPETICOES,
  reais,
  hojeIso,
} from '../data/meuDiaApi';

// Aba pessoal do Lucas: economia do dia, contas, gastos, agenda e cozinha.
// Visual do ULVA 2.0: topo azul-escuro arredondado, fundo cinza-claro,
// cartões brancos e ícones grandes (MaterialCommunityIcons).

const C = {
  fundo: '#F3F5F9',
  cartao: '#FFFFFF',
  borda: '#E4E8EF',
  texto: '#0E1B2C',
  suave: '#5B6577',
  azul: '#2F7BFF',
  azulClaro: '#E6EFFF',
  topo: '#0E1B2C',
  verde: '#2F7BFF', // cor de ação (botões, abas) = azul do ULVA 2.0
  verdeEscuro: '#1F9D63', // números positivos (economia)
  verdeClaro: '#E3F5EC',
  vermelho: '#C5392F',
  vermelhoClaro: '#FDE8E6',
  ambar: '#D9822B',
  ambarClaro: '#FFF1E0',
  roxo: '#7B5CE0',
  roxoClaro: '#EFEAFF',
};

type IconeMCI = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// Cabeçalho de cartão: ícone grande num quadrado colorido + título.
function TituloCartao({ icone, cor, fundo, titulo, direita }: { icone: IconeMCI; cor: string; fundo: string; titulo: string; direita?: React.ReactNode }) {
  return (
    <View style={s.tituloCartao}>
      <View style={[s.iconeGrande, { backgroundColor: fundo }]}>
        <MaterialCommunityIcons name={icone} size={30} color={cor} />
      </View>
      <Text style={[s.cartaoTitulo, { flex: 1 }]}>{titulo}</Text>
      {direita}
    </View>
  );
}

type Aba = 'hoje' | 'gastos' | 'contas' | 'agenda';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function ddmm(iso: string) {
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}`;
}
function diaSemana(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  return DIAS[new Date(a, m - 1, d).getDay()];
}
function somarDias(iso: string, n: number) {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(a, m - 1, d + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}
// "25/12" ou "25/12/2026" -> "2026-12-25"
function brParaIso(txt: string): string | null {
  const m = txt.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : new Date().getFullYear();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${ano}-${p(Number(m[2]))}-${p(Number(m[1]))}`;
}
function hora(h: string | null) {
  return h ? h.slice(0, 5) : '';
}

export default function MeuDiaScreen({ onVoltar }: { onVoltar: () => void }) {
  const [liberado, setLiberado] = useState(!!pinAtual());
  const [aba, setAba] = useState<Aba>('hoje');

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onVoltar();
      return true;
    });
    return () => sub.remove();
  }, [onVoltar]);

  if (!liberado) return <TelaPin onVoltar={onVoltar} onEntrou={() => setLiberado(true)} />;

  return (
    <View style={s.flex}>
      <View style={s.topo}>
        <View style={s.topoLinha}>
          <TouchableOpacity onPress={onVoltar} style={s.voltar} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Feather name="chevron-left" size={20} color="#FFFFFF" />
            <Text style={[s.voltarTxt, { color: '#FFFFFF' }]}>Início</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              esquecerPin();
              setLiberado(false);
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialCommunityIcons name="lock-outline" size={22} color="#B9C3D3" />
          </TouchableOpacity>
        </View>
        <Text style={[s.titulo, { color: '#FFFFFF' }]}>Meu Dia</Text>
        <Text style={[s.subtitulo, { color: '#B9C3D3' }]}>Só você vê esta aba</Text>
        <View style={s.abas}>
          {(
            [
              ['hoje', 'Hoje', 'white-balance-sunny'],
              ['gastos', 'Gastos', 'wallet-outline'],
              ['contas', 'Contas', 'file-document-outline'],
              ['agenda', 'Agenda', 'calendar-month-outline'],
            ] as const
          ).map(([id, nome, icone]) => (
            <TouchableOpacity key={id} style={[s.aba, aba === id && s.abaAtiva]} onPress={() => setAba(id)}>
              <MaterialCommunityIcons name={icone} size={22} color={aba === id ? C.topo : '#B9C3D3'} />
              <Text style={[s.abaTxt, aba === id && s.abaTxtAtiva]}>{nome}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {aba === 'hoje' && <AbaHoje onIr={setAba} onSemPin={() => setLiberado(false)} />}
      {aba === 'gastos' && <AbaGastos onSemPin={() => setLiberado(false)} />}
      {aba === 'contas' && <AbaContas onSemPin={() => setLiberado(false)} />}
      {aba === 'agenda' && <AbaAgenda onSemPin={() => setLiberado(false)} />}
    </View>
  );
}

// Trata erros comuns: PIN inválido volta para a tela de PIN.
function useErro(onSemPin: () => void) {
  return useCallback(
    (e: unknown) => {
      if (e instanceof MeuDiaErro && ['incorreto', 'bloqueado', 'sem_pin'].includes(e.codigo)) {
        esquecerPin();
        onSemPin();
        return;
      }
      Alert.alert('Não deu certo', e instanceof MeuDiaErro ? mensagemErro(e.codigo) : 'Verifique a internet e tente de novo.');
    },
    [onSemPin],
  );
}

// ===================== PIN =====================
function TelaPin({ onVoltar, onEntrou }: { onVoltar: () => void; onEntrou: () => void }) {
  const [modo, setModo] = useState<'entrar' | 'ativar'>('entrar');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  async function entrar() {
    setErro('');
    setEnviando(true);
    try {
      await entrarComPin(pin);
      onEntrou();
    } catch (e) {
      if (e instanceof MeuDiaErro && e.codigo === 'sem_pin') {
        setModo('ativar');
        setErro('Primeiro acesso: crie seu PIN com o código de ativação.');
      } else {
        setErro(e instanceof MeuDiaErro ? mensagemErro(e.codigo) : 'Sem conexão. Tente de novo.');
      }
      setPin('');
    } finally {
      setEnviando(false);
    }
  }

  async function ativar() {
    setErro('');
    if (!/^\d{4,8}$/.test(pin)) return setErro('O PIN deve ter de 4 a 8 números.');
    if (pin !== pin2) return setErro('Os dois PINs não são iguais.');
    setEnviando(true);
    try {
      await criarPin(codigo, pin);
      onEntrou();
    } catch (e) {
      setErro(e instanceof MeuDiaErro ? mensagemErro(e.codigo) : 'Sem conexão. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <ScrollView style={s.flex} contentContainerStyle={s.pinCaixa} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onVoltar} style={[s.voltar, { alignSelf: 'flex-start' }]}>
        <Feather name="chevron-left" size={20} color={C.azul} />
        <Text style={s.voltarTxt}>Início</Text>
      </TouchableOpacity>
      <View style={s.pinIcone}>
        <MaterialCommunityIcons name="shield-lock" size={40} color={C.azul} />
      </View>
      <Text style={s.titulo}>Meu Dia</Text>
      <Text style={[s.subtitulo, { textAlign: 'center' }]}>
        {modo === 'entrar' ? 'Digite seu PIN para abrir' : 'Crie seu PIN pessoal (4 a 8 números)'}
      </Text>

      {modo === 'ativar' && (
        <TextInput
          style={s.campo}
          placeholder="Código de ativação"
          placeholderTextColor={C.suave}
          autoCapitalize="characters"
          value={codigo}
          onChangeText={setCodigo}
        />
      )}
      <TextInput
        style={[s.campo, s.campoPin]}
        placeholder={modo === 'entrar' ? 'PIN' : 'Novo PIN'}
        placeholderTextColor={C.suave}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={8}
        value={pin}
        onChangeText={(t) => setPin(t.replace(/\D/g, ''))}
        onSubmitEditing={modo === 'entrar' ? entrar : undefined}
      />
      {modo === 'ativar' && (
        <TextInput
          style={[s.campo, s.campoPin]}
          placeholder="Repita o PIN"
          placeholderTextColor={C.suave}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={8}
          value={pin2}
          onChangeText={(t) => setPin2(t.replace(/\D/g, ''))}
        />
      )}
      {!!erro && <Text style={s.erro}>{erro}</Text>}
      <TouchableOpacity style={s.botao} onPress={modo === 'entrar' ? entrar : ativar} disabled={enviando}>
        {enviando ? <ActivityIndicator color="#FFF" /> : <Text style={s.botaoTxt}>{modo === 'entrar' ? 'Entrar' : 'Criar PIN e entrar'}</Text>}
      </TouchableOpacity>
      <TouchableOpacity onPress={() => { setModo(modo === 'entrar' ? 'ativar' : 'entrar'); setErro(''); }} style={{ padding: 12 }}>
        <Text style={s.link}>{modo === 'entrar' ? 'Primeiro acesso? Tenho um código de ativação' : 'Já tenho PIN'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ===================== HOJE =====================
function AbaHoje({ onIr, onSemPin }: { onIr: (a: Aba) => void; onSemPin: () => void }) {
  const [p, setP] = useState<Painel | null>(null);
  const [carregando, setCarregando] = useState(true);
  const tratar = useErro(onSemPin);

  const carregar = useCallback(() => {
    setCarregando(true);
    buscarPainel()
      .then(setP)
      .catch(tratar)
      .finally(() => setCarregando(false));
  }, [tratar]);
  useEffect(carregar, [carregar]);

  if (!p) return <ActivityIndicator color={C.verde} style={{ marginTop: 40 }} />;

  const comecou = p.economia_hoje != null;
  const ecoHoje = p.economia_hoje ?? 0;
  const pctSemana = Math.min(1, p.teto_mercado_semana ? p.mercado_semana / p.teto_mercado_semana : 0);

  return (
    <ScrollView
      style={s.flex}
      contentContainerStyle={s.conteudo}
      refreshControl={<RefreshControl refreshing={carregando} onRefresh={carregar} tintColor={C.verde} />}
    >
      {/* Economia */}
      <View style={[s.cartao, s.cartaoDestaque]}>
        <TituloCartao icone="piggy-bank" cor={C.verdeEscuro} fundo={C.verdeClaro} titulo="Economia" />
        {comecou ? (
          <>
            <Text style={s.rotulo}>{ecoHoje >= 0 ? 'Você economizou hoje' : 'Hoje passou da base em'}</Text>
            <Text style={[s.valorGrande, { color: ecoHoje >= 0 ? C.verdeEscuro : C.vermelho }]}>{reais(Math.abs(ecoHoje))}</Text>
            <Text style={s.detalhe}>
              Gastou {reais(p.gasto_hoje)} · base {reais(p.base_dia)} por dia
            </Text>
            <View style={s.divisor} />
            <View style={s.linhaEntre}>
              <Text style={s.rotulo}>Economia no mês</Text>
              <Text style={[s.valorMedio, { color: p.economia_mes >= 0 ? C.verdeEscuro : C.vermelho }]}>
                {p.economia_mes < 0 ? '− ' : ''}
                {reais(Math.abs(p.economia_mes))}
              </Text>
            </View>
            <Text style={s.detalhe}>{p.dias_controlados_mes} dia(s) controlados · gasto {reais(p.gasto_mes)}</Text>
          </>
        ) : (
          <>
            <Text style={s.rotulo}>O controle começa em {ddmm(p.inicio_controle)}</Text>
            <Text style={s.detalhe}>A partir daí, cada dia mostra quanto você economizou em relação à base de {reais(p.base_dia)} por dia.</Text>
          </>
        )}
        <TouchableOpacity style={[s.botao, { marginTop: 14 }]} onPress={() => onIr('gastos')}>
          <Text style={s.botaoTxt}>+ Lançar gasto</Text>
        </TouchableOpacity>
      </View>

      {/* Mercado da semana */}
      <View style={s.cartao}>
        <View style={s.linhaEntre}>
          <TituloCartao icone="cart" cor={C.ambar} fundo={C.ambarClaro} titulo="Mercado da semana" />
        </View>
        <Text style={s.detalhe}>
          {reais(p.mercado_semana)} de {reais(p.teto_mercado_semana)}
        </Text>
        <View style={s.barra}>
          <View style={[s.barraCheia, { width: `${pctSemana * 100}%`, backgroundColor: pctSemana >= 0.8 ? C.vermelho : C.verde }]} />
        </View>
      </View>

      {/* Contas */}
      <TouchableOpacity style={s.cartao} onPress={() => onIr('contas')} activeOpacity={0.8}>
        <TituloCartao icone="file-document-multiple" cor={C.roxo} fundo={C.roxoClaro} titulo="Contas do mês" direita={<Feather name="chevron-right" size={20} color="#8A93A3" />} />
        {p.contas_pendentes.length === 0 ? (
          <Text style={s.detalhe}>
            {p.contas_pagas > 0 ? `Tudo pago! (${p.contas_pagas} conta(s))` : 'Nenhuma conta pendente este mês.'}
          </Text>
        ) : (
          <>
            <Text style={s.detalhe}>
              {p.contas_pendentes.length} a pagar · {reais(p.total_pendente)} · {p.contas_pagas} paga(s)
            </Text>
            {p.contas_pendentes.slice(0, 4).map((c) => (
              <Text key={c.id} style={[s.item, c.atrasada && { color: C.vermelho }]}>
                • {c.nome} {c.valor != null ? `— ${reais(c.valor)}` : ''} {c.atrasada ? '(atrasada)' : `até ${ddmm(c.vencimento)}`}
              </Text>
            ))}
          </>
        )}
      </TouchableOpacity>

      {/* Agenda */}
      <TouchableOpacity style={s.cartao} onPress={() => onIr('agenda')} activeOpacity={0.8}>
        <TituloCartao icone="calendar-month" cor={C.azul} fundo={C.azulClaro} titulo="Agenda de hoje" direita={<Feather name="chevron-right" size={20} color="#8A93A3" />} />
        {p.agenda_hoje.length === 0 ? (
          <Text style={s.detalhe}>Nada marcado para hoje.</Text>
        ) : (
          p.agenda_hoje.map((a) => (
            <Text key={a.id} style={[s.item, a.concluido && s.riscado]}>
              • {a.hora ? `${hora(a.hora)} ` : ''}
              {a.titulo}
            </Text>
          ))
        )}
      </TouchableOpacity>

      {/* Cozinha */}
      <View style={s.cartao}>
        <TituloCartao icone="silverware-fork-knife" cor={C.vermelho} fundo={C.vermelhoClaro} titulo="Cozinha" />
        {p.cardapio_hoje && (
          <Text style={s.item}>
            Janta de hoje: <Text style={{ fontWeight: '700' }}>{p.cardapio_hoje.prato}</Text>
          </Text>
        )}
        {p.freezer_para_amanha && (
          <View style={s.aviso}>
            <MaterialCommunityIcons name="snowflake" size={22} color={C.azul} />
            <Text style={[s.avisoTxt, { flex: 1 }]}>
              Tirar do freezer hoje à noite: {p.freezer_para_amanha.quantidade_kg ? `${String(p.freezer_para_amanha.quantidade_kg).replace('.', ',')} kg de ` : ''}
              {p.freezer_para_amanha.carne?.toLowerCase()} (amanhã: {p.freezer_para_amanha.prato.toLowerCase()})
            </Text>
          </View>
        )}
      </View>

      <Text style={s.rodapeNota}>Base: {p.base_referencia}</Text>
    </ScrollView>
  );
}

// ===================== GASTOS =====================
function AbaGastos({ onSemPin }: { onSemPin: () => void }) {
  const [valor, setValor] = useState('');
  const [categoria, setCategoria] = useState('mercado');
  const [forma, setForma] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [lista, setLista] = useState<Gasto[] | null>(null);
  const tratar = useErro(onSemPin);

  const carregar = useCallback(() => {
    listarGastos().then(setLista).catch(tratar);
  }, [tratar]);
  useEffect(carregar, [carregar]);

  async function salvar() {
    const v = Number(valor.replace(/\./g, '').replace(',', '.'));
    if (!v || v <= 0) return Alert.alert('Valor', 'Digite o valor do gasto.');
    setSalvando(true);
    try {
      await lancarGasto({ valor: v, categoria, formaPagamento: forma || undefined, descricao: descricao.trim() || undefined });
      setValor('');
      setDescricao('');
      carregar();
    } catch (e) {
      tratar(e);
    } finally {
      setSalvando(false);
    }
  }

  function confirmarExclusao(g: Gasto) {
    Alert.alert('Apagar gasto?', `${reais(g.valor)} em ${ddmm(g.data)}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => excluirGasto(g.id).then(carregar).catch(tratar) },
    ]);
  }

  const nomeCat = (id: string) => CATEGORIAS_GASTO.find((c) => c.id === id)?.nome ?? id;
  const totalMes = (lista ?? []).reduce((t, g) => t + Number(g.valor), 0);

  return (
    <ScrollView style={s.flex} contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
      <View style={s.cartao}>
        <TituloCartao icone="cash-plus" cor={C.verdeEscuro} fundo={C.verdeClaro} titulo="Novo gasto (hoje)" />
        <TextInput
          style={[s.campo, s.campoValor]}
          placeholder="R$ 0,00"
          placeholderTextColor={C.suave}
          keyboardType="decimal-pad"
          value={valor}
          onChangeText={setValor}
        />
        <Text style={s.rotuloPequeno}>Categoria</Text>
        <View style={s.chips}>
          {CATEGORIAS_GASTO.map((c) => (
            <TouchableOpacity key={c.id} style={[s.chip, categoria === c.id && s.chipAtivo]} onPress={() => setCategoria(c.id)}>
              <Text style={[s.chipTxt, categoria === c.id && s.chipTxtAtivo]}>{c.nome}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={s.rotuloPequeno}>Pagou com</Text>
        <View style={s.chips}>
          {FORMAS_PAGAMENTO.map((f) => (
            <TouchableOpacity key={f.id} style={[s.chip, forma === f.id && s.chipAtivo]} onPress={() => setForma(forma === f.id ? '' : f.id)}>
              <Text style={[s.chipTxt, forma === f.id && s.chipTxtAtivo]}>{f.nome}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={s.campo}
          placeholder="O que foi? (opcional)"
          placeholderTextColor={C.suave}
          value={descricao}
          onChangeText={setDescricao}
        />
        <TouchableOpacity style={s.botao} onPress={salvar} disabled={salvando}>
          {salvando ? <ActivityIndicator color="#FFF" /> : <Text style={s.botaoTxt}>Salvar gasto</Text>}
        </TouchableOpacity>
      </View>

      <View style={s.linhaEntre}>
        <Text style={s.secao}>Gastos do mês</Text>
        <Text style={s.detalhe}>{reais(totalMes)}</Text>
      </View>
      {lista == null ? (
        <ActivityIndicator color={C.verde} />
      ) : lista.length === 0 ? (
        <Text style={s.vazio}>Nenhum gasto lançado este mês.</Text>
      ) : (
        <View style={s.cartao}>
          {lista.map((g, i) => (
            <TouchableOpacity key={g.id} onLongPress={() => confirmarExclusao(g)} style={[s.linhaLista, i > 0 && s.linhaBorda]}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemNome}>{g.descricao || nomeCat(g.categoria)}</Text>
                <Text style={s.detalhe}>
                  {ddmm(g.data)} · {nomeCat(g.categoria)}
                  {g.forma_pagamento ? ` · ${g.forma_pagamento}` : ''}
                </Text>
              </View>
              <Text style={s.itemValor}>{reais(g.valor)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {!!lista?.length && <Text style={s.rodapeNota}>Segure um gasto para apagar.</Text>}
    </ScrollView>
  );
}

// ===================== CONTAS =====================
function AbaContas({ onSemPin }: { onSemPin: () => void }) {
  const [p, setP] = useState<Painel | null>(null);
  const tratar = useErro(onSemPin);
  const carregar = useCallback(() => {
    buscarPainel().then(setP).catch(tratar);
  }, [tratar]);
  useEffect(carregar, [carregar]);

  function pagar(id: number, nome: string, valorAtual: number | null) {
    Alert.alert('Marcar como paga?', `${nome}${valorAtual != null ? ` — ${reais(valorAtual)}` : ''}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Paguei', onPress: () => marcarContaPaga(id).then(carregar).catch(tratar) },
    ]);
  }

  if (!p) return <ActivityIndicator color={C.verde} style={{ marginTop: 40 }} />;

  return (
    <ScrollView style={s.flex} contentContainerStyle={s.conteudo}>
      <View style={[s.cartao, s.cartaoDestaque]}>
        <TituloCartao icone="file-document-multiple" cor={C.roxo} fundo={C.roxoClaro} titulo="A pagar este mês" />
        <Text style={s.valorGrande}>{reais(p.total_pendente)}</Text>
        <Text style={s.detalhe}>
          Prazo: dia 07, com o dinheiro do dia 05 · {p.contas_pagas} já paga(s)
        </Text>
      </View>
      {p.contas_pendentes.length === 0 ? (
        <Text style={s.vazio}>
          {p.contas_pagas > 0 ? '✅ Todas as contas do mês estão pagas.' : 'As contas do mês aparecem aqui a partir de janeiro.'}
        </Text>
      ) : (
        <View style={s.cartao}>
          {p.contas_pendentes.map((c, i) => (
            <View key={c.id} style={[s.linhaLista, i > 0 && s.linhaBorda]}>
              <View style={{ flex: 1 }}>
                <Text style={s.itemNome}>{c.nome}</Text>
                <Text style={[s.detalhe, c.atrasada && { color: C.vermelho }]}>
                  {c.atrasada ? 'Atrasada · ' : ''}até {ddmm(c.vencimento)} · {reais(c.valor)}
                </Text>
              </View>
              <TouchableOpacity style={s.botaoPequeno} onPress={() => pagar(c.id, c.nome, c.valor)}>
                <MaterialCommunityIcons name="check-circle" size={18} color={C.verdeEscuro} />
                <Text style={s.botaoPequenoTxt}>Paguei</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

// ===================== AGENDA =====================
function AbaAgenda({ onSemPin }: { onSemPin: () => void }) {
  const hoje = hojeIso();
  const [eventos, setEventos] = useState<EventoAgenda[] | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [dataTxt, setDataTxt] = useState('');
  const [quando, setQuando] = useState<'hoje' | 'amanha' | 'outro'>('hoje');
  const [horaTxt, setHoraTxt] = useState('');
  const [repetir, setRepetir] = useState('nao');
  const [categoria, setCategoria] = useState('pessoal');
  const [salvando, setSalvando] = useState(false);
  const tratar = useErro(onSemPin);

  const carregar = useCallback(() => {
    listarAgenda(hoje, somarDias(hoje, 13)).then(setEventos).catch(tratar);
  }, [hoje, tratar]);
  useEffect(carregar, [carregar]);

  async function salvar() {
    if (!titulo.trim()) return Alert.alert('Agenda', 'Escreva o que é o compromisso.');
    const data = quando === 'hoje' ? hoje : quando === 'amanha' ? somarDias(hoje, 1) : brParaIso(dataTxt);
    if (!data) return Alert.alert('Data', 'Digite a data no formato 25/12.');
    const h = horaTxt.trim();
    if (h && !/^\d{1,2}:\d{2}$/.test(h)) return Alert.alert('Hora', 'Digite a hora no formato 14:30.');
    setSalvando(true);
    try {
      await salvarEvento({ titulo: titulo.trim(), data, hora: h || null, repetir, categoria });
      setTitulo('');
      setHoraTxt('');
      setDataTxt('');
      setRepetir('nao');
      setMostrarForm(false);
      carregar();
    } catch (e) {
      tratar(e);
    } finally {
      setSalvando(false);
    }
  }

  function opcoes(e: EventoAgenda) {
    Alert.alert(e.titulo, e.repetir !== 'nao' ? 'Compromisso que se repete' : undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: e.concluido ? 'Desmarcar feito' : 'Marcar como feito', onPress: () => concluirEvento(e.id, !e.concluido).then(carregar).catch(tratar) },
      { text: 'Apagar', style: 'destructive', onPress: () => excluirEvento(e.id).then(carregar).catch(tratar) },
    ]);
  }

  // Agrupa por dia
  const porDia: Record<string, EventoAgenda[]> = {};
  (eventos ?? []).forEach((e) => {
    const d = e.dia ?? hoje;
    (porDia[d] ||= []).push(e);
  });

  return (
    <ScrollView style={s.flex} contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
      {!mostrarForm ? (
        <TouchableOpacity style={s.botao} onPress={() => setMostrarForm(true)}>
          <Text style={s.botaoTxt}>+ Novo compromisso</Text>
        </TouchableOpacity>
      ) : (
        <View style={s.cartao}>
          <TituloCartao icone="calendar-plus" cor={C.azul} fundo={C.azulClaro} titulo="Novo compromisso" />
          <TextInput style={s.campo} placeholder="O quê?" placeholderTextColor={C.suave} value={titulo} onChangeText={setTitulo} />
          <View style={s.chips}>
            {(
              [
                ['hoje', 'Hoje'],
                ['amanha', 'Amanhã'],
                ['outro', 'Outro dia'],
              ] as const
            ).map(([id, nome]) => (
              <TouchableOpacity key={id} style={[s.chip, quando === id && s.chipAtivo]} onPress={() => setQuando(id)}>
                <Text style={[s.chipTxt, quando === id && s.chipTxtAtivo]}>{nome}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {quando === 'outro' && (
            <TextInput
              style={s.campo}
              placeholder="Data (ex.: 25/12)"
              placeholderTextColor={C.suave}
              keyboardType="numbers-and-punctuation"
              value={dataTxt}
              onChangeText={setDataTxt}
            />
          )}
          <TextInput
            style={s.campo}
            placeholder="Hora (opcional, ex.: 14:30)"
            placeholderTextColor={C.suave}
            keyboardType="numbers-and-punctuation"
            value={horaTxt}
            onChangeText={setHoraTxt}
          />
          <Text style={s.rotuloPequeno}>Repetir</Text>
          <View style={s.chips}>
            {REPETICOES.map((r) => (
              <TouchableOpacity key={r.id} style={[s.chip, repetir === r.id && s.chipAtivo]} onPress={() => setRepetir(r.id)}>
                <Text style={[s.chipTxt, repetir === r.id && s.chipTxtAtivo]}>{r.nome}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.rotuloPequeno}>Tipo</Text>
          <View style={s.chips}>
            {CATEGORIAS_AGENDA.map((c) => (
              <TouchableOpacity key={c.id} style={[s.chip, categoria === c.id && s.chipAtivo]} onPress={() => setCategoria(c.id)}>
                <Text style={[s.chipTxt, categoria === c.id && s.chipTxtAtivo]}>{c.nome}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity style={[s.botao, s.botaoSecundario, { flex: 1 }]} onPress={() => setMostrarForm(false)}>
              <Text style={[s.botaoTxt, { color: C.azul }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.botao, { flex: 1 }]} onPress={salvar} disabled={salvando}>
              {salvando ? <ActivityIndicator color="#FFF" /> : <Text style={s.botaoTxt}>Salvar</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={s.secao}>Próximos 14 dias</Text>
      {eventos == null ? (
        <ActivityIndicator color={C.verde} />
      ) : eventos.length === 0 ? (
        <Text style={s.vazio}>Nenhum compromisso marcado.</Text>
      ) : (
        Object.keys(porDia)
          .sort()
          .map((d) => (
            <View key={d} style={s.cartao}>
              <TituloCartao
                icone={d === hoje ? 'calendar-today' : 'calendar-blank'}
                cor={C.azul}
                fundo={C.azulClaro}
                titulo={`${d === hoje ? 'Hoje' : d === somarDias(hoje, 1) ? 'Amanhã' : diaSemana(d)} · ${ddmm(d)}`}
              />
              {porDia[d].map((e) => (
                <TouchableOpacity key={`${d}-${e.id}`} style={s.linhaLista} onPress={() => opcoes(e)}>
                  <Text style={s.hora}>{hora(e.hora) || '—'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.itemNome, e.concluido && s.riscado]}>{e.titulo}</Text>
                    <Text style={s.detalhe}>
                      {CATEGORIAS_AGENDA.find((c) => c.id === e.categoria)?.nome ?? e.categoria}
                      {e.repetir !== 'nao' ? ` · ${REPETICOES.find((r) => r.id === e.repetir)?.nome}` : ''}
                    </Text>
                  </View>
                  {e.concluido && <MaterialCommunityIcons name="check-circle" size={22} color={C.verdeEscuro} />}
                </TouchableOpacity>
              ))}
            </View>
          ))
      )}
      {!!eventos?.length && <Text style={s.rodapeNota}>Toque num compromisso para marcar como feito ou apagar.</Text>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.fundo },
  topo: { backgroundColor: C.topo, paddingTop: 50, paddingHorizontal: 18, paddingBottom: 18, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  topoLinha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  voltar: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 40 },
  voltarTxt: { fontSize: 14, fontWeight: '700', color: C.azul },
  titulo: { fontSize: 28, fontWeight: '800', color: C.texto, marginTop: 4 },
  subtitulo: { fontSize: 13, color: C.suave, marginTop: 2 },
  abas: { flexDirection: 'row', gap: 6, marginTop: 14 },
  aba: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 9, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)' },
  abaAtiva: { backgroundColor: '#FFFFFF' },
  abaTxt: { fontSize: 12, fontWeight: '700', color: '#B9C3D3' },
  abaTxtAtiva: { color: C.topo },
  conteudo: { padding: 16, gap: 12, paddingBottom: 48 },
  cartao: { backgroundColor: C.cartao, borderRadius: 20, padding: 16, gap: 6, elevation: 2, shadowColor: '#0E1B2C', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  cartaoDestaque: { backgroundColor: '#FFFFFF' },
  cartaoTitulo: { fontSize: 16.5, fontWeight: '800', color: C.texto },
  tituloCartao: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  iconeGrande: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontSize: 13, fontWeight: '600', color: C.suave },
  rotuloPequeno: { fontSize: 12, fontWeight: '700', color: C.suave, marginTop: 6 },
  valorGrande: { fontSize: 34, fontWeight: '800', color: C.texto },
  valorMedio: { fontSize: 20, fontWeight: '800' },
  detalhe: { fontSize: 12.5, color: C.suave },
  item: { fontSize: 13.5, color: C.texto, marginTop: 2 },
  riscado: { textDecorationLine: 'line-through', color: C.suave },
  divisor: { height: 1, backgroundColor: C.borda, marginVertical: 10 },
  linhaEntre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barra: { height: 10, borderRadius: 999, backgroundColor: '#EDF0F5', overflow: 'hidden', marginTop: 6 },
  barraCheia: { height: '100%', borderRadius: 999 },
  aviso: { backgroundColor: C.azulClaro, borderRadius: 14, padding: 12, marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avisoTxt: { fontSize: 13, color: '#1B4FB8', fontWeight: '600' },
  secao: { fontSize: 16, fontWeight: '800', color: C.texto, marginTop: 6, marginLeft: 2 },
  vazio: { fontSize: 13, color: C.suave, textAlign: 'center', paddingVertical: 16 },
  rodapeNota: { fontSize: 11.5, color: C.suave, textAlign: 'center', marginTop: 4 },
  campo: { backgroundColor: '#F7F9FC', borderWidth: 1, borderColor: C.borda, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.texto, marginTop: 8 },
  campoValor: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  campoPin: { fontSize: 22, textAlign: 'center', letterSpacing: 8, alignSelf: 'stretch' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#F3F5F9', borderWidth: 1, borderColor: C.borda },
  chipAtivo: { backgroundColor: C.verde, borderColor: C.verde },
  chipTxt: { fontSize: 12.5, fontWeight: '600', color: C.texto },
  chipTxtAtivo: { color: '#FFFFFF' },
  botao: { backgroundColor: C.verde, borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', marginTop: 10, minHeight: 48 },
  botaoSecundario: { backgroundColor: C.azulClaro },
  botaoTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  botaoPequeno: { backgroundColor: C.verdeClaro, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  botaoPequenoTxt: { color: C.verdeEscuro, fontWeight: '800', fontSize: 13 },
  link: { color: C.azul, fontWeight: '700', fontSize: 13 },
  erro: { color: C.vermelho, fontSize: 13, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  linhaLista: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  linhaBorda: { borderTopWidth: 1, borderTopColor: C.borda },
  itemNome: { fontSize: 14, fontWeight: '700', color: C.texto },
  itemValor: { fontSize: 14, fontWeight: '800', color: C.texto },
  hora: { width: 46, fontSize: 13, fontWeight: '800', color: C.azul },
  pinCaixa: { flexGrow: 1, alignItems: 'center', padding: 24, paddingTop: 50, gap: 4 },
  pinIcone: { width: 76, height: 76, borderRadius: 22, backgroundColor: C.azulClaro, alignItems: 'center', justifyContent: 'center', marginTop: 30, marginBottom: 6 },
});
