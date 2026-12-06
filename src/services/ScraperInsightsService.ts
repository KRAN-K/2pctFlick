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
  review?: { reviewedAt: number; compatibility: string; findings: string[]; filesChecked: number; candidates: Array<{ name: string; id?: string; entrypoint?: string; format: string }> };
}

export interface ScraperMetric {
  id: string;
  name: string;
  attempts: number;
  streamsFound: number;
  failures: number;
  lastAttemptAt: number;
  lastSuccessAt?: number;
  playbackAttempts?: number;
  playbackSuccesses?: number;
  playbackFailures?: number;
  lastPlaybackAt?: number;
}

export interface ScraperMetricSummary extends ScraperMetric {
  successRate: number;
  activityShare: number;
  playbackRate: number | null;
  qualityScore: number;
  qualityStars: number;
  qualityBasis: 'stream-and-playback' | 'stream-found-only';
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
  async reviewSource(source: GitHubScraperSource): Promise<GitHubScraperSource['review']> {
    const parts = source.full_name.split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new Error('Invalid GitHub repository name.');
    }
    const owner = encodeURIComponent(parts[0]);
    const name = encodeURIComponent(parts[1]);
    const branch = encodeURIComponent(source.default_branch || 'main');
    const headers = { Accept: 'application/vnd.github+json' };
    const treeResponse = await fetch(
      'https://api.github.com/repos/' + owner + '/' + name + '/git/trees/' + branch + '?recursive=1',
      { headers },
    );
    if (!treeResponse.ok) throw new Error('Could not inspect repository files (' + treeResponse.status + ').');
    const tree = await treeResponse.json() as { truncated?: boolean; tree?: Array<{ path: string; type: string; size?: number }> };
    const files = (tree.tree || []).filter((entry) => entry.type === 'blob').map((entry) => entry.path);
    const selected = (tree.tree || []).filter((entry) => entry.type === 'blob' && (entry.size ?? 0) <= 200000).map((entry) => entry.path).filter((file) =>
      /(^|\/)(manifest|repo|repository)\.json$/i.test(file) ||
      /(^|\/)(readme\.md|package\.json|build\.gradle|build\.gradle\.kts)$/i.test(file) ||
      /(^|\/)(index|main|scraper|provider)[^/]*\.(js|mjs|cjs|ts|kt)$/i.test(file),
    ).slice(0, 12);
    const findings: string[] = [];
    let compatibility = 'Unknown project format';
    let filesChecked = 0;
    const sourceTexts: Array<{ path: string; content: string }> = [];
    const candidates: Array<{ name: string; id?: string; entrypoint?: string; format: string }> = [];
    for (const file of selected) {
      try {
        const response = await fetch(
          'https://raw.githubusercontent.com/' + parts[0] + '/' + parts[1] + '/' + source.default_branch + '/' +
            file.split('/').map(encodeURIComponent).join('/'),
          { headers },
        );
        if (!response.ok) continue;
        const content = await response.text();
        filesChecked += 1;
        sourceTexts.push({ path: file, content: content.slice(0, 150000) });
      } catch {
        // Continue with the other candidate files.
      }
    }
    for (const item of sourceTexts) {
      if (!/\.json$/i.test(item.path)) continue;
      try {
        const parsed: unknown = JSON.parse(item.content);
        const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? parsed as Record<string, unknown>
          : null;
        const nuvioItems = root && Array.isArray(root.scrapers) ? root.scrapers : [];
        for (const entry of nuvioItems) {
          if (!entry || typeof entry !== 'object') continue;
          const value = entry as Record<string, unknown>;
          candidates.push({
            name: String(value.name || value.title || value.id || 'Unnamed Nuvio scraper'),
            ...(typeof value.id === 'string' ? { id: value.id } : {}),
            ...(typeof value.file === 'string' ? { entrypoint: value.file } :
              typeof value.url === 'string' ? { entrypoint: value.url } : {}),
            format: 'Nuvio manifest entry',
          });
        }
        const cloudstreamItems = Array.isArray(parsed) ? parsed :
          root && Array.isArray(root.plugins) ? root.plugins :
          root && Array.isArray(root.pluginLists) ? root.pluginLists : [];
        for (const entry of cloudstreamItems) {
          if (!entry || typeof entry !== 'object') continue;
          const value = entry as Record<string, unknown>;
          if (!('internalName' in value || 'apiVersion' in value || 'tvTypes' in value || 'url' in value)) continue;
          candidates.push({
            name: String(value.name || value.internalName || 'Unnamed CloudStream extension'),
            ...(typeof value.internalName === 'string' ? { id: value.internalName } : {}),
            ...(typeof value.url === 'string' ? { entrypoint: value.url } :
              typeof value.internalName === 'string' ? { entrypoint: value.internalName } : {}),
            format: 'CloudStream catalogue entry',
          });
        }
      } catch {
        // A JSON file may be unrelated metadata; leave it for the manual review.
      }
    }
    const joined = sourceTexts.map((item) => item.path + '\n' + item.content).join('\n');
    if (/manifest\.json/i.test(selected.join('\n')) && /"scrapers"\s*:/i.test(joined)) {
      compatibility = 'Nuvio JavaScript manifest detected';
    } else if (/\.cs3|build\.gradle|internalName|tvTypes/i.test(joined) || files.some((file) => /\.kt$/i.test(file))) {
      compatibility = 'CloudStream / Android extension candidate';
    } else if (/\.(js|mjs|cjs|ts)$/i.test(selected.join('\n'))) {
      compatibility = 'JavaScript / TypeScript scraper candidate';
    }
    if (tree.truncated) findings.push('GitHub file tree was truncated; this review may be incomplete.');
    if (filesChecked === 0) findings.push('No readable manifest, README, or likely entrypoint files were found.');
    const riskChecks: Array<[RegExp, string]> = [
      [/\beval\s*\(|new\s+Function\s*\(/i, 'Dynamic code execution pattern found.'],
      [/\b(child_process|execSync|spawnSync)\b/i, 'Process execution API reference found.'],
      [/\b(AsyncStorage|localStorage|document\.cookie|process\.env)\b/i, 'Persistent storage or environment access reference found.'],
      [/\b(WebSocket|XMLHttpRequest|fetch)\s*\(/i, 'Network access code found; endpoints and returned data need review.'],
      [/\b(require\s*\(\s*['"](?:fs|path|os|net|http|https)['"]|from\s+['"](?:fs|path|os|net|http|https)['"])/i, 'Node.js system or networking module import found.'],
    ];
    for (const [pattern, message] of riskChecks) {
      if (pattern.test(joined)) findings.push(message);
    }
    if (!findings.length) findings.push('No flagged patterns found in the limited files checked. This is not proof that the code is safe.');
    findings.push('Static review only: no code was executed. A compatible sandbox and manual review are still required before enabling this provider.');
    const review = { reviewedAt: Date.now(), compatibility, findings, filesChecked, candidates: candidates.slice(0, 50) };
    const saved = await this.getSavedSources();
    await AsyncStorage.setItem(SOURCES_KEY, JSON.stringify(saved.map((item) =>
      item.id === source.id ? { ...item, review } : item,
    )));
    return review;
  },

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

  async recordPlaybackResult(id: string, name: string, playable: boolean): Promise<void> {
    writeQueue = writeQueue.then(async () => {
      const metrics = await read();
      let existing = metrics.find((entry) => entry.id === id);
      const now = Date.now();
      if (!existing) {
        existing = {
          id,
          name,
          attempts: 0,
          streamsFound: 0,
          failures: 0,
          lastAttemptAt: now,
        };
        metrics.push(existing);
      }
      existing.name = name;
      existing.playbackAttempts = (existing.playbackAttempts ?? 0) + 1;
      existing.playbackSuccesses = (existing.playbackSuccesses ?? 0) + (playable ? 1 : 0);
      existing.playbackFailures = (existing.playbackFailures ?? 0) + (playable ? 0 : 1);
      existing.lastPlaybackAt = now;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(metrics));
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.warn('[ScraperInsights] Could not save playback metric:', error);
    });
    await writeQueue;
  },

  async getSummary(): Promise<ScraperMetricSummary[]> {
    const metrics = await read();
    const totalAttempts = metrics.reduce((sum, entry) => sum + entry.attempts, 0);
    return metrics.map((entry) => {
      const successRate = entry.attempts ? Math.round((entry.streamsFound / entry.attempts) * 100) : 0;
      const playbackAttempts = entry.playbackAttempts ?? 0;
      const playbackRate = playbackAttempts
        ? Math.round(((entry.playbackSuccesses ?? 0) / playbackAttempts) * 100)
        : null;
      const qualityScore = playbackRate == null
        ? successRate
        : Math.round(successRate * 0.7 + playbackRate * 0.3);
      return {
        ...entry,
        successRate,
        activityShare: totalAttempts ? Math.round((entry.attempts / totalAttempts) * 100) : 0,
        playbackRate,
        qualityScore,
        qualityStars: Math.max(0, Math.min(5, Math.round(qualityScore / 20))),
        qualityBasis: playbackRate == null ? 'stream-found-only' as const : 'stream-and-playback' as const,
      };
    }).sort((a, b) => b.qualityScore - a.qualityScore || b.attempts - a.attempts);
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEY);
  },
};
