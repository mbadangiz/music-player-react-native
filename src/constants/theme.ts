import type { AccentId, ThemeId } from '../types/music';

export const THEME_PRESETS: Record<
  ThemeId,
  {
    label: string;
    background: string;
    surface: string;
    surfaceElevated: string;
    card: string;
    border: string;
  }
> = {
  midnight: {
    label: 'Midnight Blue',
    background: '#070B14',
    surface: '#0E1525',
    surfaceElevated: '#151F34',
    card: '#111A2E',
    border: '#1E2C4A',
  },
  obsidian: {
    label: 'Pure Obsidian',
    background: '#000000',
    surface: '#0B0B10',
    surfaceElevated: '#14141D',
    card: '#101017',
    border: '#222230',
  },
  slate: {
    label: 'Deep Slate',
    background: '#0B111E',
    surface: '#131C2E',
    surfaceElevated: '#1C2840',
    card: '#162035',
    border: '#273654',
  },
};

export const ACCENT_PRESETS: Record<
  AccentId,
  {
    label: string;
    primary: string;
    primaryLight: string;
    primaryMuted: string;
  }
> = {
  blue: {
    label: 'Electric Blue',
    primary: '#3B82F6',
    primaryLight: '#60A5FA',
    primaryMuted: 'rgba(59, 130, 246, 0.16)',
  },
  cyan: {
    label: 'Cyber Cyan',
    primary: '#06B6D4',
    primaryLight: '#22D3EE',
    primaryMuted: 'rgba(6, 182, 212, 0.16)',
  },
  indigo: {
    label: 'Royal Indigo',
    primary: '#6366F1',
    primaryLight: '#818CF8',
    primaryMuted: 'rgba(99, 102, 241, 0.16)',
  },
  emerald: {
    label: 'Emerald',
    primary: '#10B981',
    primaryLight: '#34D399',
    primaryMuted: 'rgba(16, 185, 129, 0.16)',
  },
  rose: {
    label: 'Crimson Rose',
    primary: '#F43F5E',
    primaryLight: '#FB7185',
    primaryMuted: 'rgba(244, 63, 94, 0.16)',
  },
};

export function getThemeColors(themeId: ThemeId, accentId: AccentId) {
  const base = THEME_PRESETS[themeId] ?? THEME_PRESETS.midnight;
  const accent = ACCENT_PRESETS[accentId] ?? ACCENT_PRESETS.blue;
  return {
    ...base,
    ...accent,
    accent: '#06B6D4',
    accentMuted: 'rgba(6, 182, 212, 0.16)',
    danger: '#EF4444',
    dangerMuted: 'rgba(239, 68, 68, 0.16)',
    textPrimary: '#F1F5F9',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    white: '#FFFFFF',
    black: '#000000',
  };
}

export const COLORS = getThemeColors('midnight', 'blue');

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

const COVER_PALETTES: readonly [string, string][] = [
  ['#0F2957', '#3B82F6'],
  ['#0C3559', '#0EA5E9'],
  ['#083344', '#06B6D4'],
  ['#1E295E', '#6366F1'],
  ['#0F3D4C', '#14B8A6'],
  ['#172554', '#2563EB'],
  ['#0A2E4D', '#38BDF8'],
  ['#1A2E5A', '#60A5FA'],
];

/**
 * Returns a deterministic two-color blue palette for a track/album/artist based on its name.
 */
export function getArtworkPalette(seed: string): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % COVER_PALETTES.length;
  return COVER_PALETTES[index];
}
