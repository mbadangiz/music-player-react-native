import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createAudioPlaylist,
  setAudioModeAsync,
  type AudioLockScreenOptions,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
} from 'expo-audio';
import { PermissionStatus } from 'expo-media-library';
import { getThemeColors } from '../constants/theme';
import type {
  AccentId,
  EqualizerSettings,
  Playlist,
  RepeatMode,
  ThemeId,
  Track,
  TrackMetadataOverride,
} from '../types/music';
import {
  checkAudioPermission,
  requestAudioPermission,
  scanDeviceAudio,
} from '../services/mediaScanner';
import { getTrackArtworkUri } from '../services/artworkExtractor';
import { storage } from '../services/storage';

const LOCK_SCREEN_OPTIONS: AudioLockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
  showSeekForward: true,
  showSeekBackward: true,
};

function toPlaylistLoop(mode: RepeatMode): AudioPlaylistLoopMode {
  if (mode === 'all') return 'all';
  if (mode === 'one') return 'single';
  return 'none';
}

function isSameQueue(a: Track[], b: Track[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id) return false;
  }
  return true;
}

function applyOverrides(
  list: Track[],
  overrides: Record<string, TrackMetadataOverride>,
): Track[] {
  return list.map((t) => {
    const ov = overrides[t.id];
    if (!ov) return t;
    return {
      ...t,
      title: ov.title?.trim() || t.title,
      artist: ov.artist?.trim() || t.artist,
      album: ov.album?.trim() || t.album,
    };
  });
}

interface PlayerContextValue {
  // Theme & Equalizer
  themeId: ThemeId;
  accentId: AccentId;
  themeColors: ReturnType<typeof getThemeColors>;
  setThemeId: (id: ThemeId) => void;
  setAccentId: (id: AccentId) => void;
  equalizer: EqualizerSettings;
  setEqualizer: (eq: EqualizerSettings) => void;

  // Library
  isReady: boolean;
  tracks: Track[];
  isScanning: boolean;
  permissionStatus: PermissionStatus | null;
  scanError: string | null;
  requestAndScan: () => Promise<void>;
  rescanLibrary: () => Promise<void>;
  updateTrackMetadata: (trackId: string, override: TrackMetadataOverride) => void;

  // Playback
  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playTrack: (track: Track, newQueue?: Track[]) => void;
  playShuffled: (tracksToPlay: Track[]) => void;
  playNextInQueue: (track: Track) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (seconds: number) => Promise<void>;
  dismissPlayer: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;

  // Favorites, Recent, Playlists
  favoriteIds: string[];
  favoriteTracks: Track[];
  recentTracks: Track[];
  isFavorite: (trackId: string) => boolean;
  toggleFavorite: (trackId: string) => void;
  playlists: Playlist[];
  createPlaylist: (name: string, initialTrackIds?: string | string[]) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  renamePlaylist: (playlistId: string, name: string) => void;
  addTrackToPlaylist: (playlistId: string, trackId: string) => void;
  addTracksToPlaylist: (playlistId: string, trackIds: string[]) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const playlistRef = useRef<AudioPlaylist | null>(null);
  const lockScreenActiveRef = useRef(false);

  // Appearance & EQ
  const [themeId, setThemeIdState] = useState<ThemeId>('midnight');
  const [accentId, setAccentIdState] = useState<AccentId>('blue');
  const [equalizer, setEqualizerState] = useState<EqualizerSettings>({
    enabled: false,
    preset: 'Flat',
    bands: [0, 0, 0, 0, 0],
  });

  // Library state
  const [isReady, setIsReady] = useState(false);
  const [rawTracks, setRawTracks] = useState<Track[]>([]);
  const [trackOverrides, setTrackOverrides] = useState<Record<string, TrackMetadataOverride>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Playback state
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');

  // Collections state
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const tracks = useMemo(
    () => applyOverrides(rawTracks, trackOverrides),
    [rawTracks, trackOverrides],
  );

  const themeColors = useMemo(
    () => getThemeColors(themeId, accentId),
    [themeId, accentId],
  );

  const queueRef = useRef(queue);
  const currentIndexRef = useRef(currentIndex);
  const shuffleRef = useRef(shuffle);
  const repeatModeRef = useRef(repeatMode);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    shuffleRef.current = shuffle;
  }, [shuffle]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
    if (playlistRef.current) {
      playlistRef.current.loop = toPlaylistLoop(repeatMode);
    }
  }, [repeatMode]);

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    storage.saveTheme(id);
  }, []);

  const setAccentId = useCallback((id: AccentId) => {
    setAccentIdState(id);
    storage.saveAccent(id);
  }, []);

  const setEqualizer = useCallback((eq: EqualizerSettings) => {
    setEqualizerState(eq);
    storage.saveEqualizer(eq);
  }, []);

  const recordRecent = useCallback((trackId: string) => {
    setRecentIds((prev) => {
      const next = [trackId, ...prev.filter((id) => id !== trackId)].slice(0, 30);
      storage.saveRecent(next);
      return next;
    });
  }, []);

  const syncLockScreenForTrack = useCallback((playlist: AudioPlaylist, track: Track) => {
    const baseMeta = {
      title: track.title,
      artist: track.artist,
      albumTitle: track.album,
    };

    try {
      if (!lockScreenActiveRef.current) {
        playlist.setActiveForLockScreen(true, baseMeta, LOCK_SCREEN_OPTIONS);
        lockScreenActiveRef.current = true;
      } else {
        playlist.updateLockScreenMetadata(baseMeta);
      }
    } catch {
      // Ignore lock screen errors
    }

    getTrackArtworkUri(track.id, track.uri).then((artworkUrl) => {
      if (artworkUrl && playlistRef.current === playlist) {
        try {
          playlist.updateLockScreenMetadata({
            ...baseMeta,
            artworkUrl,
          });
        } catch {
          // Ignore if playlist changed/destroyed
        }
      }
    });
  }, []);

  const updateTrackMetadata = useCallback(
    (trackId: string, override: TrackMetadataOverride) => {
      setTrackOverrides((prev) => {
        const next = {
          ...prev,
          [trackId]: { ...prev[trackId], ...override },
        };
        storage.saveOverrides(next);
        return next;
      });

      setQueue((prev) =>
        prev.map((t) =>
          t.id === trackId
            ? {
                ...t,
                title: override.title?.trim() || t.title,
                artist: override.artist?.trim() || t.artist,
                album: override.album?.trim() || t.album,
              }
            : t,
        ),
      );

      const active = queueRef.current[currentIndexRef.current];
      if (active?.id === trackId && playlistRef.current) {
        syncLockScreenForTrack(playlistRef.current, {
          ...active,
          title: override.title?.trim() || active.title,
          artist: override.artist?.trim() || active.artist,
          album: override.album?.trim() || active.album,
        });
      }
    },
    [syncLockScreenForTrack],
  );

  // Initialize audio mode, native AudioPlaylist, persisted data, and initial scan
  useEffect(() => {
    let isMounted = true;
    const readyTimer = setTimeout(() => {
      if (isMounted) setIsReady(true);
    }, 1800);

    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      // Ignore audio mode errors on unsupported environments
    });

    let playlist: AudioPlaylist | null = null;
    let statusSub: { remove: () => void } | null = null;
    let trackSub: { remove: () => void } | null = null;

    try {
      playlist = createAudioPlaylist({
        sources: [],
        updateInterval: 250,
        loop: toPlaylistLoop(repeatModeRef.current),
      });
      playlistRef.current = playlist;

      statusSub = playlist.addListener('playlistStatusUpdate', (status) => {
        if (!isMounted) return;
        setIsPlaying(status.playing);
        setIsBuffering(status.isBuffering);
        setCurrentTime(status.currentTime);
        if (status.duration > 0) {
          setDuration(status.duration);
        }
      });

      trackSub = playlist.addListener('trackChanged', ({ currentIndex: nextIdx }) => {
        if (!isMounted) return;
        const activeQueue = queueRef.current;
        if (nextIdx >= 0 && nextIdx < activeQueue.length) {
          const nextTrack = activeQueue[nextIdx];
          setCurrentIndex(nextIdx);
          setCurrentTime(0);
          setDuration(nextTrack.duration);
          recordRecent(nextTrack.id);
          if (playlist) {
            syncLockScreenForTrack(playlist, nextTrack);
          }
        }
      });
    } catch {
      // Ignore playlist initialization error
    }

    const hydratePromise = Promise.all([
      storage.loadPlaylists(),
      storage.loadFavorites(),
      storage.loadRecent(),
      storage.loadPrefs(),
      storage.loadTheme(),
      storage.loadAccent(),
      storage.loadOverrides(),
      storage.loadEqualizer(),
    ])
      .then(
        ([
          savedPlaylists,
          savedFavorites,
          savedRecent,
          savedPrefs,
          savedTheme,
          savedAccent,
          savedOverrides,
          savedEq,
        ]) => {
          if (!isMounted) return;
          setPlaylists(savedPlaylists);
          setFavoriteIds(savedFavorites);
          setRecentIds(savedRecent);
          setShuffle(savedPrefs.shuffle);
          setRepeatMode(savedPrefs.repeatMode);
          setThemeIdState(savedTheme);
          setAccentIdState(savedAccent);
          setTrackOverrides(savedOverrides);
          setEqualizerState(savedEq);
          if (playlistRef.current) {
            playlistRef.current.loop = toPlaylistLoop(savedPrefs.repeatMode);
          }
        },
      )
      .catch(() => {
        // Ignore storage errors
      });

    const permissionPromise = checkAudioPermission()
      .then(async (status) => {
        if (!isMounted) return;
        setPermissionStatus(status);
        if (status === PermissionStatus.GRANTED) {
          setIsScanning(true);
          try {
            const scanned = await scanDeviceAudio();
            if (isMounted) setRawTracks(scanned);
          } catch (err) {
            if (isMounted) {
              setScanError(err instanceof Error ? err.message : 'Failed to scan audio files');
            }
          } finally {
            if (isMounted) setIsScanning(false);
          }
        }
      })
      .catch(() => {
        // Ignore permission check failure
      });

    Promise.all([hydratePromise, permissionPromise]).finally(() => {
      clearTimeout(readyTimer);
      if (isMounted) setIsReady(true);
    });

    return () => {
      isMounted = false;
      clearTimeout(readyTimer);
      lockScreenActiveRef.current = false;
      try {
        statusSub?.remove();
        trackSub?.remove();
      } catch {
        // Ignore
      }
      try {
        playlist?.clearLockScreenControls();
      } catch {
        // Ignore
      }
      try {
        playlist?.destroy();
      } catch {
        // Ignore
      }
      playlistRef.current = null;
    };
  }, [recordRecent, syncLockScreenForTrack]);

  const rescanLibrary = useCallback(async () => {
    setIsScanning(true);
    setScanError(null);
    try {
      const scanned = await scanDeviceAudio();
      setRawTracks(scanned);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to scan audio files');
    } finally {
      setIsScanning(false);
    }
  }, []);

  const requestAndScan = useCallback(async () => {
    setScanError(null);
    const status = await requestAudioPermission();
    setPermissionStatus(status);
    if (status === PermissionStatus.GRANTED) {
      await rescanLibrary();
    }
  }, [rescanLibrary]);

  const startQueueAt = useCallback(
    (finalQueue: Track[], index: number) => {
      const playlist = playlistRef.current;
      const track = finalQueue[index];
      if (!playlist || !track) return;

      const queueChanged = !isSameQueue(queueRef.current, finalQueue);
      if (queueChanged) {
        playlist.clear();
        for (const item of finalQueue) {
          playlist.add({ uri: item.uri });
        }
        queueRef.current = finalQueue;
        setQueue(finalQueue);
      }

      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(track.duration);
      playlist.skipTo(index);
      playlist.play();
      syncLockScreenForTrack(playlist, track);
      recordRecent(track.id);
    },
    [recordRecent, syncLockScreenForTrack],
  );

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[]) => {
      const baseQueue =
        newQueue && newQueue.length > 0
          ? newQueue
          : queueRef.current.length > 0
            ? queueRef.current
            : [track];

      let index = baseQueue.findIndex((t) => t.id === track.id);
      let finalQueue = baseQueue;

      if (index === -1) {
        finalQueue = [track, ...baseQueue];
        index = 0;
      }

      startQueueAt(finalQueue, index);
    },
    [startQueueAt],
  );

  const playShuffled = useCallback(
    (tracksToPlay: Track[]) => {
      if (tracksToPlay.length === 0) return;
      const copy = [...tracksToPlay];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      setShuffle(true);
      storage.savePrefs({ shuffle: true, repeatMode: repeatModeRef.current });
      startQueueAt(copy, 0);
    },
    [startQueueAt],
  );

  const playNextInQueue = useCallback(
    (track: Track) => {
      const playlist = playlistRef.current;
      if (!currentTrack || !playlist) {
        playTrack(track, [track]);
        return;
      }

      const prevQueue = queueRef.current;
      const curIdx = currentIndexRef.current;
      const insertAt = Math.min(prevQueue.length, Math.max(0, curIdx + 1));
      const nextQueue = [...prevQueue];
      nextQueue.splice(insertAt, 0, track);
      queueRef.current = nextQueue;
      setQueue(nextQueue);
      playlist.insert({ uri: track.uri }, insertAt);
    },
    [currentTrack, playTrack],
  );

  const togglePlayPause = useCallback(() => {
    const playlist = playlistRef.current;
    if (!playlist || !currentTrack) return;
    if (isPlaying) {
      playlist.pause();
    } else {
      playlist.play();
    }
  }, [currentTrack, isPlaying]);

  const playNext = useCallback(() => {
    const playlist = playlistRef.current;
    const activeQueue = queueRef.current;
    if (!playlist || activeQueue.length === 0) return;

    if (shuffleRef.current && activeQueue.length > 1) {
      let nextIdx = Math.floor(Math.random() * activeQueue.length);
      if (nextIdx === currentIndexRef.current) {
        nextIdx = (currentIndexRef.current + 1) % activeQueue.length;
      }
      playlist.skipTo(nextIdx);
      playlist.play();
      return;
    }

    if (currentIndexRef.current + 1 >= activeQueue.length && repeatModeRef.current === 'off') {
      playlist.skipTo(0);
      playlist.play();
      return;
    }

    playlist.next();
    playlist.play();
  }, []);

  const playPrevious = useCallback(() => {
    const playlist = playlistRef.current;
    const activeQueue = queueRef.current;
    if (!playlist || activeQueue.length === 0) return;

    if (currentTime > 3) {
      playlist.seekTo(0);
      return;
    }

    if (currentIndexRef.current - 1 < 0 && repeatModeRef.current === 'off') {
      playlist.skipTo(activeQueue.length - 1);
      playlist.play();
      return;
    }

    playlist.previous();
    playlist.play();
  }, [currentTime]);

  const seekTo = useCallback(async (seconds: number) => {
    const playlist = playlistRef.current;
    if (!playlist) return;
    setCurrentTime(seconds);
    await playlist.seekTo(seconds);
  }, []);

  const dismissPlayer = useCallback(() => {
    const playlist = playlistRef.current;
    lockScreenActiveRef.current = false;
    try {
      playlist?.pause();
      playlist?.clearLockScreenControls();
      playlist?.clear();
    } catch {
      // Ignore
    }
    queueRef.current = [];
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      storage.savePrefs({ shuffle: next, repeatMode: repeatModeRef.current });
      return next;
    });
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      storage.savePrefs({ shuffle: shuffleRef.current, repeatMode: next });
      return next;
    });
  }, []);

  const isFavorite = useCallback(
    (trackId: string) => favoriteIds.includes(trackId),
    [favoriteIds],
  );

  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) => {
      const exists = prev.includes(trackId);
      const next = exists ? prev.filter((id) => id !== trackId) : [trackId, ...prev];
      storage.saveFavorites(next);
      return next;
    });
  }, []);

  const createPlaylist = useCallback(
    (name: string, initialTrackIds?: string | string[]): Playlist => {
      const now = Date.now();
      const ids = Array.isArray(initialTrackIds)
        ? initialTrackIds
        : initialTrackIds
          ? [initialTrackIds]
          : [];
      const playlist: Playlist = {
        id: `pl_${now}_${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || 'Untitled Playlist',
        trackIds: ids,
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => {
        const next = [playlist, ...prev];
        storage.savePlaylists(next);
        return next;
      });
      return playlist;
    },
    [],
  );

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => {
      const next = prev.filter((p) => p.id !== playlistId);
      storage.savePlaylists(next);
      return next;
    });
  }, []);

  const renamePlaylist = useCallback((playlistId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPlaylists((prev) => {
      const next = prev.map((p) =>
        p.id === playlistId ? { ...p, name: trimmed, updatedAt: Date.now() } : p,
      );
      storage.savePlaylists(next);
      return next;
    });
  }, []);

  const addTrackToPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) => {
      const next = prev.map((p) => {
        if (p.id !== playlistId || p.trackIds.includes(trackId)) return p;
        return { ...p, trackIds: [...p.trackIds, trackId], updatedAt: Date.now() };
      });
      storage.savePlaylists(next);
      return next;
    });
  }, []);

  const addTracksToPlaylist = useCallback((playlistId: string, trackIds: string[]) => {
    if (trackIds.length === 0) return;
    setPlaylists((prev) => {
      const next = prev.map((p) => {
        if (p.id !== playlistId) return p;
        const merged = [...p.trackIds];
        for (const id of trackIds) {
          if (!merged.includes(id)) merged.push(id);
        }
        return { ...p, trackIds: merged, updatedAt: Date.now() };
      });
      storage.savePlaylists(next);
      return next;
    });
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) => {
      const next = prev.map((p) => {
        if (p.id !== playlistId) return p;
        return {
          ...p,
          trackIds: p.trackIds.filter((id) => id !== trackId),
          updatedAt: Date.now(),
        };
      });
      storage.savePlaylists(next);
      return next;
    });
  }, []);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const favoriteTracks = useMemo(
    () => favoriteIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t)),
    [favoriteIds, trackMap],
  );

  const recentTracks = useMemo(
    () => recentIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t)),
    [recentIds, trackMap],
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      themeId,
      accentId,
      themeColors,
      setThemeId,
      setAccentId,
      equalizer,
      setEqualizer,
      isReady,
      tracks,
      isScanning,
      permissionStatus,
      scanError,
      requestAndScan,
      rescanLibrary,
      updateTrackMetadata,
      queue,
      currentIndex,
      currentTrack,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      shuffle,
      repeatMode,
      playTrack,
      playShuffled,
      playNextInQueue,
      togglePlayPause,
      playNext,
      playPrevious,
      seekTo,
      dismissPlayer,
      toggleShuffle,
      cycleRepeatMode,
      favoriteIds,
      favoriteTracks,
      recentTracks,
      isFavorite,
      toggleFavorite,
      playlists,
      createPlaylist,
      deletePlaylist,
      renamePlaylist,
      addTrackToPlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
    }),
    [
      themeId,
      accentId,
      themeColors,
      setThemeId,
      setAccentId,
      equalizer,
      setEqualizer,
      isReady,
      tracks,
      isScanning,
      permissionStatus,
      scanError,
      requestAndScan,
      rescanLibrary,
      updateTrackMetadata,
      queue,
      currentIndex,
      currentTrack,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      shuffle,
      repeatMode,
      playTrack,
      playShuffled,
      playNextInQueue,
      togglePlayPause,
      playNext,
      playPrevious,
      seekTo,
      dismissPlayer,
      toggleShuffle,
      cycleRepeatMode,
      favoriteIds,
      favoriteTracks,
      recentTracks,
      isFavorite,
      toggleFavorite,
      playlists,
      createPlaylist,
      deletePlaylist,
      renamePlaylist,
      addTrackToPlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return ctx;
}
