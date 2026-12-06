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
      const value = JSON.parse(raw);
      return Array.isArray(value) ? value : [];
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
    const json = await response.json();
    return Array.isArray(json.items) ? json.items : [];
  },

  async addFromUrl(input: string): Promise<PluginRepositoryEntry> {
    const url = input.trim();
    if (!/^https:\/\//i.test(url)) throw new Error('Enter an HTTPS manifest or repository URL.');
    const normalized = url.replace(/\/$/, '');
    const candidates = normalized.endsWith('.json')
      ? [normalized]
      : [normalized + '/manifest.json', normalized + '/repo.json'];
    let manifest: any = null;
    let manifestUrl = '';
    for (const candidate of candidates) {
      try {
        const response = await fetch(candidate);
        if (!response.ok) continue;
        const parsed = await response.json();
        if (parsed && typeof parsed === 'object') {
          manifest = parsed;
          manifestUrl = candidate;
          break;
        }
      } catch {
        // Try the next conventional manifest name.
      }
    }
    if (!manifest) throw new Error('No supported manifest.json or repo.json was found at that URL.');
    const isNuvio = Array.isArray(manifest.scrapers);
    const isCloudstream = Array.isArray(manifest.plugins) || Array.isArray(manifest.repositories);
    if (!isNuvio && !isCloudstream) {
      throw new Error('The JSON file is not a recognized Nuvio or CloudStream repository manifest.');
    }
    const items = await this.list();
    const existing = items.find((item) => item.url.toLowerCase() === manifestUrl.toLowerCase());
    if (existing) return existing;
    const entry: PluginRepositoryEntry = {
      id: manifestUrl,
      name: typeof manifest.name === 'string' ? manifest.name : (typeof manifest.repo === 'string' ? manifest.repo : new URL(manifestUrl).hostname),
      url: manifestUrl,
      kind: isNuvio ? 'nuvio' : 'cloudstream',
      enabled: true,
      providerCount: isNuvio ? manifest.scrapers.length : (Array.isArray(manifest.plugins) ? manifest.plugins.length : 0),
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
