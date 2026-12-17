import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image, Alert, BackHandler } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { Validade, buscarTodasValidades } from '../data/validadeApi';
import { diasRestantes, formatarData, statusPrazo } from '../lib/validadeUtils';
import ChatIAScreen from './ChatIAScreen';
import TarefasAdminScreen from './TarefasAdminScreen';
import PerdasAdminScreen from './PerdasAdminScreen';
import ValidadeScreen from './ValidadeScreen';
import InventarioScreen from './InventarioScreen';
import AvisosScreen from './AvisosScreen';
import SobreScreen from './SobreScreen';
import OcorrenciaAdminScreen from './OcorrenciaAdminScreen';
import ConferenciaScreen from './ConferenciaScreen';
import PedidosScreen from './PedidosScreen';
import PedidoFlvScreen from './PedidoFlvScreen';
import EstoqueLojaScreen from './EstoqueLojaScreen';
import PainelResultadosScreen from './PainelResultadosScreen';
import VendasScreen from './VendasScreen';
import MapaLojaScreen from './MapaLojaScreen';
import PontasExtrasScreen from './PontasExtrasScreen';
import JornalOfertasScreen from './JornalOfertasScreen';
import ChecklistHubScreen from './ChecklistHubScreen';
import VisitaTecnicaScreen from './VisitaTecnicaScreen';
import VisitaSupervisorScreen from './VisitaSupervisorScreen';
import GiroProdutosScreen from './GiroProdutosScreen';
import VendasLojaScreen from './VendasLojaScreen';
import PesquisaPrecoScreen from './PesquisaPrecoScreen';
import RupturaScreen from './RupturaScreen';
import RupturaTratativasScreen from './RupturaTratativasScreen';
import ColaboradoresScreen from './ColaboradoresScreen';
import EscalaFaltaAtestadoScreen from './EscalaFaltaAtestadoScreen';
import Escala5x2Screen from './Escala5x2Screen';
import EscalaSetorScreen, { TODOS_SETORES } from './EscalaSetorScreen';
import MapaPdvScreen from './MapaPdvScreen';
import PrecificacaoScreen from './PrecificacaoScreen';
import UsoConsumoScreen from './UsoConsumoScreen';
import OfertasHubScreen from './OfertasHubScreen';
import ChegadasScreen from './ChegadasScreen';
import OlhoValidadeScreen from './OlhoValidadeScreen';
import VendaDiaScreen from './VendaDiaScreen';
import RelatorioMensalScreen from './RelatorioMensalScreen';
import BuscaProdutoScreen from './BuscaProdutoScreen';
import ResultadosInventarioScreen from './ResultadosInventarioScreen';
import ConferenciaEncarteScreen from './ConferenciaEncarteScreen';
import ItensFocoScreen from './ItensFocoScreen';
import InicioUlva2, { GrupoId, GRUPOS_ULVA2 } from './InicioUlva2';
import RelatorioDiarioScreen from './RelatorioDiarioScreen';
import * as Notifications from 'expo-notifications';
import {
  podeTestarUlva2,
  buscarUlva2Liberado,
  ulva2LiberadoEmCache,
  definirUlva2Liberado,
  usarVersaoAntiga,
  definirUsarVersaoAntiga,
} from '../data/ulva2Flag';
import { ehDonoMatricula } from '../data/donos';
import ContagemFocoScreen from './ContagemFocoScreen';
import MeuDiaScreen from './MeuDiaScreen';
import { podeVerMeuDia } from '../data/meuDiaApi';

// Aba de chat com a IA visível só nesse login específico (Lucas), não pros
// demais administradores. Identificado pela matrícula (e não pelo id),
// porque o id muda de formato ao migrar para o Supabase.
// Lucas e Rodrigo (ver src/data/donos.ts).
// Giro de Produtos: Lucas, Rodrigo e Valmir.
const MATRICULAS_GIRO = ['7990353', '9728010', '9728646', '999999'];

export default function HomeAdminScreen() {
  const { usuarioAtual, logout, usandoNuvem } = useAuth();
  const [tela, setTela] = useState<
    | 'home'
    | 'chatIA'
    | 'tarefas'
    | 'perdas'
    | 'validade'
    | 'inventario'
    | 'avisos'
    | 'sobre'
    | 'ocorrencias'
    | 'conferencias'
    | 'pedidos'
    | 'pedidoFlv'
    | 'estoqueLoja'
    | 'painelResultados'
    | 'vendas'
    | 'giro'
    | 'vendasLoja'
    | 'pesquisaPreco'
    | 'mapaLoja'
    | 'pontasExtras'
    | 'jornalOfertas'
    | 'checklist'
    | 'visitaTecnica'
    | 'visitaSupervisor'
    | 'relatorioDiario'
    | 'colaboradores'
    | 'escalaFaltas'
    | 'precificacao'
    | 'usoConsumo'
    | 'ofertas'
    | 'chegadas'
    | 'olhoValidade'
    | 'vendaDia'
    | 'relatorioMensal'
    | 'conferenciaFolheto'
    | 'itensFoco'
    | 'contagemFoco'
    | 'buscaProduto'
    | 'resultadosInventario'
    | 'ruptura'
    | 'rupturaTratativas'
    | 'escala5x2'
    | 'escalaSetores'
    | 'mapaPdv'
    | 'meuDia'
  >('home');

  // Relatório diário (só do Lucas): a notificação "Relatório pronto" traz
  // { tela: 'relatorioDiario', dia } — tocar nela abre o relatório e já
  // a tela de compartilhar o PDF.
  const [diaRelatorio, setDiaRelatorio] = useState<string | null>(null);
  const [relatorioPelaNotificacao, setRelatorioPelaNotificacao] = useState(false);
  const ehDono = ehDonoMatricula(usuarioAtual?.matricula);
  useEffect(() => {
    if (!ehDono) return;
    const abrir = (resp: Notifications.NotificationResponse | null) => {
      const dados: any = resp?.notification?.request?.content?.data;
      if (dados?.tela === 'relatorioDiario') {
        setDiaRelatorio(typeof dados.dia === 'string' ? dados.dia : null);
        setRelatorioPelaNotificacao(true);
        setTela('relatorioDiario');
      }
    };
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (r) {
          abrir(r);
          Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
        }
      })
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(abrir);
    return () => sub.remove();
  }, [ehDono]);

  // ULVA 2.0: ferramentas agrupadas. Até ser liberado (system_config
  // 'ulva2_liberado'), só quem está em MATRICULAS_TESTE_ULVA2 vê.
  const [grupoAberto, setGrupoAberto] = useState<GrupoId | null>(null);
  const [ulva2Liberado, setUlva2Liberado] = useState(false);
  const [versaoAntiga, setVersaoAntiga] = useState(false);
  useEffect(() => {
    let vivo = true;
    ulva2LiberadoEmCache().then((v) => vivo && setUlva2Liberado(v));
    buscarUlva2Liberado().then((v) => vivo && setUlva2Liberado(v));
    usarVersaoAntiga().then((v) => vivo && setVersaoAntiga(v));
    return () => {
      vivo = false;
    };
  }, []);

  // Seta/gesto nativo de voltar do Android: sem isso, como as telas aqui não
  // usam uma pilha de navegação, o Android trata o botão físico como "sair
  // do app" em qualquer tela. Interceptamos e fazemos a mesma coisa que o
  // botão "‹ Voltar" de cada tela — volta pra Home. Só na própria Home é que
  // deixamos o comportamento padrão do Android acontecer (fechar o app).
  useEffect(() => {
    const aoVoltar = () => {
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
  }, [tela, grupoAberto]);

  const [validades, setValidades] = useState<Validade[]>([]);
  const [carregandoValidades, setCarregandoValidades] = useState(true);
  // "Produtos vencendo" agora é uma gaveta retrátil pra deixar a Home mais
  // limpa — começa fechada, o administrador abre quando quiser conferir.
  const [gavetaVencendoAberta, setGavetaVencendoAberta] = useState(false);

  useEffect(() => {
    if (!usuarioAtual) return;
    buscarTodasValidades()
      .then(setValidades)
      .catch(() => {})
      .finally(() => setCarregandoValidades(false));
  }, [usuarioAtual?.id]);

  if (!usuarioAtual) return null;

  function confirmarSaida() {
    Alert.alert('Sair da conta?', 'Você vai precisar entrar de novo com matrícula e senha.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: logout },
    ]);
  }

  // Chat com a IA: por enquanto só o Lucas.
  const podeUsarChatIA = String(usuarioAtual.matricula) === '7990353';
  const top5Vencendo = [...validades]
    .sort((a, b) => (a.dataValidade < b.dataValidade ? -1 : 1))
    .slice(0, 5);
  const qtdUrgentes = validades.filter((v) => diasRestantes(v.dataValidade) < 5).length;

  const testandoUlva2 = podeTestarUlva2(usuarioAtual.matricula);
  const mostrarUlva2 = (ulva2Liberado || testandoUlva2) && !(testandoUlva2 && versaoAntiga);

  function alternarLiberacaoUlva2() {
    const liberar = !ulva2Liberado;
    Alert.alert(
      liberar ? 'Liberar o ULVA 2.0 para todos?' : 'Esconder o ULVA 2.0?',
      liberar
        ? 'Todos os administradores passam a ver o Início novo na próxima vez que abrirem o app.'
        : 'Os outros administradores voltam para o Início antigo. Você continua vendo a prévia.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: liberar ? 'Liberar' : 'Esconder',
          onPress: () =>
            definirUlva2Liberado(liberar)
              .then(() => setUlva2Liberado(liberar))
              .catch(() => Alert.alert('Não deu certo', 'Verifique a internet e tente de novo.')),
        },
      ],
    );
  }

  function trocarVersao(antiga: boolean) {
    setVersaoAntiga(antiga);
    setGrupoAberto(null);
    definirUsarVersaoAntiga(antiga);
  }

  // Meu Dia: aba pessoal SÓ do Lucas (finanças, contas, agenda). Nunca
  // liberar para outra pessoa — nem para os outros donos. Ver meuDiaApi.ts.
  const veMeuDia = podeVerMeuDia(usuarioAtual.matricula);
  if (tela === 'meuDia' && veMeuDia) {
    return <MeuDiaScreen onVoltar={() => setTela('home')} />;
  }

  if (tela === 'chatIA') {
    return <ChatIAScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'tarefas') {
    return <TarefasAdminScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'perdas') {
    return <PerdasAdminScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'validade') {
    return <ValidadeScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'inventario') {
    return <InventarioScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'avisos') {
    return <AvisosScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'sobre') {
    return <SobreScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'ocorrencias') {
    return <OcorrenciaAdminScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'conferencias') {
    // Antes era só leitura (ConferenciaAdminScreen); agora o administrador
    // também consegue criar e conduzir a conferência, igual o encarregado.
    return <ConferenciaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'pedidos') {
    return <PedidosScreen onVoltar={() => setTela('home')} setorPedido="flv" />;
  }
  if (tela === 'pedidoFlv') {
    return <PedidoFlvScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'estoqueLoja') {
    return <EstoqueLojaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'painelResultados') {
    // Só existe dentro do HomeAdminScreen — quem não é admin nunca vê essa
    // opção (ver HomeColaboradorScreen), então o acesso já é restrito. O
    // seletor de setor (FLV, Açougue, ...) fica dentro do próprio painel.
    return <PainelResultadosScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'vendas') {
    return <VendasScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'rupturaTratativas') {
    return <RupturaTratativasScreen modo="gerencia" onVoltar={() => setTela('home')} />;
  }
  if (tela === 'ruptura') {
    return <RupturaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'pesquisaPreco') {
    return <PesquisaPrecoScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'vendasLoja') {
    return <VendasLojaScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'giro') {
    return <GiroProdutosScreen onVoltar={() => setTela('home')} />;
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
    return <ChecklistHubScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'visitaTecnica') {
    return (
      <VisitaTecnicaScreen
        usuarioNome={usuarioAtual?.nome ?? ''}
        usuarioMatricula={usuarioAtual?.matricula ?? null}
        onVoltar={() => setTela('home')}
      />
    );
  }
  if (tela === 'relatorioDiario') {
    return (
      <RelatorioDiarioScreen
        diaInicial={diaRelatorio}
        compartilharAoAbrir={relatorioPelaNotificacao}
        onVoltar={() => {
          setRelatorioPelaNotificacao(false);
          setDiaRelatorio(null);
          setTela('home');
        }}
      />
    );
  }
  if (tela === 'visitaSupervisor') {
    return (
      <VisitaSupervisorScreen
        usuarioNome={usuarioAtual?.nome ?? ''}
        usuarioMatricula={usuarioAtual?.matricula ?? null}
        onVoltar={() => setTela('home')}
      />
    );
  }
  if (tela === 'colaboradores') {
    return <ColaboradoresScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'escalaFaltas') {
    return <EscalaFaltaAtestadoScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'escalaSetores') {
    return <EscalaSetorScreen onVoltar={() => setTela('home')} setores={TODOS_SETORES} />;
  }
  if (tela === 'escala5x2') {
    return <Escala5x2Screen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'mapaPdv') {
    return <MapaPdvScreen onVoltar={() => setTela('home')} />;
  }
    if (tela === 'precificacao') {
    return <PrecificacaoScreen onVoltar={() => setTela('home')} />;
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
  if (tela === 'resultadosInventario') {
    return <ResultadosInventarioScreen onVoltar={() => setTela('home')} />;
  }
  if (tela === 'vendaDia') {
    return <VendaDiaScreen onVoltar={() => setTela('home')} />;
  }
  // Busca produto: por enquanto só o Lucas.
  if (tela === 'buscaProduto' && ehDono) {
    return <BuscaProdutoScreen onVoltar={() => setTela('home')} />;
  }
  // Conferência folheto (Rotina da Loja): por enquanto só o Lucas.
  if (tela === 'conferenciaFolheto' && ehDono) {
    return <ConferenciaEncarteScreen onVoltar={() => setTela('home')} />;
  }
  // Itens Foco (lista do supervisor): mesma trava da Conferência folheto.
  if (tela === 'itensFoco' && ehDono) {
    return <ItensFocoScreen onVoltar={() => setTela('home')} />;
  }
  // Contagem nas lojas (itens foco, link + acompanhamento): donos e supervisor.
  if (tela === 'contagemFoco' && ehDono) {
    return <ContagemFocoScreen onVoltar={() => setTela('home')} />;
  }
  // Relatório mensal: só o Lucas (mesma trava do Relatório diário).
  if (tela === 'relatorioMensal' && ehDono) {
    return <RelatorioMensalScreen onVoltar={() => setTela('home')} />;
  }

  if (mostrarUlva2) {
    return (
      <InicioUlva2
        nome={usuarioAtual.nome}
        usandoNuvem={usandoNuvem}
        podeVerDono={MATRICULAS_GIRO.includes(String(usuarioAtual.matricula))}
        mostrarBuscaProduto={ehDono}
        grupos={
          ehDono
            ? GRUPOS_ULVA2.map((g) =>
                g.id === 'resultados'
                  ? { ...g, ferramentas: [{ nome: 'Relatório diário', desc: 'Venda, meta, folgas e quebra — PDF', icone: 'file-text', tela: 'relatorioDiario' }, { nome: 'Relatório mensal', desc: 'Meta, caixas, horários, quebras, turnover e PDF', icone: 'file-text', tela: 'relatorioMensal' }, ...g.ferramentas] }
                  : g.id === 'rotina'
                    ? { ...g, ferramentas: [{ nome: 'Conferência folheto', desc: 'OK, ruptura e sem explosivo + relatório no WhatsApp', icone: 'clipboard', tela: 'conferenciaFolheto' }, { nome: 'Itens Foco', desc: 'Lista do supervisor: conferência, rota no mapa e estoque no CD', icone: 'target', tela: 'itensFoco' }, { nome: 'Contagem nas lojas', desc: 'Manda o link dos itens foco e acompanha cada loja em tempo real', icone: 'radio', tela: 'contagemFoco' }, ...g.ferramentas] }
                    : g,
              )
            : undefined
        }
        conteudoExtra={
          veMeuDia ? (
            <TouchableOpacity style={styles.meuDiaCard} onPress={() => setTela('meuDia')} activeOpacity={0.8}>
              <View style={styles.meuDiaIcone}>
                <MaterialCommunityIcons name="white-balance-sunny" size={26} color="#1F9D63" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.meuDiaTitulo}>Meu Dia</Text>
                <Text style={styles.meuDiaDesc}>Economia, contas, agenda e cozinha · só você vê</Text>
              </View>
              <MaterialCommunityIcons name="lock-outline" size={20} color="#8A93A3" />
            </TouchableOpacity>
          ) : undefined
        }
        podeUsarIA={podeUsarChatIA}
        qtdVencendo={carregandoValidades ? null : validades.length}
        qtdUrgentes={qtdUrgentes}
        grupoAberto={grupoAberto}
        onAbrirGrupo={setGrupoAberto}
        onAbrir={(t) => setTela(t)}
        onSair={confirmarSaida}
        testando={testandoUlva2}
        liberado={ulva2Liberado}
        onVersaoAntiga={testandoUlva2 ? () => trocarVersao(true) : undefined}
        onAlternarLiberacao={testandoUlva2 ? alternarLiberacaoUlva2 : undefined}
      />
    );
  }

  return (
    <ScrollView style={styles.flex} contentContainerStyle={{ paddingBottom: 40 }}>
      {testandoUlva2 && (
        <TouchableOpacity style={styles.voltarUlva2} onPress={() => trocarVersao(false)}>
          <Text style={styles.voltarUlva2Texto}>✨ Ver o ULVA 2.0</Text>
        </TouchableOpacity>
      )}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.greeting}>Olá, {usuarioAtual.nome}</Text>
            <View style={styles.badgeRow}>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>Administrador — acesso total</Text>
              </View>
              <View style={[styles.dadosBadge, usandoNuvem ? styles.dadosBadgeNuvem : styles.dadosBadgeLocal]}>
                <Text style={styles.dadosBadgeText}>{usandoNuvem ? '☁ Dados na nuvem' : '📱 Dados só neste celular'}</Text>
              </View>
            </View>
          </View>
          <TouchableOpacity onPress={confirmarSaida} style={styles.avatar}>
            <Image source={require('../../assets/icon.png')} style={styles.avatarImagem} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity
          style={styles.gavetaCabecalho}
          onPress={() => setGavetaVencendoAberta((v) => !v)}
          activeOpacity={0.7}
        >
          <View style={styles.gavetaCabecalhoEsquerda}>
            <Feather name="chevron-right" size={16} color={colors.gray600} style={gavetaVencendoAberta ? styles.gavetaSetaAberta : undefined} />
            <Text style={styles.sectionTitle}>Produtos vencendo</Text>
            {!carregandoValidades && validades.length > 0 && (
              <View style={[styles.gavetaBadge, qtdUrgentes > 0 && styles.gavetaBadgeUrgente]}>
                <Text style={[styles.gavetaBadgeTexto, qtdUrgentes > 0 && styles.gavetaBadgeTextoUrgente]}>
                  {validades.length}
                </Text>
              </View>
            )}
          </View>
          {gavetaVencendoAberta && validades.length > 0 && (
            <TouchableOpacity onPress={() => setTela('validade')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={styles.verMaisTexto}>Ver todos ›</Text>
            </TouchableOpacity>
          )}
        </TouchableOpacity>

        {gavetaVencendoAberta && (
          <View style={[styles.listCard, { marginTop: spacing.md }]}>
            {carregandoValidades ? (
              <ActivityIndicator color={colors.navy700} style={{ paddingVertical: spacing.xl }} />
            ) : top5Vencendo.length === 0 ? (
              <Text style={styles.vazioProdutosTexto}>Nenhum produto com validade cadastrado ainda.</Text>
            ) : (
              top5Vencendo.map((v, i) => {
                const dias = diasRestantes(v.dataValidade);
                const status = statusPrazo(dias);
                return (
                  <View key={v.id} style={[styles.row, i !== top5Vencendo.length - 1 && styles.rowBorder]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{dias < 5 ? '⚠ ' : ''}{v.produto}</Text>
                      <Text style={styles.rowSubtitle}>Vence em {formatarData(v.dataValidade)}</Text>
                    </View>
                    <View style={[styles.chipStatus, { backgroundColor: status.fundo }]}>
                      <Text style={[styles.chipStatusTexto, { color: status.cor }]}>{status.texto}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Ações rápidas</Text>
        <View style={styles.grid}>
          {[
            // "Checklist" agora junta as duas ferramentas que antes eram abas
            // separadas (rotina do dia + avaliação de setor) — ver
            // ChecklistHubScreen.tsx.
            { label: 'Checklist', icone: 'check-square' as const, onPress: () => setTela('checklist') },
            { label: 'Ofertas', icone: 'tag' as const, onPress: () => setTela('ofertas') },
            { label: 'Chegou hoje', icone: 'truck' as const, onPress: () => setTela('chegadas') },
            // Checklist do Técnico Veterinário (Boas Práticas) — o próprio
            // veterinário cai direto nessa tela ao logar; aqui é o acesso do
            // administrador pra acompanhar/testar.
            { label: 'Visita Técnica', icone: 'shield' as const, onPress: () => setTela('visitaTecnica') },
            { label: 'Visita Supervisor', icone: 'user-check' as const, onPress: () => setTela('visitaSupervisor') },
            // "Colaboradores" agora abre a tela de presença/falta por dia
            // (antiga "Faltas e Atestados"); a tela antiga de cadastro
            // (ColaboradoresScreen) ficou sem tile por enquanto — inativa,
            // mas o código continua aqui se precisar reativar depois.
            { label: 'Colaboradores', icone: 'users' as const, onPress: () => setTela('escalaFaltas') },
                  { label: 'Precificação', icone: 'tag' as const, onPress: () => setTela('precificacao') },
            { label: 'Pesquisa de Preço', icone: 'search' as const, onPress: () => setTela('pesquisaPreco') },
            { label: 'Criar tarefa', icone: 'edit-3' as const, onPress: () => setTela('tarefas') },
            { label: 'Perdas e Desperdício', icone: 'trending-down' as const, onPress: () => setTela('perdas') },
            { label: 'Validade', icone: 'calendar' as const, onPress: () => setTela('validade') },
            { label: 'De olho na validade', icone: 'eye' as const, onPress: () => setTela('olhoValidade') },
            { label: 'Inventário', icone: 'package' as const, onPress: () => setTela('inventario') },
            { label: 'Ruptura', icone: 'alert-octagon' as const, onPress: () => setTela('ruptura'), somenteDono: true },
            { label: 'Estoque Loja', icone: 'archive' as const, onPress: () => setTela('estoqueLoja') },
            { label: 'Uso e Consumo', icone: 'box' as const, onPress: () => setTela('usoConsumo') },
            { label: 'Mural de Avisos', icone: 'bell' as const, onPress: () => setTela('avisos') },
            { label: 'Ocorrências', icone: 'alert-triangle' as const, onPress: () => setTela('ocorrencias') },
            { label: 'Conferência', icone: 'clipboard' as const, onPress: () => setTela('conferencias') },
            { label: 'Pedidos', icone: 'shopping-cart' as const, onPress: () => setTela('pedidos') },
            { label: 'Pedido FLV', icone: 'shopping-cart' as const, onPress: () => setTela('pedidoFlv') },
            { label: 'Painel Resultados', icone: 'bar-chart-2' as const, onPress: () => setTela('painelResultados') },
            { label: 'Resultados de inventário', icone: 'award' as const, onPress: () => setTela('resultadosInventario') },
            { label: 'Vendas da Loja', icone: 'pie-chart' as const, onPress: () => setTela('vendasLoja'), somenteDono: true },
            { label: 'Venda do dia', icone: 'calendar' as const, onPress: () => setTela('vendaDia'), somenteDono: true },
            ...(ehDono ? [{ label: 'Relatório mensal', icone: 'file-text' as const, onPress: () => setTela('relatorioMensal') }] : []),
            ...(ehDono ? [{ label: 'Conferência folheto', icone: 'clipboard' as const, onPress: () => setTela('conferenciaFolheto') }] : []),
            ...(ehDono ? [{ label: 'Itens Foco', icone: 'target' as const, onPress: () => setTela('itensFoco') }] : []),
            ...(ehDono ? [{ label: 'Contagem nas lojas', icone: 'radio' as const, onPress: () => setTela('contagemFoco') }] : []),
            { label: 'Vendas', icone: 'trending-up' as const, onPress: () => setTela('vendas') },
            // Produtos sem venda / parados, por setor → subcategoria.
            // Por enquanto só Lucas e Rodrigo (MATRICULAS_GIRO) — pra liberar
            // pros demais admins, é só tirar o "somenteDono".
            { label: 'Giro de Produtos', icone: 'refresh-cw' as const, onPress: () => setTela('giro'), somenteDono: true },
            { label: 'Mapa da Loja', icone: 'map' as const, onPress: () => setTela('mapaLoja') },
            { label: 'Pontas e Pontos Extras', icone: 'layers' as const, onPress: () => setTela('pontasExtras') },
            // Jornal de Ofertas: tile removido — o balão flutuante
            // (JornalOfertasFlutuante, ver App.tsx) já cobre esse acesso em
            // qualquer tela, então essa aba ficava redundante.
            { label: 'Sobre', icone: 'info' as const, onPress: () => setTela('sobre') },
          ]
            .filter((acao: { somenteDono?: boolean }) => !acao.somenteDono || MATRICULAS_GIRO.includes(String(usuarioAtual.matricula)))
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

      {podeUsarChatIA && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Só pra você</Text>
          {veMeuDia && (
            <TouchableOpacity style={[styles.meuDiaCard, { marginTop: spacing.md, marginBottom: spacing.md }]} onPress={() => setTela('meuDia')}>
              <View style={styles.meuDiaIcone}>
                <MaterialCommunityIcons name="white-balance-sunny" size={26} color="#1F9D63" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.meuDiaTitulo}>Meu Dia</Text>
                <Text style={styles.meuDiaDesc}>Economia, contas, agenda e cozinha</Text>
              </View>
              <MaterialCommunityIcons name="lock-outline" size={20} color="#8A93A3" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.chatIACard} onPress={() => setTela('chatIA')}>
            <View style={styles.tileDot}>
              <Feather name="message-circle" size={17} color={colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Falar com a IA</Text>
              <Text style={styles.rowSubtitle}>Tire dúvidas sobre o projeto direto pelo celular</Text>
            </View>
            <Text style={styles.chatIASeta}>›</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.gray50 },
  header: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray100, paddingTop: 56, paddingBottom: 24, paddingHorizontal: spacing.xl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 19, fontWeight: '700', color: colors.navy900 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  roleBadge: { backgroundColor: colors.navy900, borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 10, alignSelf: 'flex-start' },
  roleBadgeText: { color: colors.white, fontSize: 11, fontWeight: '600' },
  dadosBadge: { borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 10, alignSelf: 'flex-start' },
  dadosBadgeNuvem: { backgroundColor: '#DCF2E7' },
  dadosBadgeLocal: { backgroundColor: '#FBEBD4' },
  dadosBadgeText: { fontSize: 11, fontWeight: '600', color: colors.gray900 },
  avatar: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.gray100, overflow: 'hidden' },
  avatarImagem: { width: '100%', height: '100%' },
  section: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.gray900 },
  verMaisTexto: { fontSize: 12.5, fontWeight: '700', color: colors.navy700 },
  gavetaCabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  gavetaCabecalhoEsquerda: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gavetaSetaAberta: { transform: [{ rotate: '90deg' }] },
  gavetaBadge: { backgroundColor: colors.gray100, borderRadius: radius.full, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  gavetaBadgeUrgente: { backgroundColor: '#FBDEDC' },
  gavetaBadgeTexto: { fontSize: 11, fontWeight: '700', color: colors.gray600 },
  gavetaBadgeTextoUrgente: { color: colors.red500 },
  listCard: { backgroundColor: colors.white, borderRadius: radius.lg, paddingHorizontal: spacing.lg },
  vazioProdutosTexto: { fontSize: 12.5, color: colors.gray600, paddingVertical: spacing.lg, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray100 },
  rowTitle: { fontSize: 13, fontWeight: '600', color: colors.gray900 },
  rowSubtitle: { fontSize: 11, color: colors.gray600, marginTop: 2 },
  chipStatus: { borderRadius: radius.full, paddingVertical: 3, paddingHorizontal: 9 },
  chipStatusTexto: { fontSize: 10, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { width: '47%', backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg },
  tileDot: { width: 34, height: 34, borderRadius: radius.full, backgroundColor: colors.navy700, marginBottom: spacing.md, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 12, fontWeight: '600', color: colors.gray900 },
  tileEmBreve: { fontSize: 9.5, fontWeight: '700', color: colors.gray400, marginTop: 4, textTransform: 'uppercase' },
  chatIACard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  chatIASeta: { fontSize: 20, color: colors.gray400 },
  meuDiaCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 3, shadowColor: '#0E1B2C', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  meuDiaIcone: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#E3F5EC', alignItems: 'center', justifyContent: 'center' },
  meuDiaTitulo: { fontWeight: '800', fontSize: 15, color: '#0E1B2C' },
  meuDiaDesc: { fontSize: 12.5, color: '#5B6577', marginTop: 2 },
  voltarUlva2: { position: 'absolute', top: 14, right: 16, zIndex: 2, backgroundColor: colors.navy900, borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 12 },
  voltarUlva2Texto: { color: colors.white, fontSize: 12, fontWeight: '700' },
});
