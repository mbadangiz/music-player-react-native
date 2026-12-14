import type { SortOption, Track, TrackGroup } from '../types/music';

/**
 * Formats seconds into M:SS or H:MM:SS.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hours > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hours}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

/**
 * Extracts folder name, folder path, extension, and clean title/artist from filename + URI.
 */
export function parseTrackMetadata(filename: string, uri: string): {
  title: string;
  artist: string;
  album: string;
  folderName: string;
  folderPath: string;
  extension: string;
} {
  const cleanFilename = filename || decodeURIComponent(uri.split('/').pop() ?? 'Unknown Track');
  const dotIndex = cleanFilename.lastIndexOf('.');
  const extension = dotIndex > 0 ? cleanFilename.slice(dotIndex + 1).toUpperCase() : 'AUDIO';
  const baseName = dotIndex > 0 ? cleanFilename.slice(0, dotIndex) : cleanFilename;

  // Strip leading track numbers like "01 - ", "01. ", "1 "
  const withoutTrackNum = baseName.replace(/^\d{1,3}[\s._-]+(?=[A-Za-z\u0600-\u06FF])/, '').trim();

  let artist = 'Unknown Artist';
  let title = withoutTrackNum || baseName;

  const dashSeparator = withoutTrackNum.indexOf(' - ');
  if (dashSeparator > 0) {
    const left = withoutTrackNum.slice(0, dashSeparator).trim();
    const right = withoutTrackNum.slice(dashSeparator + 3).trim();
    if (left.length > 0 && right.length > 0) {
      artist = left;
      title = right;
    }
  }

  // Derive folder info from URI (e.g. file:///storage/emulated/0/Music/Rock/song.mp3)
  let folderPath = '/Music';
  let folderName = 'Music';
  try {
    const decoded = decodeURIComponent(uri);
    const stripped = decoded.replace(/^file:\/\//, '');
    const parts = stripped.split('/').filter(Boolean);
    if (parts.length >= 2) {
      parts.pop(); // remove filename
      folderName = parts[parts.length - 1] || 'Root';
      folderPath = `/${parts.join('/')}`;
    }
  } catch {
    // Keep fallback
  }

  // Use parent folder as album fallback when it's not a generic root folder
  const genericFolders = new Set(['music', 'download', 'downloads', 'audio', '0', 'emulated']);
  const album = genericFolders.has(folderName.toLowerCase()) ? 'Single & Misc' : folderName;

  return {
    title: title.replace(/_/g, ' ').trim(),
    artist: artist.replace(/_/g, ' ').trim(),
    album,
    folderName,
    folderPath,
    extension,
  };
}

function buildGroups(
  tracks: Track[],
  getKey: (track: Track) => string,
  getName: (track: Track) => string,
  getSubtitle: (groupTracks: Track[], track: Track) => string,
): TrackGroup[] {
  const map = new Map<string, Track[]>();
  for (const track of tracks) {
    const key = getKey(track);
    const list = map.get(key);
    if (list) {
      list.push(track);
    } else {
      map.set(key, [track]);
    }
  }

  const groups: TrackGroup[] = [];
  for (const [key, groupTracks] of map.entries()) {
    const first = groupTracks[0];
    const totalDuration = groupTracks.reduce((sum, t) => sum + t.duration, 0);
    groups.push({
      id: key,
      name: getName(first),
      subtitle: getSubtitle(groupTracks, first),
      tracks: groupTracks,
      totalDuration,
    });
  }

  return groups.sort((a, b) => a.name.localeCompare(b.name));
}

export function groupByAlbums(tracks: Track[]): TrackGroup[] {
  return buildGroups(
    tracks,
    (t) => t.album.toLowerCase(),
    (t) => t.album,
    (groupTracks, first) => `${first.artist} · ${groupTracks.length} ${groupTracks.length === 1 ? 'song' : 'songs'}`,
  );
}

export function groupByArtists(tracks: Track[]): TrackGroup[] {
  return buildGroups(
    tracks,
    (t) => t.artist.toLowerCase(),
    (t) => t.artist,
    (groupTracks) => `${groupTracks.length} ${groupTracks.length === 1 ? 'song' : 'songs'} · ${formatDuration(groupTracks.reduce((s, t) => s + t.duration, 0))}`,
  );
}

export function groupByFolders(tracks: Track[]): TrackGroup[] {
  return buildGroups(
    tracks,
    (t) => t.folderPath,
    (t) => t.folderName,
    (groupTracks, first) => `${groupTracks.length} ${groupTracks.length === 1 ? 'song' : 'songs'} · ${first.folderPath}`,
  );
}

export function sortTracks(tracks: Track[], sortBy: SortOption): Track[] {
  const copy = [...tracks];
  switch (sortBy) {
    case 'title_asc':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'title_desc':
      return copy.sort((a, b) => b.title.localeCompare(a.title));
    case 'date_desc':
      return copy.sort((a, b) => b.modificationTime - a.modificationTime);
    case 'date_asc':
      return copy.sort((a, b) => a.modificationTime - b.modificationTime);
    case 'duration_desc':
      return copy.sort((a, b) => b.duration - a.duration);
    case 'duration_asc':
      return copy.sort((a, b) => a.duration - b.duration);
    case 'artist_asc':
      return copy.sort(
        (a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
      );
  }
}
