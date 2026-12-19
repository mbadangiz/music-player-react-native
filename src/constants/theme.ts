import type { AccentId, ContrastLevel, ThemeId, ThemeMode } from '../types/music';

export interface ThemePalette {
  label: string;
  isDark: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
}

export const CONTRAST_OPTIONS: {
  id: ContrastLevel;
  label: string;
  subtitle: string;
}[] = [
  { id: 'soft', label: 'Soft', subtitle: 'Low' },
  { id: 'standard', label: 'Balanced', subtitle: 'Default' },
  { id: 'high', label: 'High', subtitle: 'Crisp' },
];

export const MODE_CONTRAST_PALETTES: Record<
  ThemeMode,
  Record<ContrastLevel, ThemePalette>
> = {
  dark: {
    soft: {
      label: 'Soft Dark',
      isDark: true,
      background: '#131A26',
      surface: '#1A2332',
      surfaceElevated: '#212C3F',
      card: '#1D2738',
      border: '#2A374E',
      textPrimary: '#D8E1EE',
      textSecondary: '#98A8BE',
      textMuted: '#6E7F97',
    },
    standard: {
      label: 'Balanced Dark',
      isDark: true,
      background: '#070B14',
      surface: '#0E1525',
      surfaceElevated: '#151F34',
      card: '#111A2E',
      border: '#1E2C4A',
      textPrimary: '#F1F5F9',
      textSecondary: '#94A3B8',
      textMuted: '#64748B',
    },
    high: {
      label: 'High Contrast Dark',
      isDark: true,
      background: '#000000',
      surface: '#09090D',
      surfaceElevated: '#12121A',
      card: '#0D0D14',
      border: '#3F4A60',
      textPrimary: '#FFFFFF',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
    },
  },
  light: {
    soft: {
      label: 'Soft Light',
      isDark: false,
      background: '#E8EEF5',
      surface: '#F4F7FB',
      surfaceElevated: '#F9FBFD',
      card: '#E2E9F2',
      border: '#CBD5E1',
      textPrimary: '#243247',
      textSecondary: '#526277',
      textMuted: '#738297',
    },
    standard: {
      label: 'Balanced Light',
      isDark: false,
      background: '#F4F7FB',
      surface: '#FFFFFF',
      surfaceElevated: '#FFFFFF',
      card: '#EEF2F8',
      border: '#D6DFEB',
      textPrimary: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
    },
    high: {
      label: 'High Contrast Light',
      isDark: false,
      background: '#FFFFFF',
      surface: '#FFFFFF',
      surfaceElevated: '#F8FAFC',
      card: '#F1F5F9',
      border: '#64748B',
      textPrimary: '#020617',
      textSecondary: '#1E293B',
      textMuted: '#334155',
    },
  },
};

export const THEME_PRESETS: Record<ThemeId, ThemePalette> = {
  midnight: MODE_CONTRAST_PALETTES.dark.standard,
  obsidian: MODE_CONTRAST_PALETTES.dark.high,
  slate: MODE_CONTRAST_PALETTES.dark.soft,
  light: MODE_CONTRAST_PALETTES.light.standard,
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

export function deriveModeAndContrast(themeId: ThemeId): {
  mode: ThemeMode;
  contrast: ContrastLevel;
} {
  if (themeId === 'light') return { mode: 'light', contrast: 'standard' };
  if (themeId === 'obsidian') return { mode: 'dark', contrast: 'high' };
  if (themeId === 'slate') return { mode: 'dark', contrast: 'soft' };
  return { mode: 'dark', contrast: 'standard' };
}

const ACCENT_TINTS: Record<
  AccentId,
  Record<ThemeMode, Record<ContrastLevel, Pick<ThemePalette, 'background' | 'surface' | 'surfaceElevated' | 'card' | 'border'>>>
> = {
  blue: {
    dark: {
      soft: { background: '#131A26', surface: '#1A2332', surfaceElevated: '#212C3F', card: '#1D2738', border: '#2D3E5B' },
      standard: { background: '#070B14', surface: '#0E1525', surfaceElevated: '#151F34', card: '#111A2E', border: '#1E2C4A' },
      high: { background: '#000000', surface: '#080A10', surfaceElevated: '#101521', card: '#0C101A', border: '#3B5998' },
    },
    light: {
      soft: { background: '#E8EFF8', surface: '#F3F7FC', surfaceElevated: '#FAFCFF', card: '#DFE9F5', border: '#BDD0E8' },
      standard: { background: '#F3F7FC', surface: '#FFFFFF', surfaceElevated: '#FFFFFF', card: '#EBF2FA', border: '#C9D9EE' },
      high: { background: '#FFFFFF', surface: '#FFFFFF', surfaceElevated: '#F5F9FF', card: '#ECF3FC', border: '#6088C4' },
    },
  },
  cyan: {
    dark: {
      soft: { background: '#102026', surface: '#162A31', surfaceElevated: '#1D353E', card: '#192F37', border: '#284C57' },
      standard: { background: '#061216', surface: '#0C1D24', surfaceElevated: '#122932', card: '#0F222A', border: '#1B3D4A' },
      high: { background: '#000000', surface: '#060C0E', surfaceElevated: '#0C171B', card: '#091114', border: '#227C8E' },
    },
    light: {
      soft: { background: '#E5F2F5', surface: '#F1F9FB', surfaceElevated: '#F8FDFF', card: '#D9ECF0', border: '#B2D5DE' },
      standard: { background: '#F0F8FA', surface: '#FFFFFF', surfaceElevated: '#FFFFFF', card: '#E6F3F6', border: '#C1DEE6' },
      high: { background: '#FFFFFF', surface: '#FFFFFF', surfaceElevated: '#F2FAFC', card: '#E8F5F8', border: '#3D8FA1' },
    },
  },
  indigo: {
    dark: {
      soft: { background: '#171729', surface: '#1F1F36', surfaceElevated: '#272744', card: '#22223C', border: '#3A3A63' },
      standard: { background: '#090916', surface: '#111127', surfaceElevated: '#191936', card: '#14142E', border: '#282854' },
      high: { background: '#000000', surface: '#080812', surfaceElevated: '#111122', card: '#0C0C1A', border: '#5456A8' },
    },
    light: {
      soft: { background: '#ECECFA', surface: '#F5F5FD', surfaceElevated: '#FAFAFF', card: '#E3E4F7', border: '#C6C7EC' },
      standard: { background: '#F4F4FC', surface: '#FFFFFF', surfaceElevated: '#FFFFFF', card: '#ECECFD', border: '#CFCFF0' },
      high: { background: '#FFFFFF', surface: '#FFFFFF', surfaceElevated: '#F6F6FF', card: '#EEEEFD', border: '#6A6CC2' },
    },
  },
  emerald: {
    dark: {
      soft: { background: '#11211C', surface: '#172C25', surfaceElevated: '#1E382F', card: '#1A312A', border: '#2B5245' },
      standard: { background: '#06120E', surface: '#0C1F18', surfaceElevated: '#122C23', card: '#0F241D', border: '#1B4335' },
      high: { background: '#000000', surface: '#060D0A', surfaceElevated: '#0C1914', card: '#09130F', border: '#267D60' },
    },
    light: {
      soft: { background: '#E6F4EE', surface: '#F2FAF6', surfaceElevated: '#F8FDFB', card: '#DAEEE5', border: '#B4DAC8' },
      standard: { background: '#F1F9F5', surface: '#FFFFFF', surfaceElevated: '#FFFFFF', card: '#E6F4EE', border: '#C2E2D3' },
      high: { background: '#FFFFFF', surface: '#FFFFFF', surfaceElevated: '#F2FBF7', card: '#E7F6F0', border: '#3A8E71' },
    },
  },
  rose: {
    dark: {
      soft: { background: '#23151C', surface: '#2F1C25', surfaceElevated: '#3C232F', card: '#341F29', border: '#573143' },
      standard: { background: '#13080D', surface: '#200D16', surfaceElevated: '#2D131F', card: '#25101A', border: '#471F31' },
      high: { background: '#000000', surface: '#0E060A', surfaceElevated: '#1A0C13', card: '#14090E', border: '#993855' },
    },
    light: {
      soft: { background: '#F8E9EE', surface: '#FCF3F6', surfaceElevated: '#FFFAFC', card: '#F3DDE5', border: '#E4BDCB' },
      standard: { background: '#FCF2F5', surface: '#FFFFFF', surfaceElevated: '#FFFFFF', card: '#F7E7EC', border: '#EBCBD6' },
      high: { background: '#FFFFFF', surface: '#FFFFFF', surfaceElevated: '#FFF5F8', card: '#FCEBF0', border: '#B85673' },
    },
  },
};

export function getAccentTintedPalette(
  mode: ThemeMode,
  contrast: ContrastLevel,
  accentId: AccentId = 'blue',
): ThemePalette {
  const baseText = MODE_CONTRAST_PALETTES[mode][contrast];
  const tinted = ACCENT_TINTS[accentId]?.[mode]?.[contrast] ?? ACCENT_TINTS.blue[mode][contrast];
  return {
    ...baseText,
    ...tinted,
  };
}

export function getThemeColors(
  themeId: ThemeId,
  accentId: AccentId,
  themeMode?: ThemeMode,
  contrastLevel?: ContrastLevel,
) {
  const fallback = deriveModeAndContrast(themeId);
  const mode = themeMode ?? fallback.mode;
  const contrast = contrastLevel ?? fallback.contrast;
  const base = getAccentTintedPalette(mode, contrast, accentId);
  const accent = ACCENT_PRESETS[accentId] ?? ACCENT_PRESETS.blue;
  const isLight = !base.isDark;
  return {
    ...base,
    ...accent,
    primaryLight: isLight ? accent.primary : accent.primaryLight,
    accent: accent.primary,
    accentMuted: accent.primaryMuted,
    danger: '#EF4444',
    dangerMuted: isLight ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.16)',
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
