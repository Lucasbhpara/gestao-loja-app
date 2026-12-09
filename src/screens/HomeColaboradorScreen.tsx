import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Image, Alert, BackHandler } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { colors, radius, spacing } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { setores } from '../data/employees';
import {
  Tarefa,
  buscarTarefasDoSetor,
  buscarTarefasDeChecklist,
  MATRICULAS_ACOMPANHAM_CHECKLISTS,
  concluirTarefa,
  enviarFotoTarefa,
} from '../data/tarefasApi';
import { buscarAvaliacaoPorId } from '../data/avaliacaoSetorApi';
import { compartilharAvaliacao } from '../lib/checklistPdf';
import { compartilharVisita } from '../lib/visitaTecnicaPdf';
import { buscarVisitaPorId } from '../data/visitaTecnicaApi';
import CorrecaoScreen from './CorrecaoScreen';
import { origemDaTarefa } from '../data/correcaoApi';
import { Aviso, buscarAvisosDoSetor } from '../data/avisosApi';
import { Validade, buscarValidadesDoSetor } from '../data/validadeApi';
import { diasRestantes, formatarData, statusPrazo } from '../lib/validadeUtils';
import PerdasSetorScreen from './PerdasSetorScreen';
import ValidadeScreen from './ValidadeScreen';
import AvisosScreen from './AvisosScreen';
import SobreScreen from './SobreScreen';
import OcorrenciaScreen from './OcorrenciaScreen';
import ConferenciaScreen from './ConferenciaScreen';
import PedidosScreen from './PedidosScreen';
import MapaLojaScreen from './MapaLojaScreen';
import PontasExtrasScreen from './PontasExtrasScreen';
import JornalOfertasScreen from './JornalOfertasScreen';
import ChecklistScreen from './ChecklistScreen';
import ColaboradoresScreen from './ColaboradoresScreen';
import EscalaSetorScreen, { escalasDoLogin } from './EscalaSetorScreen';
import PrecificacaoScreen from './PrecificacaoScreen';
import EscalaFaltaAtestadoScreen from './EscalaFaltaAtestadoScreen';
import MapaPdvScreen from './MapaPdvScreen';
import UsoConsumoScreen from './UsoConsumoScreen';
import OfertasHubScreen from './OfertasHubScreen';
import ChegadasScreen from './ChegadasScreen';
import OlhoValidadeScreen from './OlhoValidadeScreen';
import RupturaTratativasScreen from './RupturaTratativasScreen';
import InventarioScreen from './InventarioScreen';
import { supabase } from '../lib/supabase';
import InicioUlva2, { Grupo, GrupoId, TelaFerramenta, Ferramenta } from './InicioUlva2';
import { buscarUlva2Liberado, ulva2LiberadoEmCache } from '../data/ulva2Flag';

const FRASES_DO_DIA = [
  'Pequenas melhorias todos os dias constroem grandes resultados.',
  'Quem cuida dos detalhes, cuida do resultado.',
  'Um time alinhado resolve qualquer ruptura mais rápido.',
];

function saudacao(): string {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia';
  if (hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function HomeColaboradorScreen() {
  const { usuarioAtual, logout } = useAuth();
  const [tela, setTela] = useState<
    | 'home'
    | 'perdas'
    | 'validade'
    | 'avisos'
    | 'sobre'
    | 'ocorrencia'
    | 'conferencia'
    | 'pedidos'
    | 'mapaLoja'
    | 'pontasExtras'
    | 'jornalOfertas'
    | 'checklist'
    | 'colaboradores'
    | 'precificacao'
    | 'rupturaTratativas'
    | 'escalaFaltas'
    | 'escala5x2'
    | 'usoConsumo'
    | 'ofertas'
    | 'chegadas'
    | 'olhoValidade'
    | 'inventario'
    | 'mapaPdv'
  >('home');

  // Inventário (contagem de estoque) liberado só para quem o administrador
  // colocou na lista system_config 'inventario_liberados' (matrículas).
  const [podeInventario, setPodeInventario] = useState(false);
  useEffect(() => {
    supabase
      .from('system_config')
      .select('value')
      .eq('key', 'inventario_liberados')
      .maybeSingle()
      .then(({ data }) => {
        try {
          const lista: string[] = data?.value ? JSON.parse(data.value) : [];
          setPodeInventario(lista.map(String).includes(String(usuarioAtual.matricula)));
        } catch {
          setPodeInventario(false);
        }
      }, () => {});
  }, [usuarioAtual.matricula]);

  // Seta/gesto nativo de voltar do Android: sem isso, como as telas aqui não
  // usam uma pilha de navegação, o Android trata o botão físico como "sair
  // do app" em qualquer tela. Interceptamos e fazemos a mesma coisa que o
  // botão "‹ Voltar" de cada tela — volta pra Home. Só na própria Home é que
  // deixamos o comportamento padrão do Android acontecer (fechar o app).
  // Tarefa de checklist aberta na tela de Correção (ver CorrecaoScreen.tsx).
  const [tarefaCorrecao, setTarefaCorrecao] = useState<Tarefa | null>(null);

  // ULVA 2.0: quando liberado (system_config 'ulva2_liberado'), o colaborador
  // também vê o Início novo, com as ferramentas dele agrupadas.
  const [ulva2Liberado, setUlva2Liberado] = useState(false);
  const [grupoAberto, setGrupoAberto] = useState<GrupoId | null>(null);
  useEffect(() => {
    let vivo = true;
    ulva2LiberadoEmCache().then((v) => vivo && setUlva2Liberado(v));
    buscarUlva2Liberado().then((v) => vivo && setUlva2Liberado(v));
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    const aoVoltar = () => {
      if (tarefaCorrecao) {
        setTarefaCorrecao(null);
        return true;
      }
      if (tela !== 'home') {
        setTela('home');
        return true;
      }
      if (grupoAberto) {
        setGrupoAberto(null);
        return true;
      }
      return false;
    };
    const assinatura = BackHandler.addEventListener('hardwareBackPress', aoVoltar);
    return () => assinatura.remove();
  }, [tela, tarefaCorrecao, grupoAberto]);

  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [carregandoTarefas, setCarregandoTarefas] = useState(true);
  const [atualizandoTarefas, setAtualizandoTarefas] = useState(false);
  const [erroTarefas, setErroTarefas] = useState<string | null>(null);
  const [concluindo, setConcluindo] = useState<string | null>(null);

  const [avisosUrgentes, setAvisosUrgentes] = useState<Aviso[]>([]);
  const [validadesProximas, setValidadesProximas] = useState<Validade[]>([]);
  const [qtdValidadesSetor, setQtdValidadesSetor] = useState<number | null>(null);
  const [qtdUrgentesSetor, setQtdUrgentesSetor] = useState(0);
  const [carregandoResumo, setCarregandoResumo] = useState(true);
  // "Produtos vencendo" agora é uma gaveta retrátil pra deixar a Home mais
  // limpa — começa fechada, o colaborador abre quando quiser conferir.
  const [gavetaVencendoAberta, setGavetaVencendoAberta] = useState(false);
  // Avisos e tarefas ficam em gaveta (fechada) para não poluir a tela inicial.
  const [gavetaAvisosAberta, setGavetaAvisosAberta] = useState(false);
  const [gavetaTarefasAberta, setGavetaTarefasAberta] = useState(false);

  function carregarTarefas() {
    if (!usuarioAtual) return;
    const acompanhaChecklists = MATRICULAS_ACOMPANHAM_CHECKLISTS.includes(String(usuarioAtual.matricula));
    Promise.all([
      buscarTarefasDoSetor(usuarioAtual.setor),
      acompanhaChecklists ? buscarTarefasDeChecklist() : Promise.resolve([] as Tarefa[]),
    ])
      .then(([doSetor, deChecklist]) => {
        const vistos = new Set(doSetor.map((t) => t.id));
        const lista = [...doSetor, ...deChecklist.filter((t) => !vistos.has(t.id))];
        setTarefas(lista);
        setErroTarefas(null);
      })
      .catch((e) => setErroTarefas(e?.message ?? 'Não consegui carregar as prioridades.'))
      .finally(() => {
        setCarregandoTarefas(false);
        setAtualizandoTarefas(false);
      });
  }

  useEffect(() => {
    carregarTarefas();
  }, [usuarioAtual?.setor]);

  useEffect(() => {
    if (!usuarioAtual) return;
    setCarregandoResumo(true);
    Promise.all([buscarAvisosDoSetor(usuarioAtual.setor), buscarValidadesDoSetor(usuarioAtual.setor)])
      .then(([avisos, validades]) => {
        setAvisosUrgentes(avisos.filter((a) => a.urgente).slice(0, 5));
        setValidadesProximas([...validades].sort((a, b) => (a.dataValidade < b.dataValidade ? -1 : 1)).slice(0, 5));
        setQtdValidadesSetor(validades.length);
        setQtdUrgentesSetor(validades.filter((v) => diasRestantes(v.dataValidade) < 5).length);
      })
      .catch(() => {})
      .finally(() => setCarregandoResumo(false));
  }, [usuarioAtual?.setor]);

  if (!usuarioAtual) return null;

  function confirmarSaida() {
    Alert.alert('Sair da conta?', 'Você vai precisar entrar de novo com matrícula e senha.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: logout },
    ]);
  }

  const somenteValidade = usuarioAtual.setor === 'promotores';
  const ehFlv = usuarioAtual.setor === 'flv';
  const ehFrenteCaixa = usuarioAtual.setor === 'frente-caixa';
  // Escala de folgas que essa pessoa enxerga (a do setor dela), só consulta.
  const escalasDoSetor = escalasDoLogin(usuarioAtual.setor);
  // Conferência também é usada pelo CPD (ex.: "Conferência Jornal", pra
  // checar os produtos do tabloide de ofertas) e pelo Açougue (conferência
  // de NF de carnes/cortes) — não só pelo FLV.
  const podeConferir = usuarioAtual.setor === 'flv' || usuarioAtual.setor === 'cpd' || usuarioAtual.setor === 'acougue';
  // Ferramentas que o administrador escondeu especificamente pra esse
  // colaborador, lá na aba Equipe do portal — filtra a grade de "Acesso
  // rápido" abaixo. Sem nada configurado (padrão), enxerga tudo normalmente.
  const bloqueadas = usuarioAtual.ferramentasBloqueadas ?? [];

  if (tela === 'perdas') {
    return <PerdasSetorScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'validade') {
    return <ValidadeScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'avisos') {
    return <AvisosScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'sobre') {
    return <SobreScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'ocorrencia') {
    return <OcorrenciaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'conferencia') {
    return <ConferenciaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'pedidos') {
    return <PedidosScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'mapaLoja') {
    return <MapaLojaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'pontasExtras') {
    return <PontasExtrasScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'jornalOfertas') {
    return <JornalOfertasScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'checklist') {
    return <ChecklistScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'colaboradores') {
    return <ColaboradoresScreen onVoltar={() => setTela('home')} />;
  }
  if (tarefaCorrecao) {
    return (
      <CorrecaoScreen
        tarefa={tarefaCorrecao}
        modo="corrigir"
        usuarioNome={usuarioAtual.nome}
        onVoltar={(mudou) => {
          setTarefaCorrecao(null);
          if (mudou) carregarTarefas();
        }}
      />
    );
  }
  if (tela === 'rupturaTratativas') {
    return <RupturaTratativasScreen modo="encarregado" onVoltar={() => setTela('home')} />;
  }
  if (tela === 'precificacao') {
    return <PrecificacaoScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'escalaFaltas') {
    return <EscalaFaltaAtestadoScreen onVoltar={() => setTela('home')} />;
  }
  // Escala mensal (5x2) da Frente de Caixa: só consulta e impressão.
  if (tela === 'escala5x2' && escalasDoSetor.length) {
    return <EscalaSetorScreen onVoltar={() => setTela('home')} setores={escalasDoSetor} />;
  }
  // Mapa dos PDVs: só para quem é da Frente de Caixa (encarregadas).
  if (tela === 'mapaPdv' && ehFrenteCaixa) {
    return <MapaPdvScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'usoConsumo') {
    return <UsoConsumoScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'ofertas') {
    return <OfertasHubScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'chegadas') {
    return <ChegadasScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'olhoValidade') {
    return <OlhoValidadeScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'inventario' && podeInventario) {
    return <InventarioScreen onVoltar={() => setTela('home')} podeReiniciar={false} />;
  }

  const nomeSetor = setores.find((s) => s.key === usuarioAtual.setor)?.nome ?? usuarioAtual.setor;
  const frase = FRASES_DO_DIA[new Date().getDate() % FRASES_DO_DIA.length];

  // Toda tarefa agora exige uma foto pra ser concluída — sem ela não dá pra
  // fechar. Segue o mesmo fluxo de Alert + câmera/galeria usado em Ocorrência
  // e Tratativas.
  function marcarConcluida(tarefa: Tarefa) {
    Alert.alert('Concluir tarefa', 'É obrigatório enviar uma foto para concluir esta tarefa.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Tirar foto agora', onPress: () => concluirComFoto(tarefa, 'camera') },
      { text: 'Escolher da galeria', onPress: () => concluirComFoto(tarefa, 'galeria') },
    ]);
  }

  async function concluirComFoto(tarefa: Tarefa, origem: 'camera' | 'galeria') {
    let uri: string | null = null;
    if (origem === 'camera') {
      const permissao = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissao.granted) {
        Alert.alert('Sem permissão', 'Precisa liberar o acesso à câmera nas configurações do celular.');
        return;
      }
      const resultado = await ImagePicker.launchCameraAsync({ quality: 0.6 });
      if (!resultado.canceled && resultado.assets?.[0]) uri = resultado.assets[0].uri;
    } else {
      const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissao.granted) {
        Alert.alert('Sem permissão', 'Precisa liberar o acesso às fotos nas configurações do celular.');
        return;
      }
      const resultado = await ImagePicker.launchImageLibraryAsync({ quality: 0.6, mediaTypes: ImagePicker.MediaTypeOptions.Images });
      if (!resultado.canceled && resultado.assets?.[0]) uri = resultado.assets[0].uri;
    }
    if (!uri || !usuarioAtual) return;

    setConcluindo(tarefa.id);
    try {
      const fotoUrl = await enviarFotoTarefa(uri);
      await concluirTarefa(tarefa.id, usuarioAtual.nome, fotoUrl);
      setTarefas((prev) => prev.filter((t) => t.id !== tarefa.id));

      // Tarefa veio de um Checklist de Setor (não conformidade) — oferece
      // compartilhar o checklist completo + a resolução em PDF.
      if (tarefa.avaliacaoId) {
        Alert.alert('Tarefa concluída', 'Deseja compartilhar o checklist resolvido em PDF (WhatsApp, e-mail…)?', [
          { text: 'Agora não', style: 'cancel' },
          {
            text: 'Compartilhar PDF',
            onPress: () => compartilharChecklistResolvido(tarefa.avaliacaoId!, usuarioAtual.nome, fotoUrl),
          },
        ]);
      } else if (tarefa.visitaTecnicaId) {
        Alert.alert('Tarefa concluída', 'Deseja compartilhar o PDF da Visita Técnica (WhatsApp, e-mail…)?', [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Compartilhar PDF', onPress: () => compartilharVisitaDaTarefa(tarefa.visitaTecnicaId!) },
        ]);
      }
    } catch (e: any) {
      setErroTarefas(e?.message ?? 'Não consegui concluir a tarefa.');
    } finally {
      setConcluindo(null);
    }
  }

  async function compartilharChecklistResolvido(avaliacaoId: string, concluidaPorNome: string, fotoUrl: string) {
    try {
      const avaliacao = await buscarAvaliacaoPorId(avaliacaoId);
      if (!avaliacao) {
        Alert.alert('Não consegui gerar o PDF', 'Não achei o checklist original.');
        return;
      }
      await compartilharAvaliacao(avaliacao, { concluidaPorNome, concluidaEm: new Date().toISOString(), fotoUrl });
    } catch (e: any) {
      Alert.alert('Não consegui gerar o PDF', e?.message ?? 'Tente novamente.');
    }
  }

  async function compartilharVisitaDaTarefa(visitaId: string) {
    try {
      const visita = await buscarVisitaPorId(visitaId);
      if (!visita) {
        Alert.alert('Não consegui gerar o PDF', 'Não achei a visita original.');
        return;
      }
      await compartilharVisita(visita);
    } catch (e: any) {
      Alert.alert('Não consegui gerar o PDF', e?.message ?? 'Tente novamente.');
    }
  }

  // Cabeçalho de gaveta: título, contador e um resumo; tocar abre/fecha.
  function cabecalhoGaveta(titulo: string, qtd: number, urgente: boolean, resumo: string, aberta: boolean, alternar: () => void) {
    return (
      <TouchableOpacity style={[styles.gavetaCaixa, urgente && styles.gavetaCaixaUrgente]} onPress={alternar} activeOpacity={0.75}>
        <View style={{ flex: 1 }}>
          <View style={styles.gavetaCabecalhoEsquerda}>
            <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{titulo}</Text>
            <View style={[styles.gavetaBadge, urgente && styles.gavetaBadgeUrgente]}>
              <Text style={[styles.gavetaBadgeTexto, urgente && styles.gavetaBadgeTextoUrgente]}>{qtd}</Text>
            </View>
          </View>
          {!aberta && !!resumo && (
            <Text style={styles.gavetaResumo} numberOfLines={1}>
              {resumo}
            </Text>
          )}
        </View>
        <Feather name="chevron-down" size={20} color={colors.gray600} style={aberta ? styles.gavetaSetaCima : undefined} />
      </TouchableOpacity>
    );
  }

  function blocoAvisos(dentroUlva2: boolean) {
    return (
      <>
        {!carregandoResumo && avisosUrgentes.length > 0 && (
        <View style={dentroUlva2 ? styles.secaoUlva2 : styles.section}>
          {cabecalhoGaveta(
            '⚠ Avisos urgentes',
            avisosUrgentes.length,
            true,
            avisosUrgentes.map((a) => a.titulo).join(' · '),
            gavetaAvisosAberta,
            () => setGavetaAvisosAberta((v) => !v),
          )}
          {gavetaAvisosAberta && (
          <View style={[styles.listCard, { marginTop: spacing.sm }]}>
            {avisosUrgentes.map((a, i) => (
              <TouchableOpacity
                key={a.id}
                style={[styles.rowUrgente, i !== avisosUrgentes.length - 1 && styles.rowBorder]}
                onPress={() => setTela('avisos')}
              >
                <Text style={styles.rowTitle}>{a.titulo}</Text>
                <Text style={styles.rowSubtitle} numberOfLines={2}>{a.mensagem}</Text>
              </TouchableOpacity>
            ))}
          </View>
          )}
        </View>
      )}
      </>
    );
  }

  function blocoPrioridades(dentroUlva2: boolean) {
    return (
      <>
        {!somenteValidade && (
      <View style={dentroUlva2 ? styles.secaoUlva2 : styles.section}>
        {cabecalhoGaveta(
          'Prioridades de hoje',
          tarefas.length,
          tarefas.some((t) => t.prioridade === 'alta'),
          carregandoTarefas
            ? 'Carregando…'
            : tarefas.length === 0
            ? 'Nenhuma tarefa para o setor'
            : (() => {
                const altas = tarefas.filter((t) => t.prioridade === 'alta').length;
                return (altas ? `🔴 ${altas} muito importante${altas > 1 ? 's' : ''} · ` : '') + 'toque para ver';
              })(),
          gavetaTarefasAberta,
          () => setGavetaTarefasAberta((v) => !v),
        )}
        {gavetaTarefasAberta && <View style={{ marginTop: spacing.sm }} />}

        {!gavetaTarefasAberta ? null : carregandoTarefas ? (
          <ActivityIndicator color={colors.navy700} style={{ marginTop: spacing.lg }} />
        ) : erroTarefas ? (
          <View style={styles.erroCard}>
            <Text style={styles.erroText}>{erroTarefas}</Text>
          </View>
        ) : tarefas.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Nenhuma prioridade lançada ainda. Assim que a gerência criar uma tarefa para o setor{' '}
              {nomeSetor}, ela aparece aqui.
            </Text>
          </View>
        ) : (
          [...tarefas].sort((a, b) => (a.prioridade === b.prioridade ? 0 : a.prioridade === 'alta' ? -1 : 1)).map((t) => (
            <View key={t.id} style={[styles.tarefaCard, t.prioridade === 'alta' && styles.tarefaCardAlta]}>
              {t.prioridade === 'alta' && <Text style={styles.tarefaTagAlta}>🔴 MUITO IMPORTANTE</Text>}
              <Text style={styles.tarefaTitulo}>{t.titulo}</Text>
              {t.setor && t.setor !== usuarioAtual.setor ? (
                <Text style={styles.tarefaPrazo}>Setor: {setores.find((x) => x.key === t.setor)?.nome ?? t.setor}</Text>
              ) : null}
              {!!t.descricao && <Text style={styles.tarefaDescricao}>{t.descricao.replace(/\n?ref giro:\S+/, '')}</Text>}
              {t.fotosReferencia?.length ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {t.fotosReferencia.map((u) => (
                    <Image key={u} source={{ uri: u }} style={{ width: 96, height: 72, borderRadius: 8, backgroundColor: '#E7E9F2' }} />
                  ))}
                </View>
              ) : null}
              {!!t.prazo && <Text style={styles.tarefaPrazo}>Prazo: {t.prazo}</Text>}
              {origemDaTarefa(t) && t.correcaoStatus ? (
                // Tarefa de checklist: em vez de "concluir com foto", abre a
                // Correção (trata cada "Não" e envia pra aprovação).
                <>
                  {t.correcaoStatus === 'devolvida' && (
                    <Text style={styles.tarefaDevolvida}>↩ Devolvida por {t.correcaoAvaliadaPor ?? 'quem fez o checklist'} — refazer os itens indicados</Text>
                  )}
                  <TouchableOpacity
                    style={[styles.btnConcluir, t.correcaoStatus === 'enviada' && styles.btnAguardando]}
                    onPress={() => setTarefaCorrecao(t)}
                  >
                    <Text style={[styles.btnConcluirTexto, t.correcaoStatus === 'enviada' && { color: '#8A4D0B' }]}>
                      {t.correcaoStatus === 'enviada'
                        ? '⏳ Aguardando aprovação · ver'
                        : t.correcaoStatus === 'devolvida'
                        ? 'Refazer correção'
                        : 'Realizar correção'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity
                  style={[styles.btnConcluir, concluindo === t.id && styles.btnConcluirDesabilitado]}
                  onPress={() => marcarConcluida(t)}
                  disabled={concluindo === t.id}
                >
                  <Text style={styles.btnConcluirTexto}>{concluindo === t.id ? 'Concluindo…' : 'Marcar como concluída'}</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>
      )}
      </>
    );
  }

  // Ferramentas do colaborador no ULVA 2.0, nos mesmos grupos do
  // administrador (só as que ele já podia usar; as escondidas pelo
  // administrador na aba Equipe do portal continuam escondidas).
  const pode = (chave: string) => !bloqueadas.includes(chave);
  const f = (nome: string, desc: string, icone: Ferramenta['icone'], tela: TelaFerramenta, chave: string | null = tela): Ferramenta[] =>
    chave && !pode(chave) ? [] : [{ nome, desc, icone, tela }];
  const gruposColaborador: Grupo[] = [
    {
      id: 'rotina', nome: 'Rotina da Loja', desc: 'Checklist, avisos e ocorrências', icone: 'check-circle', cor: '#2F7BFF', fundo: '#E3EDFF',
      ferramentas: [
        ...f('Checklist', 'Rotina do dia e avaliação de setor', 'check-square', 'checklist'),
        ...(somenteValidade ? [] : [
          ...f('Mural de Avisos', 'Comunicados para a equipe', 'bell', 'avisos'),
          ...f('Abrir ocorrência', 'Registros do dia a dia da loja', 'alert-triangle', 'ocorrencias', 'ocorrencia'),
        ]),
        ...(ehFrenteCaixa ? f('Mapa dos PDVs', 'Quem fica em cada caixa no dia', 'monitor', 'mapaPdv') : []),
        ...(!somenteValidade && escalasDoSetor.length ? f('Escala de folgas', 'Quem trabalha e quem folga no seu setor', 'calendar', 'escala5x2') : []),
      ],
    },
    {
      id: 'comercial', nome: 'Comercial', desc: 'Ofertas, preços e exposição dos produtos', icone: 'shopping-bag', cor: '#6A4BD6', fundo: '#ECE7FB',
      ferramentas: [
        ...(somenteValidade ? [] : [
          ...f('Ofertas', 'Ofertas da loja', 'tag', 'ofertas'),
          ...f('Chegou hoje', 'O que veio do CD e estava em falta', 'truck', 'chegadas'),
          ...f('Precificação', 'Bipar produto e imprimir etiqueta', 'dollar-sign', 'precificacao'),
        ]),
        ...f('Mapa da Loja', 'Planta da loja com fotos de cada trecho', 'map', 'mapaLoja'),
        ...f('Pontas e Pontos Extras', 'O que está em cada ponta', 'layers', 'pontasExtras'),
      ],
    },
    {
      id: 'resultados', nome: 'Resultados', desc: 'Perdas e desperdício do setor', icone: 'activity', cor: '#178553', fundo: '#DFF3E8',
      ferramentas: somenteValidade ? [] : f('Perdas e Desperdício', 'Quebra por setor e por produto', 'trending-down', 'perdas'),
    },
    {
      id: 'estoque', nome: 'Estoque', desc: 'Conferência, validade e consumo', icone: 'package', cor: '#0B7F8E', fundo: '#DDF2F4',
      ferramentas: [
        ...(!somenteValidade && podeConferir ? f('Conferência', 'Recebimento de mercadoria', 'clipboard', 'conferencias', 'conferencia') : []),
        ...f('Validade', 'Produtos perto de vencer', 'calendar', 'validade'),
        ...f('De olho na validade', 'Cliente achou produto vencido', 'eye', 'olhoValidade'),
        ...(!somenteValidade && ehFlv ? f('Pedidos', 'Pedidos do FLV', 'shopping-cart', 'pedidos') : []),
        ...(somenteValidade ? [] : f('Uso e Consumo', 'Retirada de material por setor', 'box', 'usoConsumo')),
        ...(somenteValidade ? [] : f('Ruptura', 'Produtos para repor e conferir', 'alert-octagon', 'rupturaTratativas')),
        ...(podeInventario ? f('Inventário', 'Contagem de estoque', 'list', 'inventario', null) : []),
      ],
    },
  ];

  // Frente de Caixa: só o que a encarregada usa no dia a dia (pedido do Lucas
  // em 30/11): Mapa dos PDVs, Mural de Avisos, De olho na validade e o atalho
  // Colaboradores (lá em cima).
  const gruposFrenteCaixa: Grupo[] = [
    {
      id: 'rotina', nome: 'Rotina da Loja', desc: 'Caixas do dia e avisos', icone: 'check-circle', cor: '#2F7BFF', fundo: '#E3EDFF',
      ferramentas: [
        ...f('Mapa dos PDVs', 'Quem fica em cada caixa no dia', 'monitor', 'mapaPdv'),
        ...f('Escala de folgas', 'Quem trabalha e quem folga, por dia, semana ou pessoa', 'calendar', 'escala5x2'),
        ...f('Mural de Avisos', 'Comunicados para a equipe', 'bell', 'avisos'),
      ],
    },
    {
      id: 'estoque', nome: 'Validade', desc: 'Cliente achou produto vencido', icone: 'eye', cor: '#0B7F8E', fundo: '#DDF2F4',
      ferramentas: f('De olho na validade', 'Cliente achou produto vencido', 'eye', 'olhoValidade'),
    },
  ];

  function abrirFerramenta(t: TelaFerramenta) {
    const mapa: Partial<Record<TelaFerramenta, typeof tela>> = {
      rupturaTratativas: 'rupturaTratativas',
      ocorrencias: 'ocorrencia',
      conferencias: 'conferencia',
      checklist: 'checklist',
      avisos: 'avisos',
      ofertas: 'ofertas',
      chegadas: 'chegadas',
      precificacao: 'precificacao',
      mapaLoja: 'mapaLoja',
      pontasExtras: 'pontasExtras',
      perdas: 'perdas',
      validade: 'validade',
      olhoValidade: 'olhoValidade',
      pedidos: 'pedidos',
      usoConsumo: 'usoConsumo',
      escalaFaltas: 'escalaFaltas',
      sobre: 'sobre',
      inventario: 'inventario',
      mapaPdv: 'mapaPdv',
      escala5x2: 'escala5x2',
    };
    const destino = mapa[t];
    if (destino) setTela(destino);
  }

  if (ulva2Liberado) {
    return (
      <InicioUlva2
        nome={usuarioAtual.nome}
        usandoNuvem
        podeVerDono
        podeUsarIA={false}
        qtdVencendo={carregandoResumo ? null : qtdValidadesSetor ?? 0}
        qtdUrgentes={qtdUrgentesSetor}
        grupoAberto={grupoAberto}
        onAbrirGrupo={setGrupoAberto}
        onAbrir={abrirFerramenta}
        onSair={confirmarSaida}
        testando={false}
        liberado
        grupos={ehFrenteCaixa ? gruposFrenteCaixa : gruposColaborador}
        selo={`Setor: ${nomeSetor}`}
        mostrarSeloDados={false}
        mostrarColaboradores={ehFrenteCaixa || (!somenteValidade && pode('escalaFaltas'))}
        conteudoExtra={
          <View style={{ gap: 14 }}>
            {blocoAvisos(true)}
            {blocoPrioridades(true)}
          </View>
        }
      />
    );
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={atualizandoTarefas}
          onRefresh={() => {
            setAtualizandoTarefas(true);
            carregarTarefas();
          }}
        />
      }
    >
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.greeting}>{saudacao()}, {usuarioAtual.nome}</Text>
            <View style={styles.sectorBadge}>
              <Text style={styles.sectorBadgeText}>Setor: {nomeSetor}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={confirmarSaida} style={styles.avatar}>
            <Image source={require('../../assets/icon.png')} style={styles.avatarImagem} />
          </TouchableOpacity>
        </View>

        <View style={styles.quoteCard}>
          <Text style={styles.quoteText}>"{frase}"</Text>
          <Text style={styles.quoteAuthor}>Frase do dia</Text>
        </View>
      </View>

      {blocoAvisos(false)}

      {!carregandoResumo && validadesProximas.length > 0 && (
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.gavetaCabecalho}
            onPress={() => setGavetaVencendoAberta((v) => !v)}
            activeOpacity={0.7}
          >
            <View style={styles.gavetaCabecalhoEsquerda}>
              <Feather name="chevron-right" size={16} color={colors.gray600} style={gavetaVencendoAberta ? styles.gavetaSetaAberta : undefined} />
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>Produtos vencendo</Text>
              <View style={[styles.gavetaBadge, validadesProximas.some((v) => diasRestantes(v.dataValidade) < 5) && styles.gavetaBadgeUrgente]}>
                <Text style={[styles.gavetaBadgeTexto, validadesProximas.some((v) => diasRestantes(v.dataValidade) < 5) && styles.gavetaBadgeTextoUrgente]}>
                  {validadesProximas.length}
                </Text>
              </View>
            </View>
            {gavetaVencendoAberta && (
              <TouchableOpacity onPress={() => setTela('validade')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={styles.verMaisTexto}>Ver todos ›</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>

          {gavetaVencendoAberta && (
            <View style={[styles.listCard, { marginTop: spacing.md }]}>
              {validadesProximas.map((v, i) => {
                const dias = diasRestantes(v.dataValidade);
                const status = statusPrazo(dias);
                return (
                  <View key={v.id} style={[styles.row, i !== validadesProximas.length - 1 && styles.rowBorder]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{dias < 5 ? '⚠ ' : ''}{v.produto}</Text>
                      <Text style={styles.rowSubtitle}>Vence em {formatarData(v.dataValidade)}</Text>
                    </View>
                    <View style={[styles.chipStatus, { backgroundColor: status.fundo }]}>
                      <Text style={[styles.chipStatusTexto, { color: status.cor }]}>{status.texto}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {blocoPrioridades(false)}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Acesso rápido</Text>
        <View style={styles.grid}>
          {(somenteValidade
            ? [
                { label: 'Checklist', icone: 'check-square' as const, chave: 'checklist', onPress: () => setTela('checklist') },
                { label: 'Validade', icone: 'calendar' as const, chave: 'validade', onPress: () => setTela('validade') },
                { label: 'De olho na validade', icone: 'eye' as const, chave: 'olhoValidade', onPress: () => setTela('olhoValidade') },
                { label: 'Mapa da Loja', icone: 'map' as const, chave: 'mapaLoja', onPress: () => setTela('mapaLoja') },
                { label: 'Pontas e Pontos Extras', icone: 'layers' as const, chave: 'pontasExtras', onPress: () => setTela('pontasExtras') },
                // Jornal de Ofertas: tile removido — o balão flutuante já
                // cobre esse acesso em qualquer tela.
                { label: 'Sobre', icone: 'info' as const, chave: null, onPress: () => setTela('sobre') },
              ]
            : [
                { label: 'Checklist', icone: 'check-square' as const, chave: 'checklist', onPress: () => setTela('checklist') },
                // "Colaboradores" agora é a tela de presença/falta por dia
                // (antiga "Faltas e Atestados"), aberta pra qualquer
                // colaborador logado — cada um só enxerga o próprio setor.
                // A tela antiga de cadastro (ColaboradoresScreen) ficou sem
                // tile por enquanto — inativa, mas o código continua aqui.
                { label: 'Colaboradores', icone: 'users' as const, chave: 'escalaFaltas', onPress: () => setTela('escalaFaltas') },
                { label: 'Precificação', icone: 'tag' as const, chave: 'precificacao', onPress: () => setTela('precificacao') },
                { label: 'Perdas e Desperdício', icone: 'trending-down' as const, chave: 'perdas', onPress: () => setTela('perdas') },
                { label: 'Validade', icone: 'calendar' as const, chave: 'validade', onPress: () => setTela('validade') },
                { label: 'De olho na validade', icone: 'eye' as const, chave: 'olhoValidade', onPress: () => setTela('olhoValidade') },
                { label: 'Ofertas', icone: 'tag' as const, chave: 'ofertas', onPress: () => setTela('ofertas') },
                { label: 'Chegou hoje', icone: 'truck' as const, chave: 'chegadas', onPress: () => setTela('chegadas') },
                { label: 'Uso e Consumo', icone: 'box' as const, chave: 'usoConsumo', onPress: () => setTela('usoConsumo') },
                { label: 'Ruptura', icone: 'alert-octagon' as const, chave: 'rupturaTratativas', onPress: () => setTela('rupturaTratativas') },
                { label: 'Inventário', icone: 'package' as const, chave: null, onPress: podeInventario ? () => setTela('inventario') : undefined },
                { label: 'Mural de Avisos', icone: 'bell' as const, chave: 'avisos', onPress: () => setTela('avisos') },
                { label: 'Abrir ocorrência', icone: 'alert-triangle' as const, chave: 'ocorrencia', onPress: () => setTela('ocorrencia') },
                ...(podeConferir
                  ? [{ label: 'Conferência', icone: 'clipboard' as const, chave: 'conferencia', onPress: () => setTela('conferencia') }]
                  : []),
                ...(ehFlv
                  ? [{ label: 'Pedidos', icone: 'shopping-cart' as const, chave: 'pedidos', onPress: () => setTela('pedidos') }]
                  : []),
                { label: 'Mapa da Loja', icone: 'map' as const, chave: 'mapaLoja', onPress: () => setTela('mapaLoja') },
                { label: 'Pontas e Pontos Extras', icone: 'layers' as const, chave: 'pontasExtras', onPress: () => setTela('pontasExtras') },
                // Jornal de Ofertas: tile removido — o balão flutuante já
                // cobre esse acesso em qualquer tela.
                { label: 'Sobre', icone: 'info' as const, chave: null, onPress: () => setTela('sobre') },
              ]
          )
            .filter((acao) => !acao.chave || !bloqueadas.includes(acao.chave))
            .map((acao) => (
            <TouchableOpacity key={acao.label} style={styles.tile} onPress={acao.onPress} disabled={!acao.onPress}>
              <View style={styles.tileDot}>
                <Feather name={acao.icone} size={17} color={colors.white} />
              </View>
              <Text style={styles.tileLabel}>{acao.label}</Text>
              {!acao.onPress && <Text style={styles.tileEmBreve}>Em breve</Text>}
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray50 },
  header: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray100, paddingTop: 56, paddingBottom: 24, paddingHorizontal: spacing.xl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 19, fontWeight: '700', color: colors.navy900 },
  sectorBadge: { backgroundColor: colors.navy700, borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 10, marginTop: 6, alignSelf: 'flex-start' },
  sectorBadgeText: { color: colors.white, fontSize: 11, fontWeight: '600' },
  avatar: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.gray100, overflow: 'hidden' },
  avatarImagem: { width: '100%', height: '100%' },
  quoteCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray100, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.xl },
  quoteText: { color: colors.navy900, fontSize: 13, fontWeight: '600' },
  quoteAuthor: { color: colors.gray400, fontSize: 11, marginTop: 4 },
  section: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  secaoUlva2: {},
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.gray900, marginBottom: spacing.md },
  verMaisTexto: { fontSize: 12.5, fontWeight: '700', color: colors.navy700 },
  gavetaCabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  gavetaCabecalhoEsquerda: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gavetaSetaAberta: { transform: [{ rotate: '90deg' }] },
  gavetaSetaCima: { transform: [{ rotate: '180deg' }] },
  gavetaCaixa: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.gray100 },
  gavetaCaixaUrgente: { borderColor: '#F3B4AE' },
  gavetaResumo: { fontSize: 11.5, color: colors.gray600, marginTop: 3 },
  gavetaBadge: { backgroundColor: colors.gray100, borderRadius: radius.full, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  gavetaBadgeUrgente: { backgroundColor: '#FBDEDC' },
  gavetaBadgeTexto: { fontSize: 11, fontWeight: '700', color: colors.gray600 },
  gavetaBadgeTextoUrgente: { color: colors.red500 },
  listCard: { backgroundColor: colors.white, borderRadius: radius.lg, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 12 },
  rowUrgente: { paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray100 },
  rowTitle: { fontSize: 13, fontWeight: '600', color: colors.gray900 },
  rowSubtitle: { fontSize: 11, color: colors.gray600, marginTop: 2 },
  chipStatus: { borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 9 },
  chipStatusTexto: { fontSize: 10, fontWeight: '700' },
  emptyCard: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg },
  emptyText: { color: colors.gray600, fontSize: 12, lineHeight: 18 },
  erroCard: { backgroundColor: '#FBDEDC', borderRadius: radius.lg, padding: spacing.lg },
  erroText: { color: colors.red500, fontSize: 12, lineHeight: 18 },
  tarefaCard: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md },
  tarefaCardAlta: { borderWidth: 1, borderColor: '#F3B4AE' },
  tarefaTagAlta: { fontSize: 10, fontWeight: '700', color: colors.red500, marginBottom: 6, letterSpacing: 0.3 },
  tarefaTitulo: { fontSize: 14, fontWeight: '700', color: colors.gray900 },
  tarefaDescricao: { fontSize: 12.5, color: colors.gray600, marginTop: 6, lineHeight: 18 },
  tarefaPrazo: { fontSize: 11, color: colors.gray400, marginTop: 8 },
  btnConcluir: { backgroundColor: colors.green500, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', marginTop: spacing.md },
  btnConcluirDesabilitado: { opacity: 0.6 },
  btnConcluirTexto: { color: colors.white, fontSize: 12.5, fontWeight: '700' },
  btnAguardando: { backgroundColor: '#FFF1DC' },
  tarefaDevolvida: { fontSize: 12, fontWeight: '700', color: colors.red500, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { width: '47%', backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg },
  tileDot: { width: 34, height: 34, borderRadius: radius.full, backgroundColor: colors.navy700, marginBottom: spacing.md, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 12, fontWeight: '600', color: colors.gray900 },
  tileEmBreve: { fontSize: 9.5, fontWeight: '700', color: colors.gray400, marginTop: 4, textTransform: 'uppercase' },
});
