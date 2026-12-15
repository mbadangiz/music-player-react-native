import { requireOptionalNativeModule } from 'expo-modules-core';
import type { AudioPlaylist } from 'expo-audio';

interface NativeMusicEqualizerModule {
  applyToPlaylist(
    playlist: AudioPlaylist,
    enabled: boolean,
    bands: number[],
  ): Promise<boolean>;
  release(): void;
}

const nativeEqualizer =
  requireOptionalNativeModule<NativeMusicEqualizerModule>('MusicEqualizer');

export function isEqualizerSupported(): boolean {
  return nativeEqualizer != null;
}

export async function applyEqualizerToPlaylist(
  playlist: AudioPlaylist | null,
  enabled: boolean,
  bands: number[],
): Promise<boolean> {
  if (!nativeEqualizer || !playlist) {
    return false;
  }
  try {
    return await nativeEqualizer.applyToPlaylist(playlist, enabled, bands);
  } catch {
    return false;
  }
}

export function releaseEqualizer(): void {
  try {
    nativeEqualizer?.release();
  } catch {
    // Ignore release errors
  }
}
