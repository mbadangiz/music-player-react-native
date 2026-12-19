import {
  AssetField,
  MediaType,
  PermissionStatus,
  Query,
  getPermissionsAsync,
  requestPermissionsAsync,
} from 'expo-media-library';
import type { Track } from '../types/music';
import { parseTrackMetadata } from '../utils/formatters';

const PAGE_SIZE = 200;
const INFO_BATCH_SIZE = 40;
const MIN_DURATION_SECONDS = 2;
const IGNORED_MIDI_PATTERN = /\.midi?(?=$|\s|\(|\)|\[|\])/i;

function isIgnoredAudioFile(filename?: string | null, uri?: string | null): boolean {
  const candidates = [filename, uri];
  for (const raw of candidates) {
    if (!raw) continue;
    let target = raw.split('?')[0];
    try {
      target = decodeURIComponent(target);
    } catch {
      // Keep raw string if URI decoding fails
    }
    if (IGNORED_MIDI_PATTERN.test(target)) {
      return true;
    }
  }
  return false;
}

export async function checkAudioPermission(): Promise<PermissionStatus> {
  const result = await getPermissionsAsync(false, ['audio']);
  return result.status;
}

export async function requestAudioPermission(): Promise<PermissionStatus> {
  const result = await requestPermissionsAsync(false, ['audio']);
  return result.status;
}

/**
 * Scans device storage for offline audio files using expo-media-library's Query API.
 */
export async function scanDeviceAudio(): Promise<Track[]> {
  const tracks: Track[] = [];
  let offset = 0;

  while (true) {
    const assets = await new Query()
      .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
      .orderBy({ key: AssetField.MODIFICATION_TIME, ascending: false })
      .limit(PAGE_SIZE)
      .offset(offset)
      .exe();

    if (assets.length === 0) {
      break;
    }

    for (let i = 0; i < assets.length; i += INFO_BATCH_SIZE) {
      const batch = assets.slice(i, i + INFO_BATCH_SIZE);
      const infos = await Promise.all(
        batch.map(async (asset) => {
          try {
            return await asset.getInfo();
          } catch {
            return null;
          }
        }),
      );

      for (const info of infos) {
        if (!info || !info.uri) continue;
        if (isIgnoredAudioFile(info.filename, info.uri)) continue;
        // On Android, expo-media-library's next Query API returns MediaStore.Audio.DURATION in milliseconds.
        const rawDuration = info.duration ?? 0;
        const duration = rawDuration > 0 ? rawDuration / 1000 : 0;
        if (duration > 0 && duration < MIN_DURATION_SECONDS) continue;

        const meta = parseTrackMetadata(info.filename, info.uri);
        tracks.push({
          id: info.id,
          uri: info.uri,
          filename: info.filename,
          title: meta.title,
          artist: meta.artist,
          album: meta.album,
          folderName: meta.folderName,
          folderPath: meta.folderPath,
          duration,
          extension: meta.extension,
          modificationTime: info.modificationTime ?? 0,
        });
      }
    }

    if (assets.length < PAGE_SIZE) {
      break;
    }
    offset += PAGE_SIZE;
  }

  return tracks.sort((a, b) => a.title.localeCompare(b.title));
}
