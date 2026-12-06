import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'flick.scraperInsights.v1';
const SOURCES_KEY = 'flick.scraperSources.v1';

export interface GitHubScraperSource {
  id: number;
  full_name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  default_branch: string;
  addedAt?: number;
}

export interface ScraperMetric {
  id: string;
  name: string;
  attempts: number;
  streamsFound: number;
  failures: number;
  lastAttemptAt: number;
  lastSuccessAt?: number;
}

export interface ScraperMetricSummary extends ScraperMetric {
  successRate: number;
  activityShare: number;
}

async function read(): Promise<ScraperMetric[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value as ScraperMetric[] : [];
  } catch {
    return [];
  }
}

let writeQueue = Promise.resolve();

export const ScraperInsightsService = {
  async searchGitHub(query: string): Promise<GitHubScraperSource[]> {
    const term = query.trim();
    if (!term) return [];
    const response = await fetch(
      'https://api.github.com/search/repositories?q=' +
        encodeURIComponent(term + ' scraper') +
        '&sort=stars&order=desc&per_page=20',
      { headers: { Accept: 'application/vnd.github+json' } },
    );
    if (!response.ok) {
      throw new Error('GitHub search failed (' + response.status + '). Try again in a moment.');
    }
    const body: { items?: GitHubScraperSource[] } = await response.json();
    return Array.isArray(body.items) ? body.items : [];
  },

  async getSavedSources(): Promise<GitHubScraperSource[]> {
    try {
      const raw = await AsyncStorage.getItem(SOURCES_KEY);
      if (!raw) return [];
      const value: unknown = JSON.parse(raw);
      return Array.isArray(value) ? value as GitHubScraperSource[] : [];
    } catch {
      return [];
    }
  },

  async addSource(source: GitHubScraperSource): Promise<void> {
    const saved = await this.getSavedSources();
    if (saved.some((item) => item.id === source.id)) return;
    await AsyncStorage.setItem(SOURCES_KEY, JSON.stringify([
      { ...source, addedAt: Date.now() },
      ...saved,
    ]));
  },

  async removeSource(id: number): Promise<void> {
    const saved = await this.getSavedSources();
    await AsyncStorage.setItem(SOURCES_KEY, JSON.stringify(saved.filter((item) => item.id !== id)));
  },

  async recordResult(id: string, name: string, foundStream: boolean): Promise<void> {
    writeQueue = writeQueue.then(async () => {
      const metrics = await read();
      const existing = metrics.find((entry) => entry.id === id);
      const now = Date.now();
      if (existing) {
        existing.name = name;
        existing.attempts += 1;
        if (foundStream) {
          existing.streamsFound += 1;
          existing.lastSuccessAt = now;
        } else {
          existing.failures += 1;
        }
        existing.lastAttemptAt = now;
      } else {
        metrics.push({
          id,
          name,
          attempts: 1,
          streamsFound: foundStream ? 1 : 0,
          failures: foundStream ? 0 : 1,
          lastAttemptAt: now,
          ...(foundStream ? { lastSuccessAt: now } : {}),
        });
      }
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(metrics));
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.warn('[ScraperInsights] Could not save metric:', error);
    });
    await writeQueue;
  },

  async getSummary(): Promise<ScraperMetricSummary[]> {
    const metrics = await read();
    const totalAttempts = metrics.reduce((sum, entry) => sum + entry.attempts, 0);
    return metrics.map((entry) => ({
      ...entry,
      successRate: entry.attempts ? Math.round((entry.streamsFound / entry.attempts) * 100) : 0,
      activityShare: totalAttempts ? Math.round((entry.attempts / totalAttempts) * 100) : 0,
    })).sort((a, b) => b.successRate - a.successRate || b.attempts - a.attempts);
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEY);
  },
};
