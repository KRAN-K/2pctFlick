import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, RefreshCw, Trash2, Trophy } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ScrollView } from '@/components/ui/scroll-view';
import { Button, ButtonText, ButtonIcon } from '@/components/ui/button';
import { Focusable } from '@/src/components/Focusable';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import { ScraperInsightsService, type ScraperMetricSummary } from '@/src/services/ScraperInsightsService';

const formatDate = (value?: number) => value
  ? new Date(value).toLocaleString()
  : 'Never';

export const ScraperInsightsScreen = () => {
  const navigation = useNavigation();
  const [metrics, setMetrics] = useState<ScraperMetricSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setMetrics(await ScraperInsightsService.getSummary());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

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
            {item.attempts < 5 ? <Text size="2xs" className="text-muted-foreground">Small sample — needs {5 - item.attempts} more attempts for a reliable ranking.</Text> : null}
          </VStack>
        ))}
        <Text size="xs" className="mt-2 text-muted-foreground">Success means the scraper found a stream URL, not that playback was confirmed. Activity share is this scraper's percentage of all recorded attempts. Stats are stored locally on this device.</Text>
      </ScrollView>
    </Box>
  );
};
