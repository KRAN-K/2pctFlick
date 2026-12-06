import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, RefreshCw, Trash2, Trophy, Search, Plus, ExternalLink, ShieldCheck } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Input, InputField } from '@/components/ui/input';
import { ScrollView } from '@/components/ui/scroll-view';
import { Button, ButtonText, ButtonIcon } from '@/components/ui/button';
import { Focusable } from '@/src/components/Focusable';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import { ScraperInsightsService, type ScraperMetricSummary, type GitHubScraperSource } from '@/src/services/ScraperInsightsService';

const formatDate = (value?: number) => value
  ? new Date(value).toLocaleString()
  : 'Never';

export const ScraperInsightsScreen = () => {
  const navigation = useNavigation();
  const [metrics, setMetrics] = useState<ScraperMetricSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GitHubScraperSource[]>([]);
  const [savedSources, setSavedSources] = useState<GitHubScraperSource[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [addingId, setAddingId] = useState<number | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [summary, saved] = await Promise.all([
        ScraperInsightsService.getSummary(),
        ScraperInsightsService.getSavedSources(),
      ]);
      setMetrics(summary);
      setSavedSources(saved);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setSearchResults([]);
      setSearchError('');
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const found = await ScraperInsightsService.searchGitHub(term);
        if (active) {
          setSearchResults(found);
          setSearchError('');
        }
      } catch (error) {
        if (active) setSearchError(error instanceof Error ? error.message : 'GitHub search failed.');
      } finally {
        if (active) setSearching(false);
      }
    }, 450);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const addSource = async (source: GitHubScraperSource) => {
    setAddingId(source.id);
    setSearchError('');
    try {
      await ScraperInsightsService.addSource(source);
      setSavedSources(await ScraperInsightsService.getSavedSources());
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'Could not save scraper source.');
    } finally {
      setAddingId(null);
    }
  };

  const reviewSource = async (source: GitHubScraperSource) => {
    setReviewingId(source.id);
    setSearchError('');
    try {
      const review = await ScraperInsightsService.reviewSource(source);
      setSavedSources(await ScraperInsightsService.getSavedSources());
      Alert.alert(
        'Repository review complete',
        review?.compatibility + '\n\nFiles checked: ' + review?.filesChecked +
          '\nManifest entries found: ' + (review?.candidates?.length || 0) +
          '\n\n' + (review?.candidates || []).slice(0, 15).map((candidate, index) =>
            (index + 1) + '. ' + candidate.name + ' [' + candidate.format + ']' +
              (candidate.entrypoint ? '\\n   Source: ' + candidate.entrypoint : ''),
          ).join('\n') +
          '\n\nFindings:\n' + (review?.findings || []).join('\n\n'),
      );
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'Could not review this repository.');
    } finally {
      setReviewingId(null);
    }
  };

  const removeSource = async (id: number) => {
    await ScraperInsightsService.removeSource(id);
    setSavedSources(await ScraperInsightsService.getSavedSources());
  };



  const clear = () => {
    Alert.alert('Reset scraper statistics?', 'This clears the locally collected performance history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: async () => {
        await ScraperInsightsService.clear();
        await load();
      }},
    ]);
  };

  const totalAttempts = metrics.reduce((sum, item) => sum + item.attempts, 0);
  const totalFound = metrics.reduce((sum, item) => sum + item.streamsFound, 0);
  const top = [...metrics].filter((item) => item.attempts >= 5)
    .sort((a, b) => b.successRate - a.successRate || b.attempts - a.attempts)[0];

  return (
    <Box className="flex-1 bg-background">
      <HStack space="md" className="items-center px-4 py-4">
        <Focusable onPress={() => navigation.goBack()} className="rounded-full" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
          <Icon as={ArrowLeft} size="xl" className="text-foreground" />
        </Focusable>
        <VStack className="flex-1">
          <Heading size="xl" className="text-foreground">Scraper insights</Heading>
          <Text size="xs" className="text-muted-foreground">Real results collected on this device</Text>
        </VStack>
        <Focusable onPress={() => void load()} className="rounded-full" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
          <Icon as={RefreshCw} className="text-foreground" />
        </Focusable>
      </HStack>
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <VStack space="sm" className="mb-5 rounded-lg bg-card p-4">
          <Heading size="md" className="text-foreground">Find scrapers on GitHub</Heading>
          <Text size="xs" className="text-muted-foreground">Search GitHub live as you type, then save interesting scraper projects to your local source list.</Text>
          <Input className="bg-background">
            <Icon as={Search} className="ml-3 text-muted-foreground" />
            <InputField value={query} onChangeText={setQuery} placeholder="Search scrapers, providers, or project names…" autoCapitalize="none" autoCorrect={false} />
          </Input>
          {searching ? <Text size="sm" className="text-muted-foreground">Searching GitHub…</Text> : null}
          {searchError ? <Text size="sm" className="text-error-500">{searchError}</Text> : null}
          {!searching && query.trim().length >= 2 && searchResults.length === 0 && !searchError
            ? <Text size="sm" className="text-muted-foreground">No repositories found.</Text>
            : null}
          {searchResults.map((source) => {
            const alreadySaved = savedSources.some((saved) => saved.id === source.id);
            return (
              <Box key={source.id} className="rounded-md bg-background p-3">
                <HStack className="items-center">
                  <VStack className="flex-1">
                    <Text className="font-semibold text-foreground">{source.full_name}</Text>
                    <Text size="xs" className="text-muted-foreground">{source.description || 'No description'} · ★ {source.stargazers_count}</Text>
                  </VStack>
                  <Button size="sm" variant={alreadySaved ? 'outline' : 'solid'} onPress={() => void addSource(source)} isDisabled={alreadySaved || addingId !== null}>
                    <ButtonIcon as={alreadySaved ? Trophy : Plus} />
                    <ButtonText>{alreadySaved ? 'Saved' : addingId === source.id ? 'Adding…' : 'Add'}</ButtonText>
                  </Button>
                </HStack>
              </Box>
            );
          })}
          <Text size="xs" className="text-muted-foreground">Adding saves a GitHub project to your research list. It does not install or execute its code.</Text>
        </VStack>

        <VStack space="sm" className="mb-5 rounded-lg bg-card p-4">
          <Heading size="md" className="text-foreground">Saved scraper sources ({savedSources.length})</Heading>
          {savedSources.length === 0 ? <Text size="sm" className="text-muted-foreground">No GitHub scraper projects saved yet.</Text> : null}
          {savedSources.map((source) => (
            <HStack key={source.id} className="items-center rounded-md bg-background p-3">
              <VStack className="flex-1">
                <Text className="font-semibold text-foreground">{source.full_name}</Text>
                <Text size="xs" className="text-muted-foreground">★ {source.stargazers_count} · {source.html_url}</Text>
                {source.review ? <Text size="2xs" className="text-muted-foreground">Review: {source.review.compatibility} · {source.review.filesChecked} files · {source.review.candidates.length} manifest entries</Text> : null}
              </VStack>
              <Button size="xs" variant="outline" onPress={() => void reviewSource(source)} isDisabled={reviewingId !== null}>
                <ButtonIcon as={ShieldCheck} />
                <ButtonText>{reviewingId === source.id ? 'Reviewing…' : source.review ? 'Re-review' : 'Review'}</ButtonText>
              </Button>
              <Button size="xs" variant="outline" onPress={() => void Linking.openURL(source.html_url)}>
                <ButtonIcon as={ExternalLink} />
              </Button>
              <Button size="xs" variant="outline" action="negative" onPress={() => void removeSource(source.id)}>
                <ButtonIcon as={Trash2} />
              </Button>
            </HStack>
          ))}
        </VStack>
        <HStack space="sm" className="mb-4">
          <VStack className="flex-1 rounded-lg bg-card p-3">
            <Text size="xs" className="text-muted-foreground">Attempts</Text>
            <Heading size="2xl" className="text-foreground">{totalAttempts}</Heading>
          </VStack>
          <VStack className="flex-1 rounded-lg bg-card p-3">
            <Text size="xs" className="text-muted-foreground">Streams found</Text>
            <Heading size="2xl" className="text-foreground">{totalFound}</Heading>
          </VStack>
          <VStack className="flex-1 rounded-lg bg-card p-3">
            <Text size="xs" className="text-muted-foreground">Scrapers</Text>
            <Heading size="2xl" className="text-foreground">{metrics.length}</Heading>
          </VStack>
        </HStack>
        {top ? (
          <HStack space="sm" className="mb-4 items-center rounded-lg bg-card p-3">
            <Icon as={Trophy} className="text-foreground" />
            <VStack className="flex-1">
              <Text size="xs" className="text-muted-foreground">Top performer · minimum 5 attempts</Text>
              <Text className="font-semibold text-foreground">{top.name} · {top.successRate}% stream-found rate</Text>
            </VStack>
          </HStack>
        ) : null}
        <HStack className="mb-2 items-center justify-between">
          <Heading size="md" className="text-foreground">Scrapers ranked</Heading>
          <Button size="xs" variant="outline" action="negative" onPress={clear}>
            <ButtonIcon as={Trash2} />
            <ButtonText>Reset</ButtonText>
          </Button>
        </HStack>
        {loading ? <Text className="text-muted-foreground">Loading statistics…</Text> : null}
        {!loading && metrics.length === 0 ? (
          <VStack className="rounded-lg bg-card p-4">
            <Text className="font-semibold text-foreground">No scraper history yet</Text>
            <Text size="sm" className="mt-1 text-muted-foreground">Play a few titles. Flick will record whether each configured playback server finds a stream.</Text>
          </VStack>
        ) : null}
        {metrics.map((item) => (
          <VStack key={item.id} space="sm" className="mb-3 rounded-lg bg-card p-4">
            <HStack className="items-center">
              <VStack className="flex-1">
                <Text className="font-semibold text-foreground">{item.name}</Text>
                <Text size="xs" className="text-muted-foreground">{'★'.repeat(item.qualityStars)}{'☆'.repeat(5 - item.qualityStars)} · {item.qualityScore}% quality</Text>
                <Text size="xs" className="text-muted-foreground">{item.attempts} attempts · {item.streamsFound} found · {item.failures} failed</Text>
              </VStack>
              <VStack className="items-end">
                <Heading size="xl" className="text-foreground">{item.successRate}%</Heading>
                <Text size="2xs" className="text-muted-foreground">Success</Text>
              </VStack>
            </HStack>
            <HStack className="h-2 overflow-hidden rounded-full bg-background">
              <Box className="h-2 rounded-full bg-primary" style={{ width: item.successRate + '%' }} />
            </HStack>
            <HStack className="justify-between">
              <Text size="xs" className="text-muted-foreground">Activity share: {item.activityShare}%</Text>
              <Text size="xs" className="text-muted-foreground">Last tried: {formatDate(item.lastAttemptAt)}</Text>
            </HStack>
            <Text size="2xs" className="text-muted-foreground">Last stream found: {formatDate(item.lastSuccessAt)}</Text>
            {item.playbackRate != null ? <Text size="xs" className="text-muted-foreground">Playback success: {item.playbackRate}% ({item.playbackSuccesses ?? 0}/{item.playbackAttempts ?? 0})</Text> : <Text size="2xs" className="text-muted-foreground">Playback data is still being collected; quality currently uses stream-found rate.</Text>}
            {item.attempts < 5 ? <Text size="2xs" className="text-muted-foreground">Small sample — needs {5 - item.attempts} more attempts for a reliable ranking.</Text> : null}
          </VStack>
        ))}
        <Text size="xs" className="mt-2 text-muted-foreground">Quality stars use stream-found rate, weighted 70%, and confirmed playback rate, weighted 30% once playback data exists. Before playback samples exist, the score uses stream-found rate only. Activity share is this scraper's percentage of all recorded attempts. Stats are stored locally on this device.</Text>
      </ScrollView>
    </Box>
  );
};
