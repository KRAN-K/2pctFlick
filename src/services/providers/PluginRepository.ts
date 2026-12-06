import { FOUR_KHDHUB_PLUGIN_SOURCE } from './fourKhdHubPlugin';
import { PluginRuntime } from './PluginRuntime';
import type { ProviderResolveArgs, ProviderStreamCandidate } from './ProviderModels';

const runtime = new PluginRuntime();

/** Stage-1 registry intentionally contains only 4KHDHub. */
export const PluginRepository = {
  async resolve4KHDHub(args: ProviderResolveArgs): Promise<ProviderStreamCandidate[]> {
    console.log('[ProviderPoC] provider=4khdhub tmdbId=' + args.tmdbId + ' title=' + args.title);
    const streams = await runtime.execute(FOUR_KHDHUB_PLUGIN_SOURCE, args);
    console.log('[ProviderPoC] 4khdhub candidates=' + streams.length);
    return streams;
  },
};
