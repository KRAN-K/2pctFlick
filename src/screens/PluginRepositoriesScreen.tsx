import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ArrowLeft, Search, Plus, Trash2, RefreshCw } from 'lucide-react-native';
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
import { PluginRepositoryManager, type PluginRepositoryEntry, type GitHubRepositoryResult } from '@/src/services/providers/PluginRepositoryManager';

export const PluginRepositoriesScreen = () => {
  const navigation = useNavigation();
  const [repositories, setRepositories] = useState<PluginRepositoryEntry[]>([]);
  const [query, setQuery] = useState('');
  const [manifestUrl, setManifestUrl] = useState('');
  const [results, setResults] = useState<GitHubRepositoryResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setRepositories(await PluginRepositoryManager.list());
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) { setResults([]); setError(''); return; }
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const found = await PluginRepositoryManager.searchGitHub(term);
        if (active) { setResults(found); setError(''); }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'GitHub search failed.');
      } finally {
        if (active) setLoading(false);
      }
    }, 450);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  const addRepository = async (url: string) => {
    setAdding(url);
    setError('');
    try {
      await PluginRepositoryManager.addFromUrl(url);
      await load();
      Alert.alert('Repository added', 'The repository manifest was found and saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add repository.');
    } finally {
      setAdding(null);
    }
  };

  const addGitHubResult = (repo: GitHubRepositoryResult) => {
    const url = 'https://raw.githubusercontent.com/' + repo.full_name +
      '/refs/heads/' + repo.default_branch + '/manifest.json';
    void addRepository(url);
  };

  const toggle = async (repo: PluginRepositoryEntry) => {
    await PluginRepositoryManager.setEnabled(repo.id, !repo.enabled);
    await load();
  };

  const remove = (repo: PluginRepositoryEntry) => {
    Alert.alert('Remove repository?', repo.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        await PluginRepositoryManager.remove(repo.id);
        await load();
      }},
    ]);
  };

  return (
    <Box className="flex-1 bg-background">
      <HStack space="md" className="items-center px-4 py-4">
        <Focusable onPress={() => navigation.goBack()} className="rounded-full" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
          <Icon as={ArrowLeft} size="xl" className="text-foreground" />
        </Focusable>
        <VStack className="flex-1">
          <Heading size="xl" className="text-foreground">Plugins & repositories</Heading>
          <Text size="xs" className="text-muted-foreground">Add Nuvio and CloudStream sources</Text>
        </VStack>
        <Focusable onPress={() => void load()} className="rounded-full" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
          <Icon as={RefreshCw} className="text-foreground" />
        </Focusable>
      </HStack>
      <ScrollView className="flex-1 px-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <VStack space="sm" className="mb-5 rounded-lg bg-card p-4">
          <Heading size="md" className="text-foreground">Search GitHub</Heading>
          <Text size="xs" className="text-muted-foreground">Type a repository name or keyword. Results update as you type.</Text>
          <Input className="bg-background">
            <Icon as={Search} className="ml-3 text-muted-foreground" />
            <InputField value={query} onChangeText={setQuery} placeholder="Search Nuvio or CloudStream repos…" autoCapitalize="none" autoCorrect={false} />
          </Input>
          {loading ? <Text size="sm" className="text-muted-foreground">Searching GitHub…</Text> : null}
          {results.map((repo) => (
            <Box key={repo.id} className="rounded-md bg-background p-3">
              <HStack className="items-center">
                <VStack className="flex-1">
                  <Text className="font-semibold text-foreground">{repo.full_name}</Text>
                  <Text size="xs" className="text-muted-foreground">{repo.description || 'No description'} · ★ {repo.stargazers_count}</Text>
                </VStack>
                <Button size="sm" onPress={() => addGitHubResult(repo)} isDisabled={adding !== null}>
                  <ButtonIcon as={Plus} />
                  <ButtonText>Add</ButtonText>
                </Button>
              </HStack>
            </Box>
          ))}
          {!loading && query.trim().length >= 2 && results.length === 0 && !error ? <Text size="sm" className="text-muted-foreground">No repositories found.</Text> : null}
        </VStack>

        <VStack space="sm" className="mb-5 rounded-lg bg-card p-4">
          <Heading size="md" className="text-foreground">Add repository URL</Heading>
          <Text size="xs" className="text-muted-foreground">Paste a Nuvio manifest.json or CloudStream repo.json URL.</Text>
          <Input className="bg-background">
            <InputField value={manifestUrl} onChangeText={setManifestUrl} placeholder="https://…/manifest.json" autoCapitalize="none" autoCorrect={false} />
          </Input>
          <Button onPress={() => { void addRepository(manifestUrl); setManifestUrl(''); }} isDisabled={!manifestUrl.trim() || adding !== null}>
            <ButtonIcon as={Plus} />
            <ButtonText>Add repository</ButtonText>
          </Button>
        </VStack>

        {error ? <Text size="sm" className="mb-4 text-error-500">{error}</Text> : null}

        <Heading size="md" className="mb-2 text-foreground">Installed repositories ({repositories.length})</Heading>
        {repositories.length === 0 ? (
          <Text size="sm" className="text-muted-foreground">No repositories added yet.</Text>
        ) : repositories.map((repo) => (
          <VStack key={repo.id} space="xs" className="mb-3 rounded-lg bg-card p-4">
            <HStack className="items-center">
              <VStack className="flex-1">
                <Text className="font-semibold text-foreground">{repo.name}</Text>
                <Text size="xs" className="text-muted-foreground">{repo.kind === 'nuvio' ? 'Nuvio JavaScript' : 'CloudStream · Android only'} · {repo.providerCount} entries</Text>
              </VStack>
              <Button size="sm" variant={repo.enabled ? 'solid' : 'outline'} onPress={() => void toggle(repo)}>
                <ButtonText>{repo.enabled ? 'Enabled' : 'Disabled'}</ButtonText>
              </Button>
              <Button size="sm" variant="outline" action="negative" onPress={() => remove(repo)}>
                <ButtonIcon as={Trash2} />
              </Button>
            </HStack>
            <Text size="2xs" className="text-muted-foreground">{repo.url}</Text>
          </VStack>
        ))}
        <Text size="xs" className="mt-3 text-muted-foreground">Security: third-party plugin code is untrusted. Only add repositories you trust. CloudStream extensions are Android-only and require a compatible extension runtime.</Text>
      </ScrollView>
    </Box>
  );
};
