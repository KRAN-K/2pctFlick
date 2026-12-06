import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'flick.pluginRepositories.v1';
export type PluginKind = 'nuvio' | 'cloudstream';

export interface PluginRepositoryEntry {
  id: string;
  name: string;
  url: string;
  kind: PluginKind;
  enabled: boolean;
  providerCount: number;
  updatedAt: number;
}

export interface GitHubRepositoryResult {
  id: number;
  full_name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  default_branch: string;
}

export const PluginRepositoryManager = {
  async list(): Promise<PluginRepositoryEntry[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    try {
      const value: unknown = JSON.parse(raw);
      return Array.isArray(value) ? value as PluginRepositoryEntry[] : [];
    } catch {
      return [];
    }
  },

  async save(items: PluginRepositoryEntry[]): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  },

  async searchGitHub(query: string): Promise<GitHubRepositoryResult[]> {
    const response = await fetch(
      'https://api.github.com/search/repositories?q=' +
        encodeURIComponent(query + ' (nuvio OR cloudstream OR plugin)') +
        '&sort=stars&order=desc&per_page=20',
      { headers: { Accept: 'application/vnd.github+json' } },
    );
    if (!response.ok) throw new Error('GitHub search failed (' + response.status + ').');
    const json: { items?: GitHubRepositoryResult[] } = await response.json();
    return Array.isArray(json.items) ? json.items : [];
  },

  async addFromUrl(input: string): Promise<PluginRepositoryEntry> {
    const normalized = input.trim().replace(/\/$/, '');
    if (!/^https:\/\//i.test(normalized)) {
      throw new Error('Enter an HTTPS manifest or repository URL.');
    }

    const githubRepo = normalized.match(/^https:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/i);
    const rawGithubFile = normalized.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(?:manifest|repo|repository)\.json$/i);
    const candidates = rawGithubFile
      ? ['manifest.json', 'repo.json', 'repository.json'].map((file) =>
          'https://raw.githubusercontent.com/' + rawGithubFile[1] + '/' + rawGithubFile[2] + '/' + file)
      : normalized.endsWith('.json')
        ? [normalized]
        : githubRepo
          ? ['main', 'master'].flatMap((branch) =>
              ['manifest.json', 'repo.json', 'repository.json'].map((file) =>
                'https://raw.githubusercontent.com/' + githubRepo[1] + '/' + branch + '/' + file))
          : [normalized + '/manifest.json', normalized + '/repo.json', normalized + '/repository.json'];

    let manifest: Record<string, unknown> | unknown[] | null = null;
    let manifestUrl = '';
    for (const candidate of candidates) {
      try {
        const response = await fetch(candidate, { headers: { Accept: 'application/json' } });
        if (!response.ok) continue;
        const parsed: unknown = await response.json();
        if (parsed && typeof parsed === 'object') {
          manifest = parsed as Record<string, unknown> | unknown[];
          manifestUrl = candidate;
          break;
        }
      } catch {
        // Try the next conventional manifest name or branch.
      }
    }
    if (!manifest) {
      throw new Error('No supported Nuvio or CloudStream repository manifest was found at that URL.');
    }

    // CloudStream extension repositories commonly publish repository.json as
    // a JSON array of extension descriptors, rather than an object manifest.
    const cloudstreamArray = Array.isArray(manifest) &&
      manifest.some((entry) => !!entry && typeof entry === 'object' &&
        ('internalName' in entry || 'apiVersion' in entry || 'tvTypes' in entry));
    const objectManifest = !Array.isArray(manifest) ? manifest : null;
    const nuvioScrapers = objectManifest && Array.isArray(objectManifest.scrapers)
      ? objectManifest.scrapers
      : null;
    const cloudstreamPlugins = objectManifest && Array.isArray(objectManifest.plugins)
      ? objectManifest.plugins
      : null;
    const cloudstreamPluginLists = objectManifest && Array.isArray(objectManifest.pluginLists)
      ? objectManifest.pluginLists
      : null;
    const isNuvio = nuvioScrapers !== null;
    const isCloudstream = cloudstreamArray || cloudstreamPlugins !== null || cloudstreamPluginLists !== null;
    if (!isNuvio && !isCloudstream) {
      throw new Error('The JSON file is not a recognized Nuvio manifest or CloudStream extension repository.');
    }

    let providerCount = nuvioScrapers?.length ?? cloudstreamPlugins?.length ?? (Array.isArray(manifest) && cloudstreamArray ? manifest.length : 0);
    // CloudStream repo descriptors can point to one or more plugin-list JSON
    // files. Fetch only for catalogue counts; .cs3 binaries are not executed.
    if (cloudstreamPluginLists) {
      const lists = cloudstreamPluginLists.filter((url): url is string =>
        typeof url === 'string' && /^https:\/\//i.test(url));
      const counts = await Promise.all(lists.map(async (url) => {
        try {
          const response = await fetch(url, { headers: { Accept: 'application/json' } });
          if (!response.ok) return 0;
          const parsed: unknown = await response.json();
          return Array.isArray(parsed) ? parsed.length : 0;
        } catch {
          return 0;
        }
      }));
      providerCount = counts.reduce((sum, count) => sum + count, 0);
    }

    const items = await this.list();
    const existing = items.find((item) => item.url.toLowerCase() === manifestUrl.toLowerCase());
    if (existing) return existing;
    const entry: PluginRepositoryEntry = {
      id: manifestUrl,
      name: objectManifest && typeof objectManifest.name === 'string'
        ? objectManifest.name
        : objectManifest && typeof objectManifest.repo === 'string'
          ? objectManifest.repo
          : new URL(manifestUrl).hostname,
      url: manifestUrl,
      kind: isNuvio ? 'nuvio' : 'cloudstream',
      enabled: true,
      providerCount,
      updatedAt: Date.now(),
    };
    await this.save([...items, entry]);
    return entry;
  },

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const items = await this.list();
    await this.save(items.map((item) => item.id === id ? { ...item, enabled } : item));
  },

  async remove(id: string): Promise<void> {
    const items = await this.list();
    await this.save(items.filter((item) => item.id !== id));
  },
};
