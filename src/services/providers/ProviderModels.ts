export interface ProviderResolveArgs {
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  year?: string;
  season?: number;
  episode?: number;
  originalLanguage?: string;
}

export interface ProviderStreamCandidate {
  name?: string;
  title?: string;
  description?: string;
  url: string;
  quality?: string;
  format?: string;
  type?: string;
  priority?: number;
  headers?: Record<string, string>;
  language?: string;
  audio?: unknown;
  subtitles?: Array<{ url: string; language?: string; name?: string; headers?: Record<string, string> }>;
}
