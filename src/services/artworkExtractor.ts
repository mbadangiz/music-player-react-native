import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

const MAX_READ_BYTES = 1536 * 1024; // 1.5 MB cap for header/tag parsing
const artworkMemoryCache = new Map<string, string | null>();
const inflightExtractions = new Map<string, Promise<string | null>>();

let cacheDir: Directory | null = null;

function getCacheDir(): Directory {
  if (!cacheDir) {
    cacheDir = new Directory(Paths.cache, 'musica_art');
  }
  if (!cacheDir.exists) {
    cacheDir.create({ intermediates: true, idempotent: true });
  }
  return cacheDir;
}

function hashKey(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function readUInt32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

function readUInt24BE(buf: Uint8Array, offset: number): number {
  return ((buf[offset] << 16) | (buf[offset + 1] << 8) | buf[offset + 2]) >>> 0;
}

function readSynchsafe32(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] & 0x7f) << 21) |
    ((buf[offset + 1] & 0x7f) << 14) |
    ((buf[offset + 2] & 0x7f) << 7) |
    (buf[offset + 3] & 0x7f)
  );
}

function findImageMagicOffset(buf: Uint8Array, start: number, end: number): {
  offset: number;
  ext: 'jpg' | 'png';
} | null {
  const limit = Math.min(end, buf.length - 8);
  for (let i = start; i <= limit; i += 1) {
    // JPEG: FF D8 FF
    if (buf[i] === 0xff && buf[i + 1] === 0xd8 && buf[i + 2] === 0xff) {
      return { offset: i, ext: 'jpg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[i] === 0x89 &&
      buf[i + 1] === 0x50 &&
      buf[i + 2] === 0x4e &&
      buf[i + 3] === 0x47 &&
      buf[i + 4] === 0x0d &&
      buf[i + 5] === 0x0a &&
      buf[i + 6] === 0x1a &&
      buf[i + 7] === 0x0a
    ) {
      return { offset: i, ext: 'png' };
    }
  }
  return null;
}

function parseId3v2Picture(buf: Uint8Array): { data: Uint8Array; ext: 'jpg' | 'png' } | null {
  if (buf.length < 10 || buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) {
    return null;
  }

  const version = buf[3];
  const flags = buf[5];
  const tagSize = readSynchsafe32(buf, 6);
  const tagEnd = Math.min(10 + tagSize, buf.length);

  let pos = 10;
  // Skip extended header if present
  if ((flags & 0x40) !== 0 && pos + 4 <= tagEnd) {
    const extSize = version === 4 ? readSynchsafe32(buf, pos) : readUInt32BE(buf, pos);
    pos += version === 4 ? extSize : extSize + 4;
  }

  if (version === 2) {
    // ID3v2.2: 6-byte frame header (3B ID + 3B size)
    while (pos + 6 <= tagEnd) {
      const id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2]);
      const size = readUInt24BE(buf, pos + 3);
      if (size === 0 || pos + 6 + size > tagEnd) break;
      if (id === 'PIC') {
        const magic = findImageMagicOffset(buf, pos + 6, pos + 6 + size);
        if (magic) {
          return { data: buf.subarray(magic.offset, pos + 6 + size), ext: magic.ext };
        }
      }
      pos += 6 + size;
    }
    return null;
  }

  // ID3v2.3 & ID3v2.4: 10-byte frame header
  while (pos + 10 <= tagEnd) {
    if (buf[pos] === 0) break; // Padding
    const id = String.fromCharCode(buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]);
    const size = version === 4 ? readSynchsafe32(buf, pos + 4) : readUInt32BE(buf, pos + 4);
    if (size <= 0 || pos + 10 + size > tagEnd) break;

    if (id === 'APIC') {
      const frameStart = pos + 10;
      const frameEnd = frameStart + size;
      const magic = findImageMagicOffset(buf, frameStart, frameEnd);
      if (magic) {
        return { data: buf.subarray(magic.offset, frameEnd), ext: magic.ext };
      }
    }
    pos += 10 + size;
  }

  return null;
}

function parseFlacPicture(buf: Uint8Array): { data: Uint8Array; ext: 'jpg' | 'png' } | null {
  if (buf.length < 8 || buf[0] !== 0x66 || buf[1] !== 0x4c || buf[2] !== 0x61 || buf[3] !== 0x43) {
    return null;
  }

  let pos = 4;
  while (pos + 4 <= buf.length) {
    const header = buf[pos];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const length = readUInt24BE(buf, pos + 1);
    const blockStart = pos + 4;
    const blockEnd = blockStart + length;
    if (blockEnd > buf.length) break;

    if (blockType === 6 && length > 32) {
      const mimeLen = readUInt32BE(buf, blockStart + 4);
      const descLenOffset = blockStart + 8 + mimeLen;
      if (descLenOffset + 4 <= blockEnd) {
        const descLen = readUInt32BE(buf, descLenOffset);
        const dataLenOffset = descLenOffset + 4 + descLen + 16;
        if (dataLenOffset + 4 <= blockEnd) {
          const dataLen = readUInt32BE(buf, dataLenOffset);
          const dataStart = dataLenOffset + 4;
          if (dataStart + dataLen <= blockEnd) {
            const magic = findImageMagicOffset(buf, dataStart, dataStart + 16);
            return {
              data: buf.subarray(dataStart, dataStart + dataLen),
              ext: magic?.ext ?? 'jpg',
            };
          }
        }
      }
    }

    if (isLast) break;
    pos = blockEnd;
  }

  return null;
}

function parseMp4Cover(buf: Uint8Array): { data: Uint8Array; ext: 'jpg' | 'png' } | null {
  if (buf.length < 12 || buf[4] !== 0x66 || buf[5] !== 0x74 || buf[6] !== 0x79 || buf[7] !== 0x70) {
    return null;
  }
  // Search for 'covr' followed by 'data'
  for (let i = 0; i < buf.length - 24; i += 1) {
    if (
      buf[i] === 0x63 &&
      buf[i + 1] === 0x6f &&
      buf[i + 2] === 0x76 &&
      buf[i + 3] === 0x72
    ) {
      const covrSize = readUInt32BE(buf, i - 4);
      const covrEnd = Math.min(i - 4 + covrSize, buf.length);
      const magic = findImageMagicOffset(buf, i + 4, covrEnd);
      if (magic) {
        return { data: buf.subarray(magic.offset, covrEnd), ext: magic.ext };
      }
    }
  }
  return null;
}

async function extractAndCacheArtwork(trackId: string, uri: string): Promise<string | null> {
  try {
    const dir = getCacheDir();
    const baseName = `art_${hashKey(trackId)}`;

    const existingJpg = new File(dir, `${baseName}.jpg`);
    if (existingJpg.exists) return existingJpg.uri;
    const existingPng = new File(dir, `${baseName}.png`);
    if (existingPng.exists) return existingPng.uri;

    const sourceFile = new File(uri);
    const handle = sourceFile.open(FileMode.ReadOnly);
    let bytes: Uint8Array;
    try {
      const sizeToRead = Math.min(handle.size ?? MAX_READ_BYTES, MAX_READ_BYTES);
      if (sizeToRead < 32) return null;
      bytes = await handle.readBytes(sizeToRead);
    } finally {
      handle.close();
    }

    const extracted =
      parseId3v2Picture(bytes) ??
      parseFlacPicture(bytes) ??
      parseMp4Cover(bytes);

    if (!extracted || extracted.data.length < 64) {
      return null;
    }

    const outFile = new File(dir, `${baseName}.${extracted.ext}`);
    outFile.create({ overwrite: true });
    outFile.writeSync(extracted.data);
    return outFile.uri;
  } catch {
    return null;
  }
}

/**
 * Synchronously returns cached artwork URI if already resolved in memory,
 * or `undefined` if extraction has not completed yet.
 */
export function getCachedTrackArtworkUri(trackId: string): string | null | undefined {
  return artworkMemoryCache.get(trackId);
}

/**
 * Extracts and caches embedded album artwork for an offline audio file.
 * Returns a cached file:// URI or null if no embedded cover is present.
 */
export function getTrackArtworkUri(trackId: string, uri: string): Promise<string | null> {
  if (artworkMemoryCache.has(trackId)) {
    return Promise.resolve(artworkMemoryCache.get(trackId) ?? null);
  }

  const inflight = inflightExtractions.get(trackId);
  if (inflight) {
    return inflight;
  }

  const promise = extractAndCacheArtwork(trackId, uri).then((result) => {
    artworkMemoryCache.set(trackId, result);
    inflightExtractions.delete(trackId);
    return result;
  });

  inflightExtractions.set(trackId, promise);
  return promise;
}

/**
 * Pre-extracts artwork and warms expo-image's memory/disk cache for upcoming tracks.
 */
export function prefetchTrackArtwork(
  tracksToWarm: readonly { id: string; uri: string }[],
): void {
  for (const item of tracksToWarm) {
    if (!item?.id || !item?.uri) continue;
    const cached = artworkMemoryCache.get(item.id);
    if (cached) {
      Image.prefetch(cached, 'memory-disk').catch(() => {});
      continue;
    }
    if (artworkMemoryCache.has(item.id)) {
      continue;
    }
    void getTrackArtworkUri(item.id, item.uri).then((uri) => {
      if (uri) {
        Image.prefetch(uri, 'memory-disk').catch(() => {});
      }
    });
  }
}
