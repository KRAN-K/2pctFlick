import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CategoryQuery } from '@/src/services/categories';
import type {
  LiveChannel,
  LiveStream,
} from '@/src/services/DaddyLiveService';
import type { MediaItem } from '@/src/types';

export type RootStackParamList = {
  Splash: undefined;
  Main: undefined;
  Profiles: undefined;
  Admin: undefined;
  Stats: undefined;
  ProviderTest: undefined;
  PluginRepositories: undefined;
  ScraperInsights: undefined;
  MyTeams: undefined;
  MovieNight: undefined;
  Trakt: undefined;
  Detail: { item: MediaItem };
  ViewMore: { title: string; query: CategoryQuery };
  SubtitleSettings: undefined;
  ServerSettings: undefined;
  VideoQualitySettings: undefined;
  VideoAspectSettings: undefined;
  RegionSettings: undefined;
  PlaybackPerformance: undefined;
  Disclaimer: undefined;
  Credits: undefined;
  FinishedMovies: undefined;
  JoinParty: { code?: string };
  LivePlayer: {
    channel: LiveChannel;
    channels: LiveChannel[];
    stream?: LiveStream;
  };
  Player: {
    item: MediaItem;
    title: string;
    videoUrl?: string;
    subtitle?: string;
    season?: number;
    episode?: number;
    resumeFrom?: number;
    localSourceId?: string;
    providerSource?: { uri: string; format?: string; headers?: Record<string, string>; name?: string };
  };
};

export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
