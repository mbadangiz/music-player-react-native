export type RepeatMode = 'off' | 'all' | 'one';

export type LibraryTab = 'songs' | 'albums' | 'artists' | 'folders';

export type SortOption =
  | 'title_asc'
  | 'title_desc'
  | 'date_desc'
  | 'date_asc'
  | 'duration_desc'
  | 'duration_asc'
  | 'artist_asc';

export type ThemeId = 'midnight' | 'obsidian' | 'slate' | 'light';

export type ThemeMode = 'dark' | 'light';

export type ContrastLevel = 'soft' | 'standard' | 'high';

export type AccentId = 'blue' | 'cyan' | 'indigo' | 'emerald' | 'rose';

export interface TrackMetadataOverride {
  title?: string;
  artist?: string;
  album?: string;
}

export interface EqualizerSettings {
  enabled: boolean;
  preset: string;
  bands: [number, number, number, number, number]; // 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz (-12..+12 dB)
}

export interface Track {
  id: string;
  uri: string;
  filename: string;
  title: string;
  artist: string;
  album: string;
  folderName: string;
  folderPath: string;
  duration: number; // seconds
  extension: string;
  modificationTime: number;
  artworkUri?: string;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TrackGroup {
  id: string;
  name: string;
  subtitle: string;
  tracks: Track[];
  totalDuration: number;
}
