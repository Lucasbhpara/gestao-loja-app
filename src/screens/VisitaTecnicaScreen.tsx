import React, { useEffect, useMemo, useReducer, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
  BackHandler,
  AppState,
  KeyboardAvoidingView,
  Dimensions,
  StatusBar,
  Modal,
  Linking,
  Share,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import ValidadeDocumentosCard from '../components/ValidadeDocumentosCard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Pedometer } from 'expo-sensors';
import { colors, radius, spacing } from '../theme/colors';
import {
  ModeloVisita,
  RespostaVisita,
  SETORES_VISITA,
  ehSetorDaGerencia,
  FAIXAS_NOTA_LIVRE,
  TEMAS_LIVRE,
  faixaNotaLivre,
  modeloDoSetor,
  SetorVisita,
  UNIDADE_DA_LOJA,
  VisitaPergunta,
  VisitaTecnica,
  buscarUltimasVisitasPorSetor,
  buscarVisitasFinalizadas,
  nomeDoSetorVisita,
  registrarPosicaoVeterinario,
} from '../data/visitaTecnicaApi';
import {
  RespostaLocal,
  VisitaLocal,
  assinar,
  atualizarPerguntas,
  carregarOffline,
  consideracoesLocal,
  contarPendentes,
  criarVisitaLocal,
  descartarSeVazia,
  finalizadasPendentes,
  finalizarLocal,
  MAX_FOTOS,
  acompanhanteLocal,
  adicionarFotoApontamento,
  notaLivreLocal,
  adicionarFotoLocal,
  apontamentosDaVisita,
  novoApontamento,
  removerApontamento,
  removerFotoApontamento,
  textoApontamento,
  removerFotoLocal,
  importarVisitaRemota,
  justificarLocal,
  passosLocal,
  perguntasDoSetor,
  responderLocal,
  sincronizar,
  sincronizarEmBreve,
  temPerguntasGuardadas,
  ultimoErroSincronizacao,
  visitaEmAndamentoLocal,
  visitaLocal,
} from '../lib/visitaOffline';
import { compartilharVisitaCompleta, visitasDoDiaPorSetor } from '../lib/visitaTecnicaPdf';
import CorrecaoScreen from './CorrecaoScreen';
import HistoricoLojaScreen from './HistoricoLojaScreen';
import QrCodeView from '../components/QrCodeView';
import { buscarCorrecoesParaAprovar } from '../data/correcaoApi';
import { Tarefa } from '../data/tarefasApi';
import { useTeclado } from '../lib/useTeclado';
import { pegarLocalizacaoSegura } from '../lib/localizacao';
import AreaTeclado from '../components/AreaTeclado';
import { PadAssinatura, VisualAssinatura } from '../components/AssinaturaDedo';

// =============================================================================
// Visita Técnica — checklist do Técnico Veterinário (ver visitaTecnicaApi.ts
// e, pro funcionamento sem internet, src/lib/visitaOffline.ts).
//
// Fluxo:
//   1. "Qual unidade estamos visitando agora?" — número da loja; ao
//      confirmar, pega a localização (vale pra todas as visitas da sessão);
//   2. Painel da unidade: setores em grade, resumo do mês, finalizadas;
//   3. Visita de um setor: perguntas em gavetas por subcategoria
//      (Temperatura, Câmara fria…), considerações finais opcionais.
// Tudo é salvo primeiro no celular e enviado quando tiver internet.
//
// Usada pelo próprio veterinário (login cai direto aqui, vem `onSair`) e
// pelo administrador, como tile da Home (vem `onVoltar`).
// =============================================================================

// Folga para a barra de navegação do Android (botões ◁ ○ □ ou a barrinha de
// gestos): com a tela de ponta a ponta, o app desenha por baixo dela e o
// botão de finalizar ficava escondido atrás. Mede quando dá; senão usa 40.
const FOLGA_BARRA_SISTEMA =
  Platform.OS === 'android'
    ? Math.max(40, Math.round(Dimensions.get('screen').height - Dimensions.get('window').height - (StatusBar.currentHeight ?? 0)))
    : 24;

const CHAVE_ULTIMA_UNIDADE = '@ulva/visita-ultima-unidade';
const CHAVE_MODELO = '@ulva/visita-modelo-checklist';

type IconeFeather = React.ComponentProps<typeof Feather>['name'];

// Ícone e cor de cada setor — pra grade ser fácil de reconhecer de relance.
const VISUAL_SETOR: Record<SetorVisita, { icone: IconeFeather; cor: string; fundo: string }> = {
  acougue: { icone: 'scissors', cor: '#C5392F', fundo: '#FBE4E2' },
  frios: { icone: 'thermometer', cor: '#2C6FB4', fundo: '#E1ECF8' },
  padaria: { icone: 'coffee', cor: '#B4650E', fundo: '#FBEBD4' },
  flv: { icone: 'sun', cor: '#2C8F5E', fundo: '#DCF2E7' },
  deposito: { icone: 'package', cor: '#6B4FA3', fundo: '#ECE6F7' },
  mercearia: { icone: 'shopping-cart', cor: '#1B2A6B', fundo: '#E3E7F5' },
  geral: { icone: 'file-text', cor: '#5B6280', fundo: '#E7E9F2' },
  loja: { icone: 'home', cor: '#1B2A6B', fundo: '#E3E7F5' },
  pragas: { icone: 'shield', cor: '#6B4FA3', fundo: '#ECE6F7' },
};

interface Localizacao {
  lat: number;
  lng: number;
  endereco: string | null;
}

function faixa(pct: number): { cor: string; fundo: string; texto: string } {
  if (pct >= 90) return { cor: '#2C8F5E', fundo: '#DCF2E7', texto: 'Excelente' };
  if (pct >= 75) return { cor: '#3E9B6E', fundo: '#E3F3EA', texto: 'Bom' };
  if (pct >= 60) return { cor: '#B4650E', fundo: '#FBEBD4', texto: 'Atenção' };
  return { cor: '#C5392F', fundo: '#FBDEDC', texto: 'Crítico' };
}

// Chip do modelo livre (sem nota): mostra quantos apontamentos.
const CHIP_LIVRE = { cor: '#3B4A6B', fundo: '#E7EBF3', texto: '' };
function textoChip(pct: number | null, apontamentos: number): string {
  if (pct != null) return `${pct}%`;
  return apontamentos ? `${apontamentos} apont.` : 'OK';
}

function dataHora(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function haQuanto(iso: string): string {
  const inicio = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((inicio(new Date()) - inicio(new Date(iso))) / 86400000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `há ${dias} dias`;
}

function hojePorExtenso(): string {
  const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Re-renderiza o componente sempre que o armazenamento offline mudar.
function useOffline() {
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => assinar(tick), []);
}

// GPS: ver src/lib/localizacao.ts (nunca trava nem derruba a tela).
async function pegarLocalizacao(): Promise<Localizacao | null> {
  return pegarLocalizacaoSegura();
}

export default function VisitaTecnicaScreen({
  usuarioNome,
  usuarioMatricula,
  onVoltar,
  onSair,
}: {
  usuarioNome: string;
  usuarioMatricula?: string | null;
  onVoltar?: () => void;
  onSair?: () => void;
}) {
  const [unidade, setUnidade] = useState<string | null>(null);
  const [historico, setHistorico] = useState<{ loja: string | null } | null>(null);
  // Modo veterinário (sem "Voltar"): manda a posição a cada 5 min para o
  // mapa do responsável no portal ulva.com.br/audit. Sem permissão/GPS, ignora.
  useEffect(() => {
    if (onVoltar || !usuarioMatricula) return;
    let ativo = true;
    const enviar = async () => {
      const p = await pegarLocalizacaoSegura({ endereco: false });
      if (p && ativo) registrarPosicaoVeterinario({ matricula: String(usuarioMatricula), nome: usuarioNome, lat: p.lat, lng: p.lng, unidade }).catch(() => {});
    };
    enviar();
    const t = setInterval(enviar, 5 * 60 * 1000);
    return () => { ativo = false; clearInterval(t); };
  }, [onVoltar, usuarioMatricula, usuarioNome, unidade]);
  const [localizacao, setLocalizacao] = useState<Localizacao | null>(null);

  // Carrega o que está salvo no celular, atualiza as perguntas e tenta
  // enviar o que estiver pendente — na abertura, a cada 30s e sempre que o
  // app volta pra frente.
  useEffect(() => {
    carregarOffline().then(() => {
      atualizarPerguntas();
      sincronizar().catch(() => {});
    });
    const intervalo = setInterval(() => sincronizar().catch(() => {}), 30000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') sincronizar().catch(() => {});
    });
    return () => {
      clearInterval(intervalo);
      sub.remove();
    };
  }, []);

  function confirmarSair() {
    Alert.alert('Sair da conta?', 'Você vai precisar entrar de novo com nome e senha.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: onSair },
    ]);
  }

  if (historico) {
    return <HistoricoLojaScreen lojaInicial={historico.loja} onVoltar={() => setHistorico(null)} />;
  }

  if (!unidade) {
    return (
      <EscolherUnidade
        usuarioNome={usuarioNome}
        onHistorico={() => setHistorico({ loja: null })}
        onVoltar={onVoltar}
        onSair={onSair ? confirmarSair : undefined}
        onConfirmar={(u) => {
          setUnidade(u);
          setLocalizacao(null);
          // A localização vem em segundo plano: a loja abre na hora, mesmo
          // se o GPS demorar ou o celular negar a permissão.
          pegarLocalizacao()
            .then((loc) => {
              if (loc) setLocalizacao(loc);
            })
            .catch(() => {});
        }}
      />
    );
  }

  return (
    <PainelUnidade
      unidade={unidade}
      localizacao={localizacao}
      usuarioNome={usuarioNome}
      usuarioMatricula={usuarioMatricula ?? null}
      onVoltar={onVoltar}
      onSair={onSair ? confirmarSair : undefined}
      onTrocarUnidade={() => {
        setUnidade(null);
        setLocalizacao(null);
      }}
    />
  );
}

// =============================================================================
// 1. "Qual unidade estamos visitando agora?"
// =============================================================================
function EscolherUnidade({
  usuarioNome,
  onHistorico,
  onVoltar,
  onSair,
  onConfirmar,
}: {
  usuarioNome: string;
  onVoltar?: () => void;
  onSair?: () => void;
  onConfirmar: (unidade: string, localizacao: Localizacao | null) => void;
  onHistorico: () => void;
}) {
  const [numero, setNumero] = useState('');
  const buscandoLocal = false;

  useEffect(() => {
    AsyncStorage.getItem(CHAVE_ULTIMA_UNIDADE)
      .then((u) => {
        if (u) setNumero(u);
      })
      .catch(() => {});
  }, []);

  const valido = /^\d{1,5}$/.test(numero.trim());

  async function confirmar() {
    if (!valido) return;
    const u = String(Number(numero.trim()));
    AsyncStorage.setItem(CHAVE_ULTIMA_UNIDADE, u).catch(() => {});
    onConfirmar(u, null);
  }

  return (
    <AreaTeclado style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={[styles.hero, styles.heroUnidade]}>
          <View style={styles.heroBarra}>
            {onVoltar ? (
              <TouchableOpacity onPress={onVoltar} style={styles.heroBotao}>
                <Feather name="chevron-left" size={18} color={colors.white} />
                <Text style={styles.heroBotaoTexto}>Voltar</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
            {onSair ? (
              <TouchableOpacity onPress={onSair} style={styles.heroBotao}>
                <Feather name="log-out" size={16} color={colors.white} />
                <Text style={styles.heroBotaoTexto}>Sair</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
          </View>
          <View style={styles.unidadeIconeGrande}>
            <Feather name="map-pin" size={30} color={colors.navy700} />
          </View>
          <Text style={styles.unidadeOla}>Olá, {usuarioNome.split(' ')[0]}!</Text>
          <Text style={styles.unidadeData}>{hojePorExtenso()}</Text>
        </View>

        <View style={styles.unidadeCard}>
          <Text style={styles.unidadePergunta}>Qual unidade estamos visitando agora?</Text>
          <Text style={styles.unidadeAjuda}>Digite o número da loja. Ao confirmar, vamos registrar a sua localização.</Text>
          <View style={styles.unidadeInputLinha}>
            <Text style={styles.unidadePrefixo}>Loja</Text>
            <TextInput
              style={styles.unidadeInput}
              value={numero}
              onChangeText={(t) => setNumero(t.replace(/\D/g, '').slice(0, 5))}
              keyboardType="number-pad"
              placeholder="327"
              placeholderTextColor={colors.gray400}
              maxLength={5}
              autoFocus={!numero}
              returnKeyType="done"
              onSubmitEditing={confirmar}
            />
          </View>
          <TouchableOpacity
            style={[styles.btnConfirmar, (!valido || buscandoLocal) && styles.btnConfirmarDesab]}
            onPress={confirmar}
            disabled={!valido || buscandoLocal}
          >
            {buscandoLocal ? (
              <>
                <ActivityIndicator color={colors.white} size="small" />
                <Text style={styles.btnConfirmarTexto}>Pegando sua localização…</Text>
              </>
            ) : (
              <>
                <Feather name="navigation" size={16} color={colors.white} />
                <Text style={styles.btnConfirmarTexto}>Confirmar unidade</Text>
              </>
            )}
          </TouchableOpacity>
          <View style={styles.offlineDica}>
            <Feather name="wifi-off" size={13} color={colors.gray600} />
            <Text style={styles.offlineDicaTexto}>Funciona sem internet: tudo fica salvo no celular e é enviado sozinho depois.</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.btnHistorico} onPress={onHistorico}>
          <Feather name="clock" size={18} color={colors.navy700} />
          <View style={{ flex: 1 }}>
            <Text style={styles.btnHistoricoTitulo}>Histórico da loja</Text>
            <Text style={styles.btnHistoricoSub}>Visitas anteriores, notas e correções de qualquer loja</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.gray400} />
        </TouchableOpacity>
      </ScrollView>
    </AreaTeclado>
  );
}

// =============================================================================
// QR code + código de acesso para a loja corrigir pelo celular
// =============================================================================
function temLinkLoja(v: VisitaTecnica): boolean {
  return (v.naoConformidades ?? 0) > 0 && !!v.tokenLoja;
}
function linkLoja(v: VisitaTecnica): string {
  return `https://ulva.com.br/audit/?t=${v.tokenLoja}`;
}
function ModalQrLoja({ visita, onFechar }: { visita: VisitaTecnica | null; onFechar: () => void }) {
  if (!visita) return null;
  const link = linkLoja(visita);
  const msg = `Correção da Visita Técnica — Loja ${visita.unidade ?? ''} · ${nomeDoSetorVisita(visita.setor)}. Abra o link, diga o que foi feito em cada item e mande foto: ${link}`;
  async function whatsapp() {
    const url = `whatsapp://send?text=${encodeURIComponent(msg)}`;
    try {
      if (await Linking.canOpenURL(url)) return void (await Linking.openURL(url));
    } catch {}
    Share.share({ message: msg }).catch(() => {});
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onFechar}>
      <View style={styles.qrFundo}>
        <View style={styles.qrCaixa}>
          <Text style={styles.qrTitulo}>Correção pela loja</Text>
          <Text style={styles.qrSub}>
            {nomeDoSetorVisita(visita.setor)} · Loja {visita.unidade} · {visita.naoConformidades} {visita.naoConformidades === 1 ? 'item' : 'itens'}
          </Text>
          <View style={{ marginTop: spacing.lg }}>
            <QrCodeView valor={link} tamanho={230} />
          </View>
          <Text style={styles.qrCodigoRot}>Código de acesso</Text>
          <Text style={styles.qrCodigo}>{visita.pinLoja ?? '—'}</Text>
          <Text style={styles.qrAjuda}>
            O encarregado aponta a câmera do celular para o QR code, digita o código e responde cada item com foto. Não precisa de app.
          </Text>
          <TouchableOpacity style={styles.qrBtnZap} onPress={whatsapp}>
            <Feather name="send" size={16} color={colors.white} />
            <Text style={styles.qrBtnZapTxt}>Enviar link no WhatsApp</Text>
          </TouchableOpacity>
          <Text style={styles.qrNota}>Pelo WhatsApp, passe o código à parte.</Text>
          <TouchableOpacity style={styles.qrBtnFechar} onPress={onFechar}>
            <Text style={styles.qrBtnFecharTxt}>Fechar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// =============================================================================
// 2. Painel da unidade
// =============================================================================
function PainelUnidade({
  unidade,
  localizacao,
  usuarioNome,
  usuarioMatricula,
  onVoltar,
  onSair,
  onTrocarUnidade,
}: {
  unidade: string;
  localizacao: Localizacao | null;
  usuarioNome: string;
  usuarioMatricula: string | null;
  onVoltar?: () => void;
  onSair?: () => void;
  onTrocarUnidade: () => void;
}) {
  useOffline();
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [semInternet, setSemInternet] = useState(false);
  const [ultimas, setUltimas] = useState<Map<SetorVisita, VisitaTecnica>>(new Map());
  const [finalizadas, setFinalizadas] = useState<VisitaTecnica[]>([]);
  const [visitaAberta, setVisitaAberta] = useState<string | null>(null);
  // QR code + código para a loja corrigir pelo celular (lojas sem o app).
  const [qrVisita, setQrVisita] = useState<VisitaTecnica | null>(null);
  const [aguardandoQr, setAguardandoQr] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState<SetorVisita | null>(null);
  const [compartilhandoDia, setCompartilhandoDia] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [mostrarComoFunciona, setMostrarComoFunciona] = useState(false);
  const [mostrarAjustes, setMostrarAjustes] = useState(false);
  const [paraAprovar, setParaAprovar] = useState<Tarefa[]>([]);
  const [aprovando, setAprovando] = useState<Tarefa | null>(null);
  // Modelo do checklist (em teste): guardado no celular. Visita já começada
  // continua no modelo em que foi aberta.
  const [modelo, setModelo] = useState<ModeloVisita>('livre');
  useEffect(() => {
    AsyncStorage.getItem(CHAVE_MODELO)
      .then((m) => {
        if (m === 'perguntas' || m === 'livre') setModelo(m);
      })
      .catch(() => {});
  }, []);
  function escolherModelo(m: ModeloVisita) {
    setModelo(m);
    AsyncStorage.setItem(CHAVE_MODELO, m).catch(() => {});
  }

  async function carregar() {
    try {
      const [mapa, lista, correcoes] = await Promise.all([
        buscarUltimasVisitasPorSetor(unidade),
        buscarVisitasFinalizadas(unidade, 30),
        unidade === UNIDADE_DA_LOJA ? buscarCorrecoesParaAprovar('visita') : Promise.resolve([] as Tarefa[]),
      ]);
      setUltimas(mapa);
      setFinalizadas(lista);
      setParaAprovar(correcoes);
      setSemInternet(false);
    } catch {
      setSemInternet(true);
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }

  useEffect(() => {
    carregar();
  }, [unidade]);

  // Ao sair de um setor finalizado com problemas, abre o QR para a loja.
  useEffect(() => {
    if (!aguardandoQr) return;
    const v = finalizadas.find((x) => x.id === aguardandoQr);
    if (!v) return;
    setAguardandoQr(null);
    if (temLinkLoja(v)) setQrVisita(v);
  }, [finalizadas, aguardandoQr]);

  // Voltar do Android: dentro da visita volta pro painel; no painel, troca
  // de unidade (no modo veterinário) ou deixa a Home do admin decidir.
  useEffect(() => {
    const aoVoltar = () => {
      if (aprovando) {
        setAprovando(null);
        return true;
      }
      if (visitaAberta) {
        descartarSeVazia(visitaAberta);
        setVisitaAberta(null);
        carregar();
        return true;
      }
      if (onSair) {
        onTrocarUnidade();
        return true;
      }
      return false;
    };
    const assinatura = BackHandler.addEventListener('hardwareBackPress', aoVoltar);
    return () => assinatura.remove();
  }, [visitaAberta, aprovando]);

  const pendentesUnidade = finalizadasPendentes(unidade);
  const totalPendentes = contarPendentes();
  const erroEnvio = ultimoErroSincronizacao();

  // Resumo do mês (nuvem + o que finalizou no celular e ainda não subiu).
  const doMes = useMemo(() => {
    const agora = new Date();
    const doMesmoMes = (iso: string | null) => {
      if (!iso) return false;
      const d = new Date(iso);
      return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    };
    // pct nulo = modelo livre (sem nota): conta como visita, fica fora da média.
    const notas: { pct: number | null; crit: number }[] = [];
    finalizadas.filter((v) => doMesmoMes(v.finalizadaEm)).forEach((v) => notas.push({ pct: v.aproveitamento, crit: v.criticosNaoConformes ?? 0 }));
    pendentesUnidade
      .filter((v) => doMesmoMes(v.finalizadaEm) && !finalizadas.some((f) => f.id === v.id))
      .forEach((v) => notas.push({ pct: v.resultadoLocal?.aproveitamento ?? null, crit: v.resultadoLocal?.criticos ?? 0 }));
    const comNota = notas.filter((n) => n.pct != null) as { pct: number; crit: number }[];
    const media = comNota.length ? Math.round((comNota.reduce((s, n) => s + n.pct, 0) / comNota.length) * 10) / 10 : null;
    return { visitas: notas.length, media, criticos: notas.reduce((s, n) => s + n.crit, 0) };
  }, [finalizadas, pendentesUnidade.length]);

  async function abrirSetor(setor: SetorVisita) {
    setAbrindo(setor);
    const modeloNovo = modeloDoSetor(setor, modelo);
    try {
      await carregarOffline();
      const andamento = visitaEmAndamentoLocal(setor, unidade);
      if ((andamento ? andamento.modelo : modeloNovo) === 'perguntas' && !temPerguntasGuardadas()) {
        const ok = await atualizarPerguntas();
        if (!ok || !temPerguntasGuardadas()) {
          Alert.alert('Precisa de internet uma vez', 'Na primeira vez o app precisa de internet para baixar as perguntas. Depois funciona sem sinal.');
          return;
        }
      }
      let v: VisitaLocal | null = visitaEmAndamentoLocal(setor, unidade);
      if (!v) {
        try {
          v = await importarVisitaRemota(setor, unidade, modeloNovo);
        } catch {
          v = null; // sem internet — começa uma nova no celular
        }
      }
      if (!v) {
        v = criarVisitaLocal({
          setor,
          unidade,
          veterinarioNome: usuarioNome,
          veterinarioMatricula: usuarioMatricula,
          localizacao,
          modelo: modeloNovo,
        });
      }
      setVisitaAberta(v.id);
    } finally {
      setAbrindo(null);
    }
  }

  async function enviarAgora() {
    setEnviando(true);
    const r = await sincronizar().catch(() => ({ ok: false, pendentes: contarPendentes() }));
    setEnviando(false);
    if (r.pendentes === 0) carregar();
    else Alert.alert('Ainda sem conexão', 'Não consegui enviar agora. O app tenta de novo sozinho quando a internet voltar.');
  }

  // PDF da visita completa do dia: resumo + cada setor numa folha.
  async function compartilharDia(chave: string, visitas: VisitaTecnica[]) {
    setCompartilhandoDia(chave);
    try {
      await compartilharVisitaCompleta(visitas);
    } catch (e: any) {
      Alert.alert('Não consegui gerar o PDF', e?.message ?? 'Verifique a internet e tente novamente.');
    } finally {
      setCompartilhandoDia(null);
    }
  }

  // Fim da avaliação da loja: junta os setores concluídos hoje num PDF só,
  // cada setor na sua folha (para imprimir e entregar a cada encarregado).
  const hojeChave = (() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; })();
  const ehHoje = (iso: string | null | undefined) => {
    if (!iso) return false;
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` === hojeChave;
  };
  const setoresHoje = SETORES_VISITA.filter(({ key }) => finalizadas.some((v) => v.setor === key && ehHoje(v.finalizadaEm)) || pendentesUnidade.some((v) => v.setor === key && ehHoje(v.finalizadaEm)));
  const setoresEmAndamento = SETORES_VISITA.filter(({ key }) => !!visitaEmAndamentoLocal(key, unidade));

  async function finalizarVisitaLoja() {
    const gerar = async () => {
      setCompartilhandoDia(hojeChave);
      try {
        if (contarPendentes() > 0) await sincronizar().catch(() => {});
        if (finalizadasPendentes(unidade).some((v) => ehHoje(v.finalizadaEm))) {
          Alert.alert('Precisa de internet', 'Alguns setores de hoje ainda estão só no celular. Conecte à internet e toque de novo para gerar o PDF com todos.');
          return;
        }
        const lista = await buscarVisitasFinalizadas(unidade, 60);
        setFinalizadas(lista);
        const doDia = lista.filter((v) => ehHoje(v.finalizadaEm));
        if (!doDia.length) {
          Alert.alert('Nenhum setor concluído hoje', 'Finalize pelo menos um setor para gerar o PDF da visita.');
          return;
        }
        await compartilharVisitaCompleta(doDia);
      } catch (e: any) {
        Alert.alert('Não consegui gerar o PDF', e?.message ?? 'Verifique a internet e tente novamente.');
      } finally {
        setCompartilhandoDia(null);
      }
    };
    if (setoresEmAndamento.length) {
      Alert.alert(
        'Setores em andamento',
        `${setoresEmAndamento.map((s) => s.nome).join(', ')} ainda não ${setoresEmAndamento.length > 1 ? 'foram finalizados e ficam' : 'foi finalizado e fica'} fora do PDF.`,
        [
          { text: 'Voltar', style: 'cancel' },
          { text: 'Gerar assim mesmo', onPress: gerar },
        ]
      );
      return;
    }
    gerar();
  }

  // Visitas finalizadas (já enviadas) agrupadas por dia, mais recente primeiro.
  const finalizadasPorDia = useMemo(() => {
    const enviadas = finalizadas.filter((v) => !pendentesUnidade.some((p) => p.id === v.id));
    const grupos: { chave: string; rotulo: string; visitas: VisitaTecnica[] }[] = [];
    enviadas.forEach((v) => {
      const d = v.finalizadaEm ? new Date(v.finalizadaEm) : null;
      const chave = d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : 'sem-data';
      let g = grupos.find((x) => x.chave === chave);
      if (!g) {
        g = { chave, rotulo: d ? d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : 'Sem data', visitas: [] };
        grupos.push(g);
      }
      g.visitas.push(v);
    });
    return grupos;
  }, [finalizadas, pendentesUnidade.length]);

  if (aprovando) {
    return (
      <CorrecaoScreen
        tarefa={aprovando}
        modo="aprovar"
        usuarioNome={usuarioNome}
        onVoltar={(mudou) => {
          setAprovando(null);
          if (mudou) carregar();
        }}
      />
    );
  }

  if (visitaAberta) {
    return (
      <FormularioVisita
        visitaId={visitaAberta}
        onVoltar={() => {
          descartarSeVazia(visitaAberta);
          setAguardandoQr(visitaAberta);
          setVisitaAberta(null);
          carregar();
          // A visita sobe para o banco em segundo plano: tenta de novo em
          // alguns segundos para o QR já aparecer.
          setTimeout(() => carregar(), 6000);
        }}
      />
    );
  }

  return (
    <View style={styles.flex}>
      <ModalQrLoja visita={qrVisita} onFechar={() => setQrVisita(null)} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: setoresHoje.length || setoresEmAndamento.length ? 170 + FOLGA_BARRA_SISTEMA : 48 }}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={() => {
              setAtualizando(true);
              atualizarPerguntas();
              sincronizar().catch(() => {}).finally(carregar);
            }}
          />
        }
      >
        <View style={styles.hero}>
          <View style={styles.heroBarra}>
            {onVoltar ? (
              <TouchableOpacity onPress={onVoltar} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.heroBotao}>
                <Feather name="chevron-left" size={18} color={colors.white} />
                <Text style={styles.heroBotaoTexto}>Voltar</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
            {onSair ? (
              <TouchableOpacity onPress={onSair} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.heroBotao}>
                <Feather name="log-out" size={16} color={colors.white} />
                <Text style={styles.heroBotaoTexto}>Sair</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )}
          </View>

          <View style={styles.heroTituloLinha}>
            <View style={styles.heroIcone}>
              <Feather name="shield" size={22} color={colors.navy700} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitulo}>Visita Técnica</Text>
              <Text style={styles.heroSub}>{hojePorExtenso()}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.unidadeChip} onPress={onTrocarUnidade} activeOpacity={0.8}>
            <Feather name="map-pin" size={14} color={colors.white} />
            <Text style={styles.unidadeChipTexto}>Loja {unidade}</Text>
            {localizacao ? <Feather name="check-circle" size={13} color="#9BE3BE" /> : null}
            <Text style={styles.unidadeChipTrocar}>· trocar</Text>
          </TouchableOpacity>

          <View style={styles.heroStats}>
            <View style={styles.stat}>
              <Text style={styles.statValor}>{doMes.visitas}</Text>
              <Text style={styles.statRotulo}>visitas no mês</Text>
            </View>
            <View style={styles.statDivisor} />
            <View style={styles.stat}>
              <Text style={styles.statValor}>{doMes.media != null ? `${doMes.media}%` : '—'}</Text>
              <Text style={styles.statRotulo}>aproveitamento</Text>
            </View>
            <View style={styles.statDivisor} />
            <View style={styles.stat}>
              <Text style={[styles.statValor, doMes.criticos > 0 && { color: '#FFB4AD' }]}>{doMes.criticos}</Text>
              <Text style={styles.statRotulo}>críticos</Text>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.lg }}>
          {(totalPendentes > 0 || semInternet) && (
            <View style={[styles.syncCard, totalPendentes > 0 ? styles.syncCardPendente : null]}>
              <Feather name={totalPendentes > 0 ? 'upload-cloud' : 'wifi-off'} size={18} color={totalPendentes > 0 ? '#B4650E' : colors.gray600} />
              <View style={{ flex: 1 }}>
                <Text style={styles.syncTitulo}>
                  {totalPendentes > 0
                    ? `${totalPendentes} visita(s) aguardando envio`
                    : 'Sem internet no momento'}
                </Text>
                <Text style={styles.syncTexto}>
                  {totalPendentes > 0
                    ? 'Está tudo salvo no celular. Envia sozinho quando a internet voltar.'
                    : 'Pode continuar normalmente — tudo fica salvo no celular.'}
                  {erroEnvio && !semInternet ? `\nÚltimo erro: ${erroEnvio}` : ''}
                </Text>
              </View>
              {totalPendentes > 0 && (
                <TouchableOpacity style={styles.syncBotao} onPress={enviarAgora} disabled={enviando}>
                  {enviando ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.syncBotaoTexto}>Enviar</Text>}
                </TouchableOpacity>
              )}
            </View>
          )}

          {unidade !== UNIDADE_DA_LOJA && (
            <View style={styles.avisoUnidade}>
              <Feather name="info" size={14} color={colors.navy700} />
              <Text style={styles.avisoUnidadeTexto}>
                Nesta unidade a visita fica registrada com PDF, mas os "Não" não viram tarefa (as tarefas automáticas são só da Loja {UNIDADE_DA_LOJA}).
              </Text>
            </View>
          )}

          <View style={styles.setoresTituloLinha}>
            <Text style={[styles.secaoTitulo, { marginTop: 0, marginBottom: 0, flex: 1 }]}>Setores</Text>
            <Text style={styles.setoresContagem}>
              {setoresHoje.length} de {SETORES_VISITA.length} concluídos hoje
            </Text>
          </View>
          <View style={styles.legendaLinha}>
            {[
              { cor: colors.gray400, texto: 'Não visitado' },
              { cor: '#E8A13A', texto: 'Em andamento' },
              { cor: colors.green500, texto: 'Concluído hoje' },
            ].map((l) => (
              <View key={l.texto} style={styles.legendaItem}>
                <View style={[styles.legendaPonto, { backgroundColor: l.cor }]} />
                <Text style={styles.legendaTexto}>{l.texto}</Text>
              </View>
            ))}
          </View>

          {carregando ? (
            <ActivityIndicator color={colors.navy700} style={{ marginTop: spacing.xxl }} />
          ) : (
            <View style={styles.grade}>
              {SETORES_VISITA.map(({ key, nome }) => {
                const visual = VISUAL_SETOR[key];
                const perguntas = perguntasDoSetor(key);
                const total = perguntas.length;
                const criticas = perguntas.filter((p) => p.critico).length;
                const andamento = visitaEmAndamentoLocal(key, unidade);
                const livre = andamento ? andamento.modelo === 'livre' : modeloDoSetor(key, modelo) === 'livre';
                const nApont = andamento && andamento.modelo === 'livre' ? Object.values(andamento.apontamentos).filter((a) => a.texto.trim() || a.fotos.length).length : 0;
                const respondidas = andamento ? perguntas.filter((p) => andamento.respostas[p.id]).length : 0;
                const pct = andamento && total > 0 ? Math.min(1, respondidas / total) : 0;

                // Última finalizada: a mais recente entre nuvem e celular.
                const nuvem = ultimas.get(key);
                const local = pendentesUnidade.find((v) => v.setor === key);
                const ultimaPct: { pct: number | null; em: string; crit: number; apont: number } | null =
                  local && (!nuvem || (local.finalizadaEm ?? '') > (nuvem.finalizadaEm ?? ''))
                    ? { pct: local.resultadoLocal?.aproveitamento ?? null, em: local.finalizadaEm!, crit: local.resultadoLocal?.criticos ?? 0, apont: local.resultadoLocal?.naoConformidades ?? 0 }
                    : nuvem
                    ? { pct: nuvem.aproveitamento, em: nuvem.finalizadaEm!, crit: nuvem.criticosNaoConformes ?? 0, apont: nuvem.naoConformidades ?? 0 }
                    : null;
                const banda = ultimaPct ? (ultimaPct.pct != null ? faixa(ultimaPct.pct) : CHIP_LIVRE) : null;
                const concluidoHoje = !andamento && setoresHoje.some((s) => s.key === key);

                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.tile,
                      key === 'geral' && styles.tileLargo,
                      andamento ? styles.tileAndamento : concluidoHoje ? styles.tileConcluido : null,
                    ]}
                    onPress={() => abrirSetor(key)}
                    disabled={abrindo === key}
                    activeOpacity={0.85}
                  >
                    <View style={styles.tileTopo}>
                      <View style={[styles.tileIcone, { backgroundColor: visual.fundo }]}>
                        <Feather name={visual.icone} size={18} color={visual.cor} />
                      </View>
                      {abrindo === key ? (
                        <ActivityIndicator size="small" color={colors.navy700} />
                      ) : banda && !andamento ? (
                        <View style={[styles.notaChip, { backgroundColor: banda.fundo }]}>
                          <Text style={[styles.notaChipTexto, { color: banda.cor }]}>{textoChip(ultimaPct!.pct, ultimaPct!.apont)}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.tileNome} numberOfLines={1}>{nome}</Text>
                    <Text style={styles.tileMeta}>
                      {livre ? '5 temas · apontamentos livres' : total ? `${total} perguntas${criticas ? ` · ${criticas} críticas` : ''}` : 'Perguntas ao abrir'}
                    </Text>
                    {andamento && andamento.modelo === 'livre' ? (
                      <Text style={[styles.tileStatusAndamento, { marginTop: spacing.sm }]}>
                        Em andamento · {nApont} {nApont === 1 ? 'apontamento' : 'apontamentos'}
                      </Text>
                    ) : andamento ? (
                      <View style={{ marginTop: spacing.sm }}>
                        <View style={styles.barraFundo}>
                          <View style={[styles.barraCheia, { width: `${Math.round(pct * 100)}%` }]} />
                        </View>
                        <Text style={styles.tileStatusAndamento}>
                          Em andamento · {respondidas}/{total}
                        </Text>
                      </View>
                    ) : concluidoHoje ? (
                      <View style={styles.tileStatusConcluidoLinha}>
                        <Feather name="check-circle" size={13} color={colors.green500} />
                        <Text style={styles.tileStatusConcluido}>
                          Concluído hoje
                          {ultimaPct?.crit ? <Text style={{ color: colors.red500 }}> · {ultimaPct.crit} crít.</Text> : null}
                        </Text>
                      </View>
                    ) : ultimaPct ? (
                      <Text style={styles.tileStatus}>
                        Última: {haQuanto(ultimaPct.em)}
                        {ultimaPct.crit ? <Text style={{ color: colors.red500, fontWeight: '700' }}> · {ultimaPct.crit} crít.</Text> : null}
                      </Text>
                    ) : (
                      <Text style={styles.tileStatusVazio}>Não visitado</Text>
                    )}
                    <View style={styles.tileAcaoLinha}>
                      <Text style={styles.tileAcao}>{andamento ? 'Continuar' : concluidoHoje ? 'Visitar de novo' : 'Iniciar visita'}</Text>
                      <Feather name="arrow-right" size={14} color={colors.navy700} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {paraAprovar.length > 0 && (
            <>
              <Text style={styles.secaoTitulo}>Correções para aprovar</Text>
              <View style={styles.listaCard}>
                {paraAprovar.map((t, i) => (
                  <TouchableOpacity key={t.id} style={[styles.linhaFinalizada, i > 0 && styles.linhaDivisor]} onPress={() => setAprovando(t)}>
                    <View style={[styles.linhaIcone, { backgroundColor: '#FFF1DC' }]}>
                      <Feather name="check-circle" size={15} color="#B4650E" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.linhaNome}>{t.titulo.replace('Visita Técnica — ', '')}</Text>
                      <Text style={styles.linhaMeta}>Corrigido por {t.correcaoEnviadaPor ?? '—'}{t.correcaoRodada > 1 ? ` · rodada ${t.correcaoRodada}` : ''}</Text>
                    </View>
                    <Text style={styles.tileAcao}>Avaliar</Text>
                    <Feather name="chevron-right" size={16} color={colors.navy700} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <View style={{ marginTop: spacing.lg }}>
            <ValidadeDocumentosCard unidade={unidade} usuarioNome={usuarioNome} modo="resumo" />
          </View>

          {!carregando && (pendentesUnidade.length > 0 || finalizadas.length > 0) && (
            <>
              <Text style={styles.secaoTitulo}>Visitas finalizadas</Text>
              <View style={styles.listaCard}>
                {pendentesUnidade.map((v, i) => {
                  const visual = VISUAL_SETOR[v.setor];
                  const pctLocal = v.resultadoLocal?.aproveitamento ?? null;
                  const banda = v.modelo === 'livre' || pctLocal == null ? CHIP_LIVRE : faixa(pctLocal);
                  return (
                    <View key={v.id} style={[styles.linhaFinalizada, i > 0 && styles.linhaDivisor]}>
                      <View style={[styles.linhaIcone, { backgroundColor: visual.fundo }]}>
                        <Feather name={visual.icone} size={15} color={visual.cor} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.linhaNome}>{nomeDoSetorVisita(v.setor)}</Text>
                        <Text style={[styles.linhaMeta, { color: '#B4650E', fontWeight: '700' }]}>Aguardando internet para enviar</Text>
                      </View>
                      <View style={[styles.notaChip, { backgroundColor: banda.fundo, marginRight: spacing.sm }]}>
                        <Text style={[styles.notaChipTexto, { color: banda.cor }]}>
                          {v.modelo === 'livre' ? textoChip(null, v.resultadoLocal?.naoConformidades ?? 0) : `${pctLocal ?? 0}%`}
                        </Text>
                      </View>
                      <View style={[styles.btnShare, { backgroundColor: colors.gray100 }]}>
                        <Feather name="clock" size={16} color={colors.gray600} />
                      </View>
                    </View>
                  );
                })}
                {finalizadasPorDia.map((g, gi) => {
                  const setoresDoDia = visitasDoDiaPorSetor(g.visitas).length;
                  return (
                    <View key={g.chave}>
                      <View style={[styles.diaCabecalho, (gi > 0 || pendentesUnidade.length > 0) && styles.linhaDivisor]}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.diaTitulo}>{g.rotulo}</Text>
                          <Text style={styles.linhaMeta}>{setoresDoDia} {setoresDoDia === 1 ? 'setor' : 'setores'}</Text>
                        </View>
                        {setoresDoDia > 0 && (
                          <TouchableOpacity
                            style={styles.btnPdfDia}
                            onPress={() => compartilharDia(g.chave, g.visitas)}
                            disabled={compartilhandoDia === g.chave}
                          >
                            {compartilhandoDia === g.chave ? (
                              <ActivityIndicator color={colors.white} size="small" />
                            ) : (
                              <>
                                <Feather name="printer" size={14} color={colors.white} />
                                <Text style={styles.btnPdfDiaTexto}>PDF da visita</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                      {g.visitas.map((v) => {
                        const banda = v.aproveitamento != null ? faixa(v.aproveitamento) : CHIP_LIVRE;
                        const visual = VISUAL_SETOR[v.setor];
                        return (
                          <View key={v.id} style={[styles.linhaFinalizada, styles.linhaDivisor]}>
                            <View style={[styles.linhaIcone, { backgroundColor: visual.fundo }]}>
                              <Feather name={visual.icone} size={15} color={visual.cor} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.linhaNome}>{nomeDoSetorVisita(v.setor)}</Text>
                              <Text style={styles.linhaMeta} numberOfLines={1}>
                                {v.finalizadaEm ? dataHora(v.finalizadaEm) : '—'} · {v.veterinarioNome}
                              </Text>
                            </View>
                            <View style={[styles.notaChip, { backgroundColor: banda.fundo, marginRight: spacing.sm }]}>
                              <Text style={[styles.notaChipTexto, { color: banda.cor }]}>{textoChip(v.aproveitamento, v.naoConformidades ?? 0)}</Text>
                            </View>
                            {temLinkLoja(v) && (
                              <TouchableOpacity style={styles.btnShare} onPress={() => setQrVisita(v)}>
                                <Feather name="maximize" size={16} color={colors.white} />
                              </TouchableOpacity>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            </>
          )}

          <Text style={styles.secaoTitulo}>Mais opções</Text>
          <TouchableOpacity style={styles.comoFunciona} onPress={() => setMostrarComoFunciona((v) => !v)} activeOpacity={0.8}>
            <Feather name="info" size={15} color={colors.navy700} />
            <Text style={styles.comoFuncionaTitulo}>Como funciona</Text>
            <Feather name={mostrarComoFunciona ? 'chevron-up' : 'chevron-down'} size={16} color={colors.gray600} />
          </TouchableOpacity>
          {mostrarComoFunciona && (
            <View style={styles.passos}>
              {[
                { icone: 'grid' as const, texto: 'Escolha o setor; as perguntas ficam em gavetas por assunto (Temperatura, Câmara fria…).' },
                { icone: 'alert-triangle' as const, texto: 'Responda Sim (conforme), Não ou N/A. Itens CRÍTICO e com 📷 pedem atenção e foto.' },
                { icone: 'wifi-off' as const, texto: 'Sem sinal na câmara? Pode continuar: tudo fica salvo e é enviado depois.' },
                { icone: 'send' as const, texto: 'Finalize cada setor (no modelo livre, com a sua nota de 0 a 100) e, no fim, toque em "Finalizar visita e gerar PDF": sai um arquivo só, um setor por folha. Cada "Não" vira tarefa do encarregado.' },
              ].map((p, i) => (
                <View key={i} style={styles.passo}>
                  <View style={styles.passoIcone}>
                    <Feather name={p.icone} size={14} color={colors.navy700} />
                  </View>
                  <Text style={styles.passoTexto}>{p.texto}</Text>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity style={styles.comoFunciona} onPress={() => setMostrarAjustes((v) => !v)} activeOpacity={0.8}>
            <Feather name="sliders" size={15} color={colors.navy700} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.comoFuncionaTitulo, { flex: 0 }]}>Modelo do checklist</Text>
              <Text style={styles.modeloSub}>{modelo === 'livre' ? 'Apontamentos livres' : 'Perguntas com nota'} · toque para trocar</Text>
            </View>
            <Feather name={mostrarAjustes ? 'chevron-up' : 'chevron-down'} size={16} color={colors.gray600} />
          </TouchableOpacity>
          {mostrarAjustes && (
            <View style={{ marginTop: 6 }}>
              <View style={styles.modeloLinha}>
                {([
                  { m: 'livre' as ModeloVisita, titulo: 'Apontamentos livres', sub: '5 temas · texto e fotos · nota final do veterinário' },
                  { m: 'perguntas' as ModeloVisita, titulo: 'Perguntas com nota', sub: 'Sim / Não / N/A · aproveitamento %' },
                ]).map((o) => (
                  <TouchableOpacity key={o.m} style={[styles.modeloOpcao, modelo === o.m && styles.modeloOpcaoAtiva]} onPress={() => escolherModelo(o.m)} activeOpacity={0.85}>
                    <Feather name={modelo === o.m ? 'check-circle' : 'circle'} size={15} color={modelo === o.m ? colors.navy700 : colors.gray600} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modeloTitulo, modelo === o.m && { color: colors.navy900 }]}>{o.titulo}</Text>
                      <Text style={styles.modeloSub}>{o.sub}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.modeloNota}>Geral e Documentos continua sempre com as perguntas.</Text>
            </View>
          )}
        </View>
      </ScrollView>
      {!carregando && (setoresHoje.length > 0 || setoresEmAndamento.length > 0) && (
        <View style={[styles.barraHoje, { paddingBottom: spacing.lg + FOLGA_BARRA_SISTEMA }]}>
          <View style={styles.barraHojeTopo}>
            <Text style={styles.barraHojeTitulo}>
              Visita de hoje · {setoresHoje.length}/{SETORES_VISITA.length} setores
            </Text>
            {setoresEmAndamento.length > 0 && (
              <Text style={styles.barraHojeAndamento} numberOfLines={1}>
                {setoresEmAndamento.length} em andamento
              </Text>
            )}
          </View>
          <View style={styles.barraFundo}>
            <View style={[styles.barraCheiaVerde, { width: `${Math.round((setoresHoje.length / SETORES_VISITA.length) * 100)}%` }]} />
          </View>
          <TouchableOpacity
            style={[styles.btnFinal, !setoresHoje.length && { opacity: 0.5 }]}
            onPress={finalizarVisitaLoja}
            disabled={!setoresHoje.length || compartilhandoDia === hojeChave}
          >
            {compartilhandoDia === hojeChave ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Feather name="printer" size={16} color={colors.white} />
                <Text style={styles.btnFinalTexto}>
                  {setoresHoje.length ? 'Finalizar visita e gerar PDF' : 'Finalize um setor para gerar o PDF'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

// =============================================================================
// 3. Preenchimento da visita de um setor (perguntas em gavetas).
// =============================================================================
function FormularioVisita({ visitaId, onVoltar }: { visitaId: string; onVoltar: () => void }) {
  const modeloVisita = visitaLocal(visitaId)?.modelo;
  if (modeloVisita === 'livre') return <FormularioLivre visitaId={visitaId} onVoltar={onVoltar} />;
  return <FormularioPerguntas visitaId={visitaId} onVoltar={onVoltar} />;
}

function FormularioPerguntas({ visitaId, onVoltar }: { visitaId: string; onVoltar: () => void }) {
  useOffline();
  const teclado = useTeclado();
  const visita = visitaLocal(visitaId);
  const setor = visita?.setor ?? 'geral';
  const perguntas = useMemo(() => perguntasDoSetor(setor), [setor]);

  const [justificativas, setJustificativas] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    Object.values(visita?.respostas ?? {}).forEach((r) => {
      if (r.justificativa) m[r.perguntaId] = r.justificativa;
    });
    return m;
  });
  const [consideracoes, setConsideracoes] = useState(visita?.consideracoes ?? '');
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [passos, setPassos] = useState<number | null>(visita?.passos ?? null);

  // Gavetas: começa com a primeira subcategoria que ainda tem pergunta sem
  // resposta aberta; o resto fechado.
  const grupos = useMemo(() => {
    const lista: { nome: string; perguntas: { p: VisitaPergunta; numero: number }[] }[] = [];
    perguntas.forEach((p, i) => {
      const nome = p.grupo || 'Outros';
      let g = lista.find((x) => x.nome === nome);
      if (!g) {
        g = { nome, perguntas: [] };
        lista.push(g);
      }
      g.perguntas.push({ p, numero: i + 1 });
    });
    return lista;
  }, [perguntas]);
  const [abertos, setAbertos] = useState<Set<string>>(() => {
    const primeiro = grupos.find((g) => g.perguntas.some(({ p }) => !visita?.respostas[p.id]));
    return new Set(primeiro ? [primeiro.nome] : []);
  });
  // Posição de cada gaveta na rolagem — pra levar direto à próxima gaveta
  // ou à primeira pendência.
  const posicaoGrupo = React.useRef<Record<string, number>>({});

  // Pedômetro (passos da visita), guardado junto da visita no celular.
  useEffect(() => {
    let inscricao: { remove: () => void } | null = null;
    const base = visita?.passos ?? 0;
    (async () => {
      try {
        if (!(await Pedometer.isAvailableAsync())) return;
        if (Platform.OS === 'ios') {
          const permissao = await Pedometer.requestPermissionsAsync();
          if (!permissao.granted) return;
        }
        setPassos(base);
        inscricao = Pedometer.watchStepCount((r) => {
          setPassos(base + r.steps);
          passosLocal(visitaId, base + r.steps);
        });
      } catch {
        // sem sensor/permissão — segue sem contar passos
      }
    })();
    return () => inscricao?.remove();
  }, [visitaId]);

  if (!visita) {
    return (
      <View style={[styles.flex, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.explicacao}>Visita não encontrada.</Text>
        <TouchableOpacity onPress={onVoltar}>
          <Text style={styles.voltar}>‹ Voltar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const respostas = visita.respostas;
  const visual = VISUAL_SETOR[setor];

  function alternarGrupo(nome: string) {
    setAbertos((prev) => {
      const n = new Set(prev);
      if (n.has(nome)) n.delete(nome);
      else n.add(nome);
      return n;
    });
  }

  function rolarParaGrupo(nome: string) {
    setTimeout(() => {
      const y = posicaoGrupo.current[nome];
      if (y != null) teclado.scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
    }, 180);
  }

  function responder(p: VisitaPergunta, valor: RespostaVisita) {
    responderLocal(visitaId, p, valor);
    sincronizarEmBreve();
    // Gaveta completa (sem "Não" pendente de observação/foto): fecha e abre a
    // próxima que ainda tem pergunta sem resposta.
    if (valor === 'nao') return;
    const atuais = visitaLocal(visitaId)?.respostas ?? {};
    const idx = grupos.findIndex((g) => g.perguntas.some(({ p: q }) => q.id === p.id));
    if (idx < 0) return;
    const g = grupos[idx];
    if (!g.perguntas.every(({ p: q }) => !pendenciaDa(q, atuais[q.id]))) return;
    const prox = [...grupos.slice(idx + 1), ...grupos.slice(0, idx)].find((x) => x.perguntas.some(({ p: q }) => !atuais[q.id]));
    setAbertos((prev) => {
      const n = new Set(prev);
      n.delete(g.nome);
      if (prox) n.add(prox.nome);
      return n;
    });
    if (prox) rolarParaGrupo(prox.nome);
  }

  // Abre a gaveta da primeira pergunta com pendência e rola até ela.
  function irParaPendente() {
    const g = grupos.find((x) => x.perguntas.some(({ p }) => pendenciaDa(p, respostas[p.id])));
    if (!g) return;
    setAbertos((prev) => new Set(prev).add(g.nome));
    rolarParaGrupo(g.nome);
  }

  function salvarJustificativa(p: VisitaPergunta) {
    justificarLocal(visitaId, p, (justificativas[p.id] ?? '').trim());
    sincronizarEmBreve();
  }

  function escolherFoto(p: VisitaPergunta) {
    Alert.alert('Foto', 'Como você quer anexar a foto?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Tirar foto agora', onPress: () => capturarFoto(p, 'camera') },
      { text: 'Escolher da galeria', onPress: () => capturarFoto(p, 'galeria') },
    ]);
  }

  async function capturarFoto(p: VisitaPergunta, origem: 'camera' | 'galeria') {
    let uri: string | null = null;
    if (origem === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Sem permissão', 'Libere o acesso à câmera nas configurações do celular.');
      const r = await ImagePicker.launchCameraAsync({ quality: 0.6 });
      if (!r.canceled && r.assets?.[0]) uri = r.assets[0].uri;
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Sem permissão', 'Libere o acesso às fotos nas configurações do celular.');
      const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (!r.canceled && r.assets?.[0]) uri = r.assets[0].uri;
    }
    if (!uri) return;
    setOcupadoId(p.id);
    try {
      await adicionarFotoLocal(visitaId, p, uri);
      sincronizarEmBreve();
    } finally {
      setOcupadoId(null);
    }
  }

  // Pendências que impedem de finalizar.
  function pendenciaDa(p: VisitaPergunta, r: RespostaLocal | undefined): 'sem_resposta' | 'sem_obs' | 'sem_foto' | null {
    if (!r) return 'sem_resposta';
    if (r.resposta === 'nao' && !(justificativas[p.id] ?? r.justificativa ?? '').trim()) return 'sem_obs';
    if (p.fotoObrigatoria && r.resposta !== 'na' && r.fotos.length === 0) return 'sem_foto';
    return null;
  }
  let semResposta = 0;
  let semObs = 0;
  let semFoto = 0;
  perguntas.forEach((p) => {
    const pend = pendenciaDa(p, respostas[p.id]);
    if (pend === 'sem_resposta') semResposta++;
    if (pend === 'sem_obs') semObs++;
    if (pend === 'sem_foto') semFoto++;
  });
  const totalRespondidas = perguntas.length - semResposta;
  const completa = perguntas.length > 0 && semResposta === 0 && semObs === 0 && semFoto === 0;
  // Dá pra finalizar sem terminar (pelo menos 1 resposta): o que ficou sem
  // resposta vira "Não avaliada" (fora da nota) — ver finalizar().
  const podeFinalizar = totalRespondidas > 0;

  function textoBotao(): string {
    if (finalizando) return 'Finalizando…';
    if (completa) return 'Finalizar visita';
    const faltas: string[] = [];
    if (semResposta) faltas.push(`${semResposta} sem resposta`);
    if (semObs) faltas.push(`${semObs} sem observação`);
    if (semFoto) faltas.push(`${semFoto} sem foto`);
    return totalRespondidas ? `Finalizar · faltam ${faltas.join(', ')}` : 'Responda ao menos uma pergunta';
  }

  function finalizar() {
    if (!podeFinalizar || !visita) return;
    if (!acompanhanteOk(visitaId)) return;
    if (!completa) {
      const linhas: string[] = [];
      if (semResposta) linhas.push(`• ${semResposta} pergunta(s) sem resposta — ficam como "Não avaliada" e não contam na nota.`);
      if (semObs) linhas.push(`• ${semObs} "Não" sem observação.`);
      if (semFoto) linhas.push(`• ${semFoto} foto(s) obrigatória(s) faltando.`);
      Alert.alert('A visita ainda não está completa', linhas.join('\n') + '\n\nDeseja finalizar mesmo assim?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ir para a pendência', onPress: irParaPendente },
        { text: 'Finalizar assim', style: 'destructive', onPress: () => confirmarFinalizacao() },
      ]);
      return;
    }
    confirmarFinalizacao();
  }

  function confirmarFinalizacao() {
    if (!visita) return;
    Alert.alert(
      'Finalizar visita',
      `Finalizar a visita de ${nomeDoSetorVisita(setor)} (Loja ${visita.unidade})?` +
        (visita.unidade === UNIDADE_DA_LOJA ? ` As não conformidades vão virar tarefa para ${ehSetorDaGerencia(setor) ? 'a Gerência' : 'o encarregado do setor'}.` : ''),
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Finalizar',
          onPress: async () => {
            setFinalizando(true);
            // Garante que o que está digitado foi salvo antes de fechar.
            perguntas.forEach((p) => {
              if (respostas[p.id]?.resposta === 'nao') justificarLocal(visitaId, p, (justificativas[p.id] ?? '').trim());
            });
            consideracoesLocal(visitaId, consideracoes.trim());
            await finalizarLocal(visitaId, perguntas);
            const local = visitaLocal(visitaId);
            const resumo =
              `Aproveitamento: ${local?.resultadoLocal?.aproveitamento ?? 0}%.\n` +
              (local?.resultadoLocal?.naoConformidades
                ? `${local.resultadoLocal.naoConformidades} não conformidade(s)` +
                  (local.resultadoLocal.criticos ? `, ${local.resultadoLocal.criticos} crítica(s)` : '') +
                  '.'
                : 'Nenhuma não conformidade encontrada. 🎉') +
              (local?.resultadoLocal?.naoAvaliadas ? `\n${local.resultadoLocal.naoAvaliadas} pergunta(s) não avaliada(s).` : '');

            await sincronizar().catch(() => {});
            const enviada = visitaLocal(visitaId)?.resultadoNuvem;
            // O PDF não sai por setor: no fim da avaliação da loja, o botão
            // "Finalizar visita e gerar PDF" do painel junta todos os setores
            // num arquivo só, cada setor na sua folha.
            Alert.alert(
              `${nomeDoSetorVisita(setor)} concluído`,
              resumo +
                (enviada ? '' : '\n\nSem internet agora: fica salvo no celular e é enviado sozinho quando o sinal voltar.') +
                '\n\nSiga para o próximo setor. Ao terminar a loja, toque em "Finalizar visita e gerar PDF" no painel.',
              [{ text: 'OK', onPress: onVoltar }]
            );
          },
        },
      ]
    );
  }

  return (
    <AreaTeclado style={styles.flex}>
      <View style={styles.formHeader}>
        <TouchableOpacity onPress={onVoltar} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.formVoltar}>
          <Feather name="chevron-left" size={20} color={colors.navy700} />
        </TouchableOpacity>
        <View style={[styles.tileIcone, { backgroundColor: visual.fundo, width: 36, height: 36 }]}>
          <Feather name={visual.icone} size={17} color={visual.cor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.formTitulo}>{nomeDoSetorVisita(setor)}</Text>
          <Text style={styles.formSub}>
            Loja {visita.unidade} · {totalRespondidas}/{perguntas.length} respondidas{passos !== null ? ` · 🚶 ${passos}` : ''}
          </Text>
        </View>
      </View>
      <View style={styles.barraProgressoForm}>
        <View
          style={[styles.barraProgressoFormCheia, { width: `${perguntas.length ? Math.round((totalRespondidas / perguntas.length) * 100) : 0}%` }]}
        />
      </View>

      <ScrollView
        ref={teclado.scrollRef}
        style={styles.flex}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130 + FOLGA_BARRA_SISTEMA + teclado.espacoExtra }}
        keyboardShouldPersistTaps="handled"
      >
        {setor === 'geral' && (
          <ValidadeDocumentosCard unidade={visita.unidade} usuarioNome={visita.veterinarioNome} modo="editar" />
        )}
        {grupos.map((g) => {
          const aberto = abertos.has(g.nome);
          const respondidasG = g.perguntas.filter(({ p }) => respostas[p.id]).length;
          const completo = respondidasG === g.perguntas.length && g.perguntas.every(({ p }) => !pendenciaDa(p, respostas[p.id]));
          const temNao = g.perguntas.some(({ p }) => respostas[p.id]?.resposta === 'nao');
          const temPendenciaIniciada = g.perguntas.some(({ p }) => {
            const pend = pendenciaDa(p, respostas[p.id]);
            return pend === 'sem_obs' || pend === 'sem_foto';
          });
          return (
            <View
              key={g.nome}
              style={styles.gaveta}
              onLayout={(e) => {
                posicaoGrupo.current[g.nome] = e.nativeEvent.layout.y;
              }}
            >
              <TouchableOpacity style={styles.gavetaCabecalho} onPress={() => alternarGrupo(g.nome)} activeOpacity={0.8}>
                <View style={[styles.gavetaStatus, completo ? styles.gavetaStatusOk : temPendenciaIniciada ? styles.gavetaStatusAlerta : null]}>
                  {completo ? (
                    <Feather name="check" size={13} color={colors.white} />
                  ) : temPendenciaIniciada ? (
                    <Feather name="alert-circle" size={13} color={colors.white} />
                  ) : (
                    <Text style={styles.gavetaStatusTexto}>{g.perguntas.length - respondidasG}</Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gavetaTitulo}>{g.nome}</Text>
                  <Text style={styles.gavetaSub}>
                    {respondidasG}/{g.perguntas.length} respondidas
                    {temNao ? <Text style={{ color: colors.red500, fontWeight: '700' }}> · tem "Não"</Text> : null}
                  </Text>
                </View>
                <Feather name={aberto ? 'chevron-up' : 'chevron-down'} size={18} color={colors.gray600} />
              </TouchableOpacity>

              {aberto &&
                g.perguntas.map(({ p, numero }) => {
                  const r = respostas[p.id];
                  const pend = r ? pendenciaDa(p, r) : null;
                  const fotos = r?.fotos ?? [];
                  const mostrarFoto = !!r && r.resposta !== 'na' && (p.fotoObrigatoria || r.resposta === 'nao');
                  return (
                    <View key={p.id} style={[styles.perguntaCard, pend && styles.perguntaPendente]}>
                      <View style={styles.tagsLinha}>
                        {p.critico && <Text style={styles.tagCritico}>CRÍTICO</Text>}
                        {p.fotoObrigatoria && <Text style={styles.tagFoto}>📷 foto obrigatória</Text>}
                      </View>
                      <Text style={styles.perguntaTexto}>{numero}. {p.texto}</Text>
                      {p.comoVerificar ? <Text style={styles.dica}>🔎 {p.comoVerificar}</Text> : null}
                      {p.baseManual ? <Text style={styles.base}>Base: {p.baseManual}</Text> : null}

                      <View style={styles.chipsWrap}>
                        {(['sim', 'nao', 'na'] as RespostaVisita[]).map((valor) => (
                          <TouchableOpacity
                            key={valor}
                            style={[
                              styles.chip,
                              r?.resposta === valor && (valor === 'nao' ? styles.chipNao : valor === 'na' ? styles.chipNa : styles.chipSim),
                            ]}
                            onPress={() => responder(p, valor)}
                          >
                            <Text style={[styles.chipTexto, r?.resposta === valor && styles.chipTextoAtivo]}>
                              {valor === 'sim' ? 'Sim' : valor === 'nao' ? 'Não' : 'N/A'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {r?.resposta === 'nao' && (
                        <View style={styles.caixaExtra}>
                          <Text style={styles.label}>Observação (obrigatória)</Text>
                          <TextInput
                            style={[styles.input, !(justificativas[p.id] ?? '').trim() && styles.inputErro]}
                            placeholder="Descreva o que foi encontrado"
                            value={justificativas[p.id] ?? ''}
                            onChangeText={(t) => setJustificativas((prev) => ({ ...prev, [p.id]: t }))}
                            onBlur={() => salvarJustificativa(p)}
                            multiline
                          />
                        </View>
                      )}

                      {mostrarFoto && (
                        <View style={r?.resposta === 'nao' ? { marginTop: spacing.md } : styles.caixaExtra}>
                          <Text style={styles.label}>
                            Fotos {p.fotoObrigatoria ? '(obrigatória)' : '(opcional)'} · {fotos.length}/{MAX_FOTOS}
                          </Text>
                          <View style={styles.fotosGrade}>
                            {fotos.map((f) => (
                              <View key={f.id} style={styles.fotoItem}>
                                <Image source={{ uri: (f.local ?? f.url) as string }} style={styles.foto} />
                                <TouchableOpacity
                                  style={styles.fotoRemover}
                                  onPress={() =>
                                    Alert.alert('Remover foto?', '', [
                                      { text: 'Cancelar', style: 'cancel' },
                                      { text: 'Remover', style: 'destructive', onPress: () => removerFotoLocal(visitaId, p, f.id) },
                                    ])
                                  }
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  <Feather name="x" size={12} color={colors.white} />
                                </TouchableOpacity>
                                {f.local ? <View style={styles.fotoNuvem}><Feather name="upload-cloud" size={10} color={colors.white} /></View> : null}
                              </View>
                            ))}
                            {fotos.length < MAX_FOTOS &&
                              (ocupadoId === p.id ? (
                                <View style={[styles.fotoAdd, { borderStyle: 'solid' }]}>
                                  <ActivityIndicator color={colors.navy700} />
                                </View>
                              ) : (
                                <TouchableOpacity
                                  style={[styles.fotoAdd, p.fotoObrigatoria && fotos.length === 0 && { borderColor: colors.red500 }]}
                                  onPress={() => escolherFoto(p)}
                                >
                                  <Feather name="camera" size={18} color={p.fotoObrigatoria && fotos.length === 0 ? colors.red500 : colors.navy700} />
                                  <Text style={[styles.fotoAddTexto, p.fotoObrigatoria && fotos.length === 0 && { color: colors.red500 }]}>
                                    {fotos.length ? '+ foto' : 'Foto'}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                          </View>
                          {fotos.some((f) => f.local) ? <Text style={styles.fotoPendente}>☁ salvas no celular · enviam quando tiver internet</Text> : null}
                        </View>
                      )}
                    </View>
                  );
                })}
            </View>
          );
        })}

        <View style={styles.consideracoesCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
            <Feather name="edit-3" size={16} color={colors.navy700} />
            <Text style={styles.consideracoesTitulo}>Considerações finais</Text>
            <Text style={styles.opcional}>opcional</Text>
          </View>
          <TextInput
            style={[styles.input, { minHeight: 96 }]}
            placeholder="Observações gerais da visita, orientações passadas à equipe, prazos combinados…"
            value={consideracoes}
            onChangeText={setConsideracoes}
            onFocus={teclado.focarNoFim}
            onBlur={() => {
              consideracoesLocal(visitaId, consideracoes.trim());
              sincronizarEmBreve();
            }}
            multiline
          />
        </View>
        <CardAcompanhante visitaId={visitaId} setor={setor} />
      </ScrollView>

      <View style={[styles.rodape, { paddingBottom: spacing.lg + FOLGA_BARRA_SISTEMA }, teclado.aberto && { display: 'none' }]}>
        <TouchableOpacity
          style={[styles.btnFinalizar, (!podeFinalizar || finalizando) && styles.btnFinalizarDesabilitado]}
          onPress={finalizar}
          disabled={!podeFinalizar || finalizando}
        >
          {finalizando ? <ActivityIndicator color={colors.white} size="small" style={{ marginRight: 8 }} /> : null}
          <Text
            style={[styles.btnFinalizarTexto, !podeFinalizar && { color: colors.gray600 }, podeFinalizar && !completa && { fontSize: 12.5 }]}
            numberOfLines={1}
          >
            {textoBotao()}
          </Text>
        </TouchableOpacity>
      </View>
    </AreaTeclado>
  );
}

// Modelo livre: 5 temas iguais pra todos os setores; em cada tema o
// veterinário registra quantos apontamentos quiser (texto + fotos). Sem
// nota. Tudo salvo no celular primeiro, como no modelo de perguntas.
function FormularioLivre({ visitaId, onVoltar }: { visitaId: string; onVoltar: () => void }) {
  useOffline();
  const teclado = useTeclado();
  const visita = visitaLocal(visitaId);
  const setor = visita?.setor ?? 'acougue';
  const [textos, setTextos] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    Object.values(visita?.apontamentos ?? {}).forEach((a) => (m[a.id] = a.texto));
    return m;
  });
  const [consideracoes, setConsideracoes] = useState(visita?.consideracoes ?? '');
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [passos, setPassos] = useState<number | null>(visita?.passos ?? null);
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set([TEMAS_LIVRE[0].nome]));
  const [focar, setFocar] = useState<string | null>(null);

  useEffect(() => {
    let inscricao: { remove: () => void } | null = null;
    const base = visita?.passos ?? 0;
    (async () => {
      try {
        if (!(await Pedometer.isAvailableAsync())) return;
        if (Platform.OS === 'ios') {
          const permissao = await Pedometer.requestPermissionsAsync();
          if (!permissao.granted) return;
        }
        setPassos(base);
        inscricao = Pedometer.watchStepCount((r) => {
          setPassos(base + r.steps);
          passosLocal(visitaId, base + r.steps);
        });
      } catch {
        // sem sensor/permissão — segue sem contar passos
      }
    })();
    return () => inscricao?.remove();
  }, [visitaId]);

  if (!visita) {
    return (
      <View style={[styles.flex, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.explicacao}>Visita não encontrada.</Text>
        <TouchableOpacity onPress={onVoltar}>
          <Text style={styles.voltar}>‹ Voltar</Text>
        </TouchableOpacity>
      </View>
    );
  }
  const visual = VISUAL_SETOR[setor];
  const todos = apontamentosDaVisita(visitaId);
  const preenchidos = todos.filter((a) => (textos[a.id] ?? a.texto).trim() || a.fotos.length);
  const semTexto = todos.filter((a) => a.fotos.length && !(textos[a.id] ?? a.texto).trim()).length;

  function alternar(tema: string) {
    setAbertos((prev) => {
      const n = new Set(prev);
      if (n.has(tema)) n.delete(tema);
      else n.add(tema);
      return n;
    });
  }

  function adicionar(tema: string) {
    const id = novoApontamento(visitaId, tema);
    if (!id) return;
    setTextos((prev) => ({ ...prev, [id]: '' }));
    setAbertos((prev) => new Set(prev).add(tema));
    setFocar(id);
  }

  function salvarTexto(id: string) {
    textoApontamento(visitaId, id, (textos[id] ?? '').trim());
    sincronizarEmBreve();
  }

  function remover(id: string) {
    Alert.alert('Apagar apontamento?', 'O texto e as fotos deste apontamento serão apagados.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          removerApontamento(visitaId, id);
          sincronizarEmBreve();
        },
      },
    ]);
  }

  function escolherFoto(id: string) {
    Alert.alert('Foto', 'Como você quer anexar a foto?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Tirar foto agora', onPress: () => capturarFoto(id, 'camera') },
      { text: 'Escolher da galeria', onPress: () => capturarFoto(id, 'galeria') },
    ]);
  }

  async function capturarFoto(id: string, origem: 'camera' | 'galeria') {
    let uri: string | null = null;
    if (origem === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Sem permissão', 'Libere o acesso à câmera nas configurações do celular.');
      const r = await ImagePicker.launchCameraAsync({ quality: 0.6 });
      if (!r.canceled && r.assets?.[0]) uri = r.assets[0].uri;
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Sem permissão', 'Libere o acesso às fotos nas configurações do celular.');
      const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (!r.canceled && r.assets?.[0]) uri = r.assets[0].uri;
    }
    if (!uri) return;
    // Garante o texto digitado antes de mudar o apontamento.
    textoApontamento(visitaId, id, (textos[id] ?? '').trim());
    setOcupadoId(id);
    try {
      await adicionarFotoApontamento(visitaId, id, uri);
      sincronizarEmBreve();
    } finally {
      setOcupadoId(null);
    }
  }

  function finalizar() {
    if (!visita) return;
    const nota = visitaLocal(visitaId)?.notaLivre;
    if (nota == null) {
      Alert.alert('Falta a nota do setor', 'Dê a nota final do setor (0 a 100) no card "Nota final do setor", no fim da tela.');
      return;
    }
    if (!acompanhanteOk(visitaId)) return;
    const n = preenchidos.length;
    Alert.alert(
      `Finalizar ${nomeDoSetorVisita(setor)}`,
      `Nota final: ${nota} · ${faixaNotaLivre(nota).texto}\n` +
      (n
        ? `${n} apontamento(s) registrado(s).`
        : 'Nenhum apontamento registrado — o setor fica como "sem apontamentos".') +
        (semTexto ? `\n${semTexto} apontamento(s) só com foto, sem texto.` : '') +
        (n && visita.unidade === UNIDADE_DA_LOJA ? `\n\nOs apontamentos vão virar uma tarefa para ${ehSetorDaGerencia(setor) ? 'a Gerência' : 'o encarregado do setor'}.` : ''),
      [
        { text: 'Continuar', style: 'cancel' },
        {
          text: 'Finalizar',
          onPress: async () => {
            setFinalizando(true);
            todos.forEach((a) => textoApontamento(visitaId, a.id, (textos[a.id] ?? a.texto).trim()));
            consideracoesLocal(visitaId, consideracoes.trim());
            await finalizarLocal(visitaId, []);
            await sincronizar().catch(() => {});
            const enviada = visitaLocal(visitaId)?.resultadoNuvem;
            Alert.alert(
              `${nomeDoSetorVisita(setor)} concluído`,
              (n ? `${n} apontamento(s).` : 'Sem apontamentos. 🎉') +
                (enviada ? '' : '\n\nSem internet agora: fica salvo no celular e é enviado sozinho quando o sinal voltar.') +
                '\n\nSiga para o próximo setor. Ao terminar a loja, toque em "Finalizar visita e gerar PDF" no painel.',
              [{ text: 'OK', onPress: onVoltar }]
            );
          },
        },
      ]
    );
  }

  return (
    <AreaTeclado style={styles.flex}>
      <View style={styles.formHeader}>
        <TouchableOpacity onPress={onVoltar} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.formVoltar}>
          <Feather name="chevron-left" size={20} color={colors.navy700} />
        </TouchableOpacity>
        <View style={[styles.tileIcone, { backgroundColor: visual.fundo, width: 36, height: 36 }]}>
          <Feather name={visual.icone} size={17} color={visual.cor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.formTitulo}>{nomeDoSetorVisita(setor)}</Text>
          <Text style={styles.formSub}>
            Loja {visita.unidade} · {preenchidos.length} {preenchidos.length === 1 ? 'apontamento' : 'apontamentos'}
            {passos !== null ? ` · 🚶 ${passos}` : ''}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={teclado.scrollRef}
        style={styles.flex}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130 + FOLGA_BARRA_SISTEMA + teclado.espacoExtra }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.livreExplica}>
          Registre o que encontrou em cada tema: escreva o ponto e anexe fotos. Tema sem apontamento fica como OK.
        </Text>
        {TEMAS_LIVRE.map((t) => {
          const lista = todos.filter((a) => a.tema === t.nome);
          const qtd = lista.filter((a) => (textos[a.id] ?? a.texto).trim() || a.fotos.length).length;
          const aberto = abertos.has(t.nome);
          return (
            <View key={t.nome} style={styles.gaveta}>
              <TouchableOpacity style={styles.gavetaCabecalho} onPress={() => alternar(t.nome)} activeOpacity={0.8}>
                <View style={[styles.gavetaStatus, qtd ? styles.gavetaStatusAlerta : null]}>
                  <Text style={[styles.gavetaStatusTexto, qtd ? { color: colors.white } : null]}>{qtd}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gavetaTitulo}>{t.nome}</Text>
                  <Text style={styles.gavetaSub}>{qtd ? `${qtd} ${qtd === 1 ? 'apontamento' : 'apontamentos'}` : t.dica}</Text>
                </View>
                <Feather name={aberto ? 'chevron-up' : 'chevron-down'} size={18} color={colors.gray600} />
              </TouchableOpacity>

              {aberto && (
                <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                  {lista.map((a, i) => (
                    <View key={a.id} style={styles.perguntaCard}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
                        <Text style={[styles.label, { flex: 1, marginBottom: 0 }]}>Apontamento {i + 1}</Text>
                        <TouchableOpacity onPress={() => remover(a.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <Feather name="trash-2" size={16} color={colors.red500} />
                        </TouchableOpacity>
                      </View>
                      <TextInput
                        style={styles.input}
                        placeholder="Descreva o ponto identificado"
                        value={textos[a.id] ?? a.texto}
                        onChangeText={(v) => setTextos((prev) => ({ ...prev, [a.id]: v }))}
                        onBlur={() => salvarTexto(a.id)}
                        autoFocus={focar === a.id}
                        multiline
                      />
                      <View style={[styles.fotosGrade, { marginTop: spacing.sm }]}>
                        {a.fotos.map((f) => (
                          <View key={f.id} style={styles.fotoItem}>
                            <Image source={{ uri: (f.local ?? f.url) as string }} style={styles.foto} />
                            <TouchableOpacity
                              style={styles.fotoRemover}
                              onPress={() =>
                                Alert.alert('Remover foto?', '', [
                                  { text: 'Cancelar', style: 'cancel' },
                                  { text: 'Remover', style: 'destructive', onPress: () => removerFotoApontamento(visitaId, a.id, f.id) },
                                ])
                              }
                              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            >
                              <Feather name="x" size={12} color={colors.white} />
                            </TouchableOpacity>
                            {f.local ? <View style={styles.fotoNuvem}><Feather name="upload-cloud" size={10} color={colors.white} /></View> : null}
                          </View>
                        ))}
                        {a.fotos.length < MAX_FOTOS &&
                          (ocupadoId === a.id ? (
                            <View style={[styles.fotoAdd, { borderStyle: 'solid' }]}>
                              <ActivityIndicator color={colors.navy700} />
                            </View>
                          ) : (
                            <TouchableOpacity style={styles.fotoAdd} onPress={() => escolherFoto(a.id)}>
                              <Feather name="camera" size={18} color={colors.navy700} />
                              <Text style={styles.fotoAddTexto}>{a.fotos.length ? '+ foto' : 'Foto'}</Text>
                            </TouchableOpacity>
                          ))}
                      </View>
                      {a.fotos.some((f) => f.local) ? <Text style={styles.fotoPendente}>☁ salvas no celular · enviam quando tiver internet</Text> : null}
                    </View>
                  ))}
                  <TouchableOpacity style={styles.btnNovoApont} onPress={() => adicionar(t.nome)}>
                    <Feather name="plus" size={16} color={colors.navy700} />
                    <Text style={styles.btnNovoApontTexto}>Apontamento em {t.nome}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}

        <View style={styles.consideracoesCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
            <Feather name="edit-3" size={16} color={colors.navy700} />
            <Text style={styles.consideracoesTitulo}>Considerações finais</Text>
            <Text style={styles.opcional}>opcional</Text>
          </View>
          <TextInput
            style={[styles.input, { minHeight: 96 }]}
            placeholder="Observações gerais do setor, orientações passadas à equipe, prazos combinados…"
            value={consideracoes}
            onChangeText={setConsideracoes}
            onFocus={teclado.focarNoFim}
            onBlur={() => {
              consideracoesLocal(visitaId, consideracoes.trim());
              sincronizarEmBreve();
            }}
            multiline
          />
        </View>
        <CardNotaLivre visitaId={visitaId} />
        <CardAcompanhante visitaId={visitaId} setor={setor} />
      </ScrollView>

      <View style={[styles.rodape, { paddingBottom: spacing.lg + FOLGA_BARRA_SISTEMA }, teclado.aberto && { display: 'none' }]}>
        <TouchableOpacity style={[styles.btnFinalizar, finalizando && styles.btnFinalizarDesabilitado]} onPress={finalizar} disabled={finalizando}>
          {finalizando ? <ActivityIndicator color={colors.white} size="small" style={{ marginRight: 8 }} /> : null}
          <Text style={styles.btnFinalizarTexto} numberOfLines={1}>
            {finalizando ? 'Finalizando…' : `Finalizar setor · ${preenchidos.length} ${preenchidos.length === 1 ? 'apontamento' : 'apontamentos'}`}
          </Text>
        </TouchableOpacity>
      </View>
    </AreaTeclado>
  );
}

// Nota final do modelo livre: o veterinário dá de 0 a 100 e o app mostra a
// faixa (Excelente, Muito bom, Bom, Regular, Atenção, Ruim). Obrigatória.
function CardNotaLivre({ visitaId }: { visitaId: string }) {
  useOffline();
  const atual = visitaLocal(visitaId)?.notaLivre ?? null;
  const [texto, setTexto] = useState(atual != null ? String(atual).replace('.', ',') : '');
  const valor = texto.trim() === '' ? null : Number(texto.replace(',', '.'));
  const valida = valor != null && !Number.isNaN(valor) && valor >= 0 && valor <= 100;
  const faixa = valida ? faixaNotaLivre(valor!) : null;
  function salvar() {
    if (texto.trim() === '') return notaLivreLocal(visitaId, null);
    if (!valida) {
      Alert.alert('Nota inválida', 'A nota vai de 0 a 100.');
      return;
    }
    const n = Math.round(valor! * 10) / 10;
    notaLivreLocal(visitaId, n);
    setTexto(String(n).replace('.', ','));
  }
  return (
    <View style={[styles.consideracoesCard, faixa && atual != null && { borderWidth: 1.5, borderColor: faixa.fundo }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
        <Feather name="award" size={16} color={colors.navy700} />
        <Text style={[styles.consideracoesTitulo, { flex: 1 }]}>Nota final do setor</Text>
        {atual != null ? <Feather name="check-circle" size={18} color="#1F9D55" /> : <Text style={styles.opcional}>obrigatório</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <TextInput
          style={[styles.input, styles.notaInput]}
          placeholder="0 a 100"
          value={texto}
          onChangeText={(t) => setTexto(t.replace(/[^0-9.,]/g, '').slice(0, 5))}
          onBlur={salvar}
          onSubmitEditing={salvar}
          keyboardType="decimal-pad"
          returnKeyType="done"
          maxLength={5}
        />
        {faixa ? (
          <View style={[styles.faixaChip, { backgroundColor: faixa.fundo }]}>
            <Text style={[styles.faixaChipTexto, { color: faixa.cor }]}>{faixa.texto}</Text>
          </View>
        ) : (
          <Text style={[styles.opcional, { flex: 1 }]}>Sua avaliação geral do setor.</Text>
        )}
      </View>
      <View style={styles.faixasLegenda}>
        {FAIXAS_NOTA_LIVRE.map((f, i) => {
          const ate = i === 0 ? 100 : FAIXAS_NOTA_LIVRE[i - 1].min;
          const ativa = faixa?.texto === f.texto;
          return (
            <View key={f.texto} style={[styles.faixaItem, ativa && { backgroundColor: f.fundo }]}>
              <View style={[styles.faixaPonto, { backgroundColor: f.cor }]} />
              <Text style={[styles.faixaTexto, ativa && { fontWeight: '800', color: f.cor }]}>
                {f.min === 0 ? 'abaixo de 80' : i === 0 ? '97 a 100' : `${f.min} a ${ate}`} · {f.texto}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Responsável da loja que acompanhou a visita do setor: nome, função e
// assinatura com o dedo. Obrigatório para finalizar (ou marcar "não tinha
// responsável"). Fica salvo no celular e vai junto com a visita.
const FUNCOES_ACOMP = ['Encarregado', 'Gerente', 'Subgerente'];

function acompanhanteOk(visitaId: string): boolean {
  const a = visitaLocal(visitaId)?.acompanhante;
  if (a?.ausente) return true;
  const falta: string[] = [];
  if (!a?.nome?.trim()) falta.push('o nome do responsável');
  if (!a?.funcao) falta.push('a função (encarregado ou gerente)');
  if (!a?.assinatura) falta.push('a assinatura');
  if (!falta.length) return true;
  Alert.alert('Falta a assinatura do responsável', `Antes de finalizar, preencha ${falta.join(', ')} no card "Responsável que acompanhou", no fim da tela.`);
  return false;
}

function CardAcompanhante({ visitaId, setor }: { visitaId: string; setor: SetorVisita }) {
  useOffline();
  const atual = visitaLocal(visitaId)?.acompanhante ?? null;
  const [nome, setNome] = useState(atual?.nome ?? '');
  const [assinando, setAssinando] = useState(false);
  const a = atual ?? { nome: '', funcao: '', assinatura: null, ausente: false };
  const salvar = (mud: Partial<typeof a>) => {
    acompanhanteLocal(visitaId, { ...a, nome: nome.trim(), ...mud });
    sincronizarEmBreve();
  };
  const ok = a.ausente || (!!a.nome && !!a.funcao && !!a.assinatura);
  return (
    <View style={[styles.consideracoesCard, ok && { borderWidth: 1.5, borderColor: '#BFE5CF' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
        <Feather name="user-check" size={16} color={colors.navy700} />
        <Text style={[styles.consideracoesTitulo, { flex: 1 }]}>Responsável que acompanhou</Text>
        {ok ? <Feather name="check-circle" size={18} color="#1F9D55" /> : <Text style={styles.opcional}>obrigatório</Text>}
      </View>
      {a.ausente ? (
        <Text style={styles.livreExplica}>Visita sem responsável da loja acompanhando — sai assim no PDF.</Text>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder={`Nome do ${ehSetorDaGerencia(setor) ? 'gerente' : 'encarregado'} que acompanhou`}
            value={nome}
            onChangeText={setNome}
            onBlur={() => salvar({ nome: nome.trim() })}
            autoCapitalize="words"
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, flexWrap: 'wrap' }}>
            {FUNCOES_ACOMP.map((f) => (
              <TouchableOpacity key={f} style={[styles.chipFuncao, a.funcao === f && styles.chipFuncaoAtivo]} onPress={() => salvar({ funcao: f })}>
                <Text style={[styles.chipFuncaoTexto, a.funcao === f && { color: colors.white }]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {a.assinatura ? (
            <TouchableOpacity onPress={() => setAssinando(true)} style={{ marginTop: spacing.md }}>
              <VisualAssinatura desenho={a.assinatura} />
              <Text style={[styles.opcional, { marginTop: 4, color: colors.navy700 }]}>Toque para refazer a assinatura</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.btnNovoApont, { borderStyle: 'solid' }]}
              onPress={() => {
                if (!nome.trim()) return Alert.alert('Nome do responsável', 'Escreva primeiro o nome de quem vai assinar.');
                salvar({ nome: nome.trim() });
                setAssinando(true);
              }}
            >
              <Feather name="edit-2" size={16} color={colors.navy700} />
              <Text style={styles.btnNovoApontTexto}>Colher assinatura</Text>
            </TouchableOpacity>
          )}
        </>
      )}
      <TouchableOpacity
        onPress={() =>
          a.ausente
            ? salvar({ ausente: false })
            : Alert.alert('Sem responsável acompanhando?', 'A visita vai sair no PDF como "sem responsável da loja acompanhando".', [
                { text: 'Voltar', style: 'cancel' },
                { text: 'Confirmar', onPress: () => salvar({ ausente: true }) },
              ])
        }
        style={{ marginTop: spacing.sm, alignSelf: 'center' }}
      >
        <Text style={[styles.opcional, { color: colors.navy700, textDecorationLine: 'underline' }]}>
          {a.ausente ? 'Voltar a colher a assinatura' : 'Não tinha responsável da loja acompanhando'}
        </Text>
      </TouchableOpacity>
      <PadAssinatura
        visivel={assinando}
        titulo="Assinatura do responsável"
        subtitulo={`${nome.trim()}${a.funcao ? ' · ' + a.funcao : ''} — ${nomeDoSetorVisita(setor)}`}
        onCancelar={() => setAssinando(false)}
        onSalvar={(d) => {
          salvar({ assinatura: d, ausente: false });
          setAssinando(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  qrFundo: { flex: 1, backgroundColor: 'rgba(14,27,44,0.7)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  qrCaixa: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl, width: '100%', maxWidth: 380, alignItems: 'center' },
  qrTitulo: { fontSize: 19, fontWeight: '800', color: colors.gray900 },
  qrSub: { fontSize: 13, color: colors.gray600, marginTop: 4, textAlign: 'center' },
  qrImagem: { width: 230, height: 230, marginTop: spacing.lg, backgroundColor: colors.gray50 },
  qrCodigoRot: { fontSize: 12, color: colors.gray600, fontWeight: '700', marginTop: spacing.lg, textTransform: 'uppercase', letterSpacing: 1 },
  qrCodigo: { fontSize: 40, fontWeight: '900', color: colors.navy700, letterSpacing: 10, marginTop: 2 },
  qrAjuda: { fontSize: 13, color: colors.gray600, textAlign: 'center', marginTop: spacing.sm, lineHeight: 18 },
  qrBtnZap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1F9D55', borderRadius: radius.md, height: 48, alignSelf: 'stretch', marginTop: spacing.lg },
  qrBtnZapTxt: { color: colors.white, fontWeight: '800', fontSize: 15 },
  qrNota: { fontSize: 11.5, color: colors.gray400, marginTop: 6 },
  qrBtnFechar: { alignSelf: 'stretch', height: 44, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  qrBtnFecharTxt: { color: colors.navy700, fontWeight: '800', fontSize: 15 },
  btnHistorico: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg, marginHorizontal: spacing.lg, marginTop: spacing.md, marginBottom: spacing.xxl, borderWidth: 1, borderColor: colors.gray100 },
  btnHistoricoTitulo: { fontWeight: '800', color: colors.gray900, fontSize: 15 },
  btnHistoricoSub: { color: colors.gray600, fontSize: 12.5, marginTop: 2 },
  flex: { flex: 1, backgroundColor: colors.gray50 },
  voltar: { color: colors.navy700, fontSize: 15, fontWeight: '600' },
  explicacao: { fontSize: 12.5, color: colors.gray600, lineHeight: 18, marginBottom: spacing.lg },

  // Topo azul
  hero: { backgroundColor: colors.navy700, paddingTop: 52, paddingBottom: spacing.xl, paddingHorizontal: spacing.lg, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  heroBarra: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  heroBotao: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 12 },
  heroBotaoTexto: { color: colors.white, fontSize: 13, fontWeight: '600' },
  heroTituloLinha: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroIcone: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  heroTitulo: { color: colors.white, fontSize: 21, fontWeight: '800' },
  heroSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, marginTop: 2 },
  heroStats: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: radius.lg, paddingVertical: spacing.md, marginTop: spacing.md },
  stat: { flex: 1, alignItems: 'center' },
  statValor: { color: colors.white, fontSize: 20, fontWeight: '800' },
  statRotulo: { color: 'rgba(255,255,255,0.7)', fontSize: 10.5, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.3 },
  statDivisor: { width: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 4 },
  unidadeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 12, marginTop: spacing.md },
  unidadeChipTexto: { color: colors.white, fontSize: 13, fontWeight: '800' },
  unidadeChipTrocar: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },

  // Tela da unidade
  heroUnidade: { alignItems: 'center', paddingBottom: 56 },
  unidadeIconeGrande: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  unidadeOla: { color: colors.white, fontSize: 22, fontWeight: '800', marginTop: spacing.md },
  unidadeData: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  unidadeCard: { backgroundColor: colors.white, borderRadius: radius.xl, marginHorizontal: spacing.lg, marginTop: -36, padding: spacing.xl, shadowColor: '#121B4A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  unidadePergunta: { fontSize: 19, fontWeight: '800', color: colors.navy900, textAlign: 'center' },
  unidadeAjuda: { fontSize: 12.5, color: colors.gray600, textAlign: 'center', marginTop: 6, lineHeight: 17 },
  unidadeInputLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, marginTop: spacing.xl, backgroundColor: colors.gray50, borderRadius: radius.lg, paddingVertical: spacing.md, borderWidth: 1, borderColor: colors.gray100 },
  unidadePrefixo: { fontSize: 18, fontWeight: '700', color: colors.gray400 },
  unidadeInput: { fontSize: 34, fontWeight: '800', color: colors.navy900, minWidth: 110, textAlign: 'center', letterSpacing: 2, paddingVertical: 0 },
  btnConfirmar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.navy700, borderRadius: radius.md, paddingVertical: 14, marginTop: spacing.xl },
  btnConfirmarDesab: { backgroundColor: colors.gray400 },
  btnConfirmarTexto: { color: colors.white, fontSize: 15, fontWeight: '700' },
  offlineDica: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.lg, justifyContent: 'center' },
  offlineDicaTexto: { fontSize: 11.5, color: colors.gray600, flexShrink: 1, textAlign: 'center' },

  // Painel
  syncCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, borderWidth: 1, borderColor: colors.gray100 },
  syncCardPendente: { backgroundColor: '#FFF7EA', borderColor: '#F4D9A8' },
  syncTitulo: { fontSize: 13, fontWeight: '800', color: colors.gray900 },
  syncTexto: { fontSize: 11.5, color: colors.gray600, marginTop: 2, lineHeight: 16 },
  syncBotao: { backgroundColor: '#B4650E', borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, minWidth: 64, alignItems: 'center' },
  syncBotaoTexto: { color: colors.white, fontWeight: '700', fontSize: 12.5 },
  avisoUnidade: { flexDirection: 'row', gap: spacing.sm, backgroundColor: '#E3E7F5', borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg },
  avisoUnidadeTexto: { flex: 1, fontSize: 11.5, color: colors.navy700, lineHeight: 16 },
  comoFunciona: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.white, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: spacing.md, marginTop: spacing.lg },
  comoFuncionaTitulo: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.navy900 },
  passos: { backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md, marginTop: 6, gap: 10 },
  passo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  passoIcone: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.gray50, alignItems: 'center', justifyContent: 'center' },
  passoTexto: { flex: 1, fontSize: 12, color: colors.gray600, lineHeight: 16 },
  secaoTitulo: { fontSize: 14, fontWeight: '800', color: colors.navy900, marginTop: spacing.xxl, marginBottom: spacing.md },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md },
  tile: { width: '48.3%', backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.md, shadowColor: '#121B4A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tileLargo: { width: '100%' },
  tileTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  tileIcone: { width: 38, height: 38, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  tileNome: { fontSize: 14.5, fontWeight: '800', color: colors.gray900 },
  tileMeta: { fontSize: 11, color: colors.gray400, marginTop: 2 },
  tileStatus: { fontSize: 11.5, color: colors.gray600, marginTop: spacing.sm },
  tileStatusVazio: { fontSize: 11.5, color: colors.gray400, marginTop: spacing.sm, fontStyle: 'italic' },
  tileStatusAndamento: { fontSize: 11, color: '#B4650E', fontWeight: '700', marginTop: 5 },
  barraFundo: { height: 6, borderRadius: 3, backgroundColor: colors.gray100, overflow: 'hidden' },
  barraCheia: { height: 6, borderRadius: 3, backgroundColor: '#E8A13A' },
  tileAcaoLinha: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.md },
  tileAcao: { fontSize: 12.5, fontWeight: '700', color: colors.navy700 },
  notaChip: { borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 9 },
  notaChipTexto: { fontSize: 11.5, fontWeight: '800' },
  listaCard: { backgroundColor: colors.white, borderRadius: radius.lg, paddingHorizontal: spacing.md },
  linhaFinalizada: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
  linhaDivisor: { borderTopWidth: 1, borderTopColor: colors.gray100 },
  linhaIcone: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  linhaNome: { fontSize: 13.5, fontWeight: '700', color: colors.gray900 },
  linhaMeta: { fontSize: 11, color: colors.gray600, marginTop: 2 },
  modeloLinha: { gap: spacing.sm },
  notaInput: { width: 110, fontSize: 22, fontWeight: '800', textAlign: 'center', minHeight: 52 },
  faixaChip: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  faixaChipTexto: { fontSize: 15, fontWeight: '800' },
  faixasLegenda: { marginTop: spacing.md, gap: 2 },
  faixaItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  faixaPonto: { width: 8, height: 8, borderRadius: 4 },
  faixaTexto: { fontSize: 12, color: colors.gray600 },
  chipFuncao: { borderWidth: 1.5, borderColor: colors.navy700, borderRadius: 18, paddingHorizontal: 14, height: 34, justifyContent: 'center' },
  chipFuncaoAtivo: { backgroundColor: colors.navy700 },
  chipFuncaoTexto: { color: colors.navy700, fontWeight: '700', fontSize: 13 },
  modeloOpcao: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, borderRadius: radius.md, padding: spacing.md, borderWidth: 1.5, borderColor: '#E3E7EF' },
  modeloOpcaoAtiva: { borderColor: colors.navy700, backgroundColor: '#F2F6FF' },
  modeloTitulo: { fontSize: 13.5, fontWeight: '800', color: colors.gray600 },
  modeloSub: { fontSize: 11.5, color: colors.gray600, marginTop: 1 },
  modeloNota: { fontSize: 11, color: colors.gray600, marginTop: spacing.xs },
  livreExplica: { fontSize: 12.5, color: colors.gray600, marginBottom: spacing.md, lineHeight: 18 },
  btnNovoApont: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.navy700, borderRadius: radius.md, height: 44, marginTop: spacing.sm },
  btnNovoApontTexto: { color: colors.navy700, fontWeight: '700', fontSize: 13 },
  cardFinal: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.xl, borderWidth: 1, borderColor: '#CFE0FF' },
  cardFinalTitulo: { fontSize: 14, fontWeight: '800', color: colors.navy900 },
  cardFinalTexto: { fontSize: 12.5, color: colors.gray600, marginTop: 6, lineHeight: 18 },
  cardFinalDica: { fontSize: 11, color: colors.gray600, marginTop: spacing.sm, textAlign: 'center' },
  btnFinal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.navy700, borderRadius: radius.md, height: 46, marginTop: spacing.md },
  btnFinalTexto: { color: colors.white, fontSize: 14.5, fontWeight: '800' },
  diaCabecalho: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md },
  diaTitulo: { fontSize: 13, fontWeight: '800', color: colors.navy900, textTransform: 'capitalize' },
  btnPdfDia: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navy700, borderRadius: 18, paddingHorizontal: 12, height: 34, minWidth: 120, justifyContent: 'center' },
  btnPdfDiaTexto: { color: colors.white, fontSize: 12.5, fontWeight: '700' },
  setoresTituloLinha: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.sm },
  setoresContagem: { fontSize: 12, fontWeight: '700', color: colors.green500 },
  legendaLinha: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginBottom: spacing.md },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendaPonto: { width: 8, height: 8, borderRadius: 4 },
  legendaTexto: { fontSize: 11, color: colors.gray600 },
  tileAndamento: { borderWidth: 1.5, borderColor: '#F4D9A8', backgroundColor: '#FFFBF3' },
  tileConcluido: { borderWidth: 1.5, borderColor: '#BFE5CF', backgroundColor: '#F5FBF7' },
  tileStatusConcluidoLinha: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm },
  tileStatusConcluido: { fontSize: 11.5, fontWeight: '700', color: colors.green500 },
  barraHoje: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.gray100, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, shadowColor: '#121B4A', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: -3 }, elevation: 8 },
  barraHojeTopo: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: spacing.sm },
  barraHojeTitulo: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.navy900 },
  barraHojeAndamento: { fontSize: 11.5, fontWeight: '700', color: '#B4650E' },
  barraCheiaVerde: { height: 6, borderRadius: 3, backgroundColor: colors.green500 },
  btnShare: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.navy700, alignItems: 'center', justifyContent: 'center' },

  // Formulário
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.white, paddingTop: 52, paddingBottom: spacing.md, paddingHorizontal: spacing.lg },
  formVoltar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.gray50, alignItems: 'center', justifyContent: 'center' },
  formTitulo: { fontSize: 16, fontWeight: '800', color: colors.navy900 },
  formSub: { fontSize: 11.5, color: colors.gray600, marginTop: 1 },
  barraProgressoForm: { height: 4, backgroundColor: colors.gray100 },
  barraProgressoFormCheia: { height: 4, backgroundColor: colors.green500 },
  gaveta: { backgroundColor: colors.white, borderRadius: radius.lg, marginBottom: spacing.md, overflow: 'hidden' },
  gavetaCabecalho: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  gavetaStatus: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.gray100, alignItems: 'center', justifyContent: 'center' },
  gavetaStatusOk: { backgroundColor: colors.green500 },
  gavetaStatusAlerta: { backgroundColor: colors.red500 },
  gavetaStatusTexto: { fontSize: 11.5, fontWeight: '800', color: colors.gray600 },
  gavetaTitulo: { fontSize: 14, fontWeight: '800', color: colors.gray900 },
  gavetaSub: { fontSize: 11.5, color: colors.gray600, marginTop: 1 },
  perguntaCard: { backgroundColor: colors.gray50, borderRadius: radius.md, padding: spacing.md, marginHorizontal: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: 'transparent' },
  perguntaPendente: { borderColor: colors.red500 },
  tagsLinha: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tagCritico: { fontSize: 9.5, fontWeight: '800', color: colors.red500, borderWidth: 1, borderColor: colors.red500, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginBottom: 6 },
  tagFoto: { fontSize: 9.5, fontWeight: '700', color: colors.gray600, backgroundColor: colors.white, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, marginBottom: 6 },
  perguntaTexto: { fontSize: 13.5, fontWeight: '600', color: colors.gray900, lineHeight: 19 },
  dica: { fontSize: 11.5, color: colors.gray600, marginTop: 6, lineHeight: 16 },
  base: { fontSize: 10.5, color: colors.gray400, marginTop: 3 },
  chipsWrap: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  chip: { flex: 1, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray100, alignItems: 'center' },
  chipSim: { backgroundColor: colors.green500, borderColor: colors.green500 },
  chipNao: { backgroundColor: colors.red500, borderColor: colors.red500 },
  chipNa: { backgroundColor: colors.gray600, borderColor: colors.gray600 },
  chipTexto: { fontSize: 12.5, fontWeight: '700', color: colors.gray600 },
  chipTextoAtivo: { color: colors.white },
  caixaExtra: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.gray100 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, color: colors.gray600, marginBottom: 6 },
  input: { backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 13, color: colors.gray900, minHeight: 54, textAlignVertical: 'top', borderWidth: 1, borderColor: colors.gray100 },
  inputErro: { borderColor: colors.red500 },
  btnFoto: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  btnFotoTexto: { fontSize: 12, fontWeight: '700', color: colors.navy700 },
  fotosGrade: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fotoItem: { width: 68, height: 68 },
  foto: { width: 68, height: 68, borderRadius: radius.sm, backgroundColor: colors.gray100 },
  fotoRemover: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.red500, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white },
  fotoNuvem: { position: 'absolute', bottom: 4, left: 4, backgroundColor: 'rgba(180,101,14,0.9)', borderRadius: 8, padding: 3 },
  fotoAdd: { width: 68, height: 68, borderRadius: radius.sm, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.navy500, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, gap: 2 },
  fotoAddTexto: { fontSize: 10.5, fontWeight: '700', color: colors.navy700 },
  fotoPendente: { fontSize: 10.5, color: '#B4650E', marginTop: 4 },
  consideracoesCard: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.sm },
  consideracoesTitulo: { fontSize: 14, fontWeight: '800', color: colors.gray900, flex: 1 },
  opcional: { fontSize: 11, color: colors.gray400 },
  rodape: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.gray100, padding: spacing.lg },
  btnFinalizar: { flexDirection: 'row', justifyContent: 'center', backgroundColor: colors.navy700, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: spacing.md, alignItems: 'center' },
  btnFinalizarDesabilitado: { backgroundColor: colors.gray100 },
  btnFinalizarTexto: { color: colors.white, fontSize: 14, fontWeight: '700' },
});
