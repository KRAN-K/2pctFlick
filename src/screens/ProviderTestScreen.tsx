import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { TMDBService } from '@/src/services/TMDBService';
import { PluginRepository } from '@/src/services/providers/PluginRepository';
import type { ProviderStreamCandidate } from '@/src/services/providers/ProviderModels';
import type { RootStackParamList } from '@/src/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProviderTest'>;
const DEFAULT_TMDB_ID = '693134'; // Dune: Part Two (2024)

const qualityRank = (quality?: string) => {
  const value = String(quality || '').toLowerCase();
  if (value.includes('2160') || value.includes('4k')) return 4;
  if (value.includes('1080')) return 3;
  if (value.includes('720')) return 2;
  if (value.includes('480')) return 1;
  return 0;
};

export const ProviderTestScreen = ({ navigation }: Props) => {
  const [tmdbId, setTmdbId] = useState(DEFAULT_TMDB_ID);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Ready. Long-press the Stats greeting to open this test screen.');
  const [candidates, setCandidates] = useState<ProviderStreamCandidate[]>([]);

  const run = async () => {
    const id = Number(tmdbId.trim());
    if (!Number.isSafeInteger(id) || id <= 0) {
      setStatus('Enter a valid numeric TMDB movie ID.');
      return;
    }
    setBusy(true);
    setCandidates([]);
    setStatus('Loading TMDB metadata and running 4KHDHub…');
    console.log('[ProviderPoC] START tmdbId=' + id);
    try {
      const details = await TMDBService.getMovieDetails(id);
      const year = details.release_date?.slice(0, 4) || '';
      const streams = await PluginRepository.resolve4KHDHub({
        tmdbId: id,
        mediaType: 'movie',
        title: details.title,
        year,
        originalLanguage: 'en',
      });
      setCandidates(streams);
      console.log('[ProviderPoC] RESULTS', JSON.stringify(streams.map((s) => ({
        name: s.name, title: s.title, quality: s.quality, format: s.format,
        priority: s.priority, url: s.url, headers: s.headers,
      })), null, 2));
      if (!streams.length) {
        setStatus('No direct candidates. Check Metro/device logs for provider errors.');
        return;
      }
      const best = [...streams].sort((a, b) =>
        qualityRank(b.quality) - qualityRank(a.quality) ||
        (a.priority ?? 99) - (b.priority ?? 99),
      )[0];
      setStatus('Resolved ' + streams.length + ' candidate(s). Starting native playback: ' + (best.name || best.quality || 'best result'));
      navigation.navigate('Player', {
        item: { ...details, media_type: 'movie' },
        title: details.title,
        providerSource: {
          uri: best.url,
          format: best.format || best.type,
          headers: best.headers,
          name: best.name,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[ProviderPoC] ERROR', message, error);
      setStatus('Provider error: ' + message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#080808', paddingTop: 56, paddingHorizontal: 20 }}>
      <Pressable onPress={() => navigation.goBack()} style={{ paddingVertical: 12 }}>
        <Text style={{ color: '#fff', fontSize: 16 }}>‹ Back</Text>
      </Pressable>
      <Text style={{ color: '#fff', fontSize: 23, fontWeight: '700', marginTop: 12 }}>4KHDHub Provider PoC</Text>
      <Text style={{ color: '#aaa', marginTop: 8 }}>Movie TMDB ID</Text>
      <TextInput value={tmdbId} onChangeText={setTmdbId} keyboardType="number-pad"
        placeholder="693134" placeholderTextColor="#777"
        style={{ color: '#fff', borderWidth: 1, borderColor: '#444', borderRadius: 8, padding: 12, marginTop: 8 }} />
      <Pressable disabled={busy} onPress={() => void run()}
        style={{ backgroundColor: busy ? '#555' : '#E50914', padding: 14, borderRadius: 8, marginTop: 14, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{busy ? 'Resolving…' : 'Run 4KHDHub + Play Best'}</Text>
      </Pressable>
      <Text style={{ color: '#ccc', marginTop: 16 }}>{status}</Text>
      <ScrollView style={{ marginTop: 12 }}>
        {candidates.map((candidate, index) => (
          <View key={candidate.url + index} style={{ borderTopWidth: 1, borderColor: '#333', paddingVertical: 10 }}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>{candidate.name || candidate.quality || 'Candidate ' + (index + 1)}</Text>
            <Text selectable style={{ color: '#aaa', fontSize: 11, marginTop: 4 }}>{candidate.url}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
};
