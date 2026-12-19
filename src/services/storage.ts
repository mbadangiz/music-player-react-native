import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AccentId,
  ContrastLevel,
  EqualizerSettings,
  Playlist,
  RepeatMode,
  SortOption,
  ThemeId,
  ThemeMode,
  TrackMetadataOverride,
} from '../types/music';

const KEYS = {
  PLAYLISTS: '@pulsemusic/playlists_v1',
  FAVORITES: '@pulsemusic/favorites_v1',
  RECENT: '@pulsemusic/recent_v1',
  PREFS: '@pulsemusic/prefs_v1',
  SORT: '@pulsemusic/sort_v1',
  THEME: '@pulsemusic/theme_v1',
  THEME_MODE: '@pulsemusic/theme_mode_v1',
  CONTRAST: '@pulsemusic/contrast_v1',
  ACCENT: '@pulsemusic/accent_v1',
  OVERRIDES: '@pulsemusic/overrides_v1',
  EQ: '@pulsemusic/eq_v1',
} as const;

export interface PlayerPrefs {
  shuffle: boolean;
  repeatMode: RepeatMode;
}

const DEFAULT_PREFS: PlayerPrefs = {
  shuffle: false,
  repeatMode: 'off',
};

const DEFAULT_EQ: EqualizerSettings = {
  enabled: false,
  preset: 'Flat',
  bands: [0, 0, 0, 0, 0],
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

export const storage = {
  loadPlaylists: () => readJson<Playlist[]>(KEYS.PLAYLISTS, []),
  savePlaylists: (playlists: Playlist[]) => writeJson(KEYS.PLAYLISTS, playlists),

  loadFavorites: () => readJson<string[]>(KEYS.FAVORITES, []),
  saveFavorites: (ids: string[]) => writeJson(KEYS.FAVORITES, ids),

  loadRecent: () => readJson<string[]>(KEYS.RECENT, []),
  saveRecent: (ids: string[]) => writeJson(KEYS.RECENT, ids),

  loadPrefs: () => readJson<PlayerPrefs>(KEYS.PREFS, DEFAULT_PREFS),
  savePrefs: (prefs: PlayerPrefs) => writeJson(KEYS.PREFS, prefs),

  loadSort: () => readJson<SortOption>(KEYS.SORT, 'title_asc'),
  saveSort: (sort: SortOption) => writeJson(KEYS.SORT, sort),

  loadTheme: () => readJson<ThemeId>(KEYS.THEME, 'midnight'),
  saveTheme: (theme: ThemeId) => writeJson(KEYS.THEME, theme),

  loadThemeMode: () => readJson<ThemeMode | null>(KEYS.THEME_MODE, null),
  saveThemeMode: (mode: ThemeMode) => writeJson(KEYS.THEME_MODE, mode),

  loadContrast: () => readJson<ContrastLevel | null>(KEYS.CONTRAST, null),
  saveContrast: (contrast: ContrastLevel) => writeJson(KEYS.CONTRAST, contrast),

  loadAccent: () => readJson<AccentId>(KEYS.ACCENT, 'blue'),
  saveAccent: (accent: AccentId) => writeJson(KEYS.ACCENT, accent),

  loadOverrides: () => readJson<Record<string, TrackMetadataOverride>>(KEYS.OVERRIDES, {}),
  saveOverrides: (overrides: Record<string, TrackMetadataOverride>) =>
    writeJson(KEYS.OVERRIDES, overrides),

  loadEqualizer: () => readJson<EqualizerSettings>(KEYS.EQ, DEFAULT_EQ),
  saveEqualizer: (eq: EqualizerSettings) => writeJson(KEYS.EQ, eq),
};
