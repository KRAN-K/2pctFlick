import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'flick.scraperInsights.v1';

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
