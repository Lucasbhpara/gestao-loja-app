import React, { useState } from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Updates from 'expo-updates';

// Botão "Atualizar app" da tela de login: procura a atualização mais nova
// publicada (OTA), baixa e reinicia o app na hora — sem precisar fechar e
// abrir duas vezes.
type Estado = { tipo: 'parado' } | { tipo: 'procurando' } | { tipo: 'baixando' } | { tipo: 'ok'; msg: string } | { tipo: 'erro'; msg: string };

export default function BotaoAtualizarApp({ cor = '#9FB0C8', destaque = '#2F7BFF' }: { cor?: string; destaque?: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'parado' });
  const ocupado = estado.tipo === 'procurando' || estado.tipo === 'baixando';

  async function atualizar() {
    if (ocupado) return;
    if (__DEV__ || !Updates.isEnabled) {
      setEstado({ tipo: 'erro', msg: 'Atualização automática não está disponível nesta versão do app.' });
      return;
    }
    try {
      setEstado({ tipo: 'procurando' });
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        setEstado({ tipo: 'ok', msg: 'Seu app já está na versão mais nova ✅' });
        return;
      }
      setEstado({ tipo: 'baixando' });
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync(); // reinicia já com a versão nova
    } catch (e: any) {
      setEstado({ tipo: 'erro', msg: 'Não consegui atualizar agora. Confira a internet e tente de novo.' });
    }
  }

  const rotulo = estado.tipo === 'procurando' ? 'Procurando atualização…' : estado.tipo === 'baixando' ? 'Baixando e reiniciando…' : 'Atualizar app';

  return (
    <View style={s.caixa}>
      <TouchableOpacity style={[s.botao, { borderColor: destaque }]} onPress={atualizar} disabled={ocupado} activeOpacity={0.8}>
        {ocupado ? <ActivityIndicator size="small" color={destaque} /> : <Feather name="refresh-cw" size={15} color={destaque} />}
        <Text style={[s.texto, { color: destaque }]}>{rotulo}</Text>
      </TouchableOpacity>
      {estado.tipo === 'ok' || estado.tipo === 'erro' ? (
        <Text style={[s.msg, { color: estado.tipo === 'erro' ? '#FF8A80' : cor }]}>{estado.msg}</Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { alignItems: 'center', marginTop: 18, gap: 8 },
  botao: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 18 },
  texto: { fontSize: 13, fontWeight: '700' },
  msg: { fontSize: 12, textAlign: 'center' },
});
