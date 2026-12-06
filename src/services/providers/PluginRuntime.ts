import type { ProviderResolveArgs, ProviderStreamCandidate } from './ProviderModels';
import { installCryptoSubtle } from './cryptoSubtleShim';

/**
 * Stage-1 runtime adapter for the bundled, reviewed provider. This executes
 * in Hermes, not a separate QuickJS sandbox. Never load arbitrary remote JS.
 */
export class PluginRuntime {
  async execute(source: string, args: ProviderResolveArgs): Promise<ProviderStreamCandidate[]> {
    installCryptoSubtle();
    const root = globalThis as typeof globalThis & {
      __CALL_ARGS__?: Record<string, unknown>;
      getStreams?: (...values: unknown[]) => Promise<unknown>;
    };
    const previousArgs = root.__CALL_ARGS__;
    const previousGetStreams = root.getStreams;
    root.__CALL_ARGS__ = {
      title: args.title,
      name: args.title,
      year: args.year,
      releaseDate: args.year,
      originalLanguage: args.originalLanguage,
    };
    try {
      const moduleObject: { exports: Record<string, unknown> } = { exports: {} };
      const loadProvider = new Function(
        'module',
        'exports',
        source + '\n;return module.exports || exports;',
      ) as (module: { exports: Record<string, unknown> }, exports: Record<string, unknown>) => Record<string, unknown>;
      const exports = loadProvider(moduleObject, moduleObject.exports);
      const getStreams =
        (exports.getStreams as ((...values: unknown[]) => Promise<unknown>) | undefined) ??
        root.getStreams;
      if (typeof getStreams !== 'function') throw new Error('Provider script did not export getStreams().');
      const raw = await getStreams(args.tmdbId, args.mediaType, args.season, args.episode, root.__CALL_ARGS__);
      if (!Array.isArray(raw)) return [];
      return raw.filter((candidate): candidate is ProviderStreamCandidate =>
        !!candidate &&
        typeof candidate === 'object' &&
        typeof (candidate as ProviderStreamCandidate).url === 'string' &&
        /^https?:\/\//i.test((candidate as ProviderStreamCandidate).url),
      );
    } finally {
      if (previousArgs === undefined) delete root.__CALL_ARGS__;
      else root.__CALL_ARGS__ = previousArgs;
      if (previousGetStreams === undefined) delete root.getStreams;
      else root.getStreams = previousGetStreams;
    }
  }
}
