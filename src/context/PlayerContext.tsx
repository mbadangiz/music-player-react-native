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
import {
  getTrackArtworkUri,
  prefetchTrackArtwork,
} from '../services/artworkExtractor';
import { storage } from '../services/storage';
import {
  applyEqualizerToPlaylist,
  releaseEqualizer,
} from '../../modules/music-equalizer';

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

function shuffleTracks(list: Track[]): Track[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildShuffledQueueKeepingCurrent(sourceQueue: Track[], currentTrack: Track): Track[] {
  const remaining = [...sourceQueue];
  const currentIdx = remaining.findIndex((t) => t.id === currentTrack.id);
  if (currentIdx !== -1) {
    remaining.splice(currentIdx, 1);
  }
  return [currentTrack, ...shuffleTracks(remaining)];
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
  shuffle: boolean;
  repeatMode: RepeatMode;
  getCurrentTime: () => number;
  playTrack: (track: Track, newQueue?: Track[]) => void;
  playShuffled: (tracksToPlay: Track[]) => void;
  playNextInQueue: (track: Track) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: (forcePrevious?: boolean) => void;
  seekTo: (seconds: number) => Promise<void>;
  dismissPlayer: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  findInListTarget: { trackId: string; nonce: number } | null;
  requestFindInList: (trackId: string) => void;
  clearFindInList: () => void;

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

interface PlaybackProgressContextValue {
  isBuffering: boolean;
  currentTime: number;
  duration: number;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);
const PlaybackProgressContext = createContext<PlaybackProgressContextValue | null>(null);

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
  const [findInListTarget, setFindInListTarget] = useState<{
    trackId: string;
    nonce: number;
  } | null>(null);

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
  const originalQueueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef(currentIndex);
  const currentTrackIdRef = useRef<string | null>(null);
  const currentTimeRef = useRef(currentTime);
  const isReorderingQueueRef = useRef(false);
  const nativeQueueSyncedRef = useRef(true);
  const nativeAnchorRef = useRef({ jsIndex: 0, nativeIndex: 0 });
  const queueSyncGenerationRef = useRef(0);
  const startQueueAtRef = useRef<((finalQueue: Track[], index: number) => void) | null>(null);
  const isMountedRef = useRef(true);
  const shuffleRef = useRef(shuffle);
  const repeatModeRef = useRef(repeatMode);
  const equalizerRef = useRef(equalizer);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
    currentTrackIdRef.current =
      currentIndex >= 0 && currentIndex < queueRef.current.length
        ? queueRef.current[currentIndex].id
        : null;
  }, [currentIndex]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    shuffleRef.current = shuffle;
  }, [shuffle]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
    if (playlistRef.current) {
      playlistRef.current.loop = toPlaylistLoop(repeatMode);
    }
  }, [repeatMode]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (queue.length === 0 || currentIndex < 0) return;
    const toWarm: Track[] = [];
    for (let offset = -2; offset <= 2; offset += 1) {
      const idx = (currentIndex + offset + queue.length) % queue.length;
      if (queue[idx]) {
        toWarm.push(queue[idx]);
      }
    }
    prefetchTrackArtwork(toWarm);
  }, [queue, currentIndex]);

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
    equalizerRef.current = eq;
    setEqualizerState(eq);
    storage.saveEqualizer(eq);
    void applyEqualizerToPlaylist(playlistRef.current, eq.enabled, eq.bands);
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
      if (
        artworkUrl &&
        playlistRef.current === playlist &&
        currentTrackIdRef.current === track.id
      ) {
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

      trackSub = playlist.addListener(
        'trackChanged',
        ({ previousIndex: prevNativeIdx, currentIndex: nextNativeIdx }) => {
          if (!isMounted || isReorderingQueueRef.current) return;
          const activeQueue = queueRef.current;
          const anchor = nativeAnchorRef.current;
          if (
            prevNativeIdx > 0 &&
            nextNativeIdx === 0 &&
            anchor.nativeIndex === 0 &&
            anchor.jsIndex > 0 &&
            activeQueue.length > 0
          ) {
            startQueueAtRef.current?.(activeQueue, 0);
            return;
          }
          if (nextNativeIdx < anchor.nativeIndex) {
            return;
          }
          const nextIdx = anchor.jsIndex + (nextNativeIdx - anchor.nativeIndex);
          if (nextIdx >= 0 && nextIdx < activeQueue.length) {
            const nextTrack = activeQueue[nextIdx];
            if (
              nextTrack.id === currentTrackIdRef.current &&
              nextIdx === currentIndexRef.current
            ) {
              return;
            }
            currentIndexRef.current = nextIdx;
            currentTrackIdRef.current = nextTrack.id;
            setCurrentIndex(nextIdx);
            setCurrentTime(0);
            setDuration(nextTrack.duration);
            recordRecent(nextTrack.id);
            if (playlist) {
              syncLockScreenForTrack(playlist, nextTrack);
            }
          }
        },
      );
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
          shuffleRef.current = savedPrefs.shuffle;
          setShuffle(savedPrefs.shuffle);
          repeatModeRef.current = savedPrefs.repeatMode;
          setRepeatMode(savedPrefs.repeatMode);
          setThemeIdState(savedTheme);
          setAccentIdState(savedAccent);
          setTrackOverrides(savedOverrides);
          equalizerRef.current = savedEq;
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
        releaseEqualizer();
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

  useEffect(() => {
    equalizerRef.current = equalizer;
    if (playlistRef.current && currentTrack) {
      void applyEqualizerToPlaylist(
        playlistRef.current,
        equalizer.enabled,
        equalizer.bands,
      );
    }
  }, [equalizer, isPlaying, currentTrack]);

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

  const scheduleChunkedTailFill = useCallback(
    (playlist: AudioPlaylist, finalQueue: Track[], startAfterIndex: number, gen: number) => {
      let afterCursor = startAfterIndex;
      const CHUNK_SIZE = 25;

      const step = () => {
        if (
          !isMountedRef.current ||
          queueSyncGenerationRef.current !== gen ||
          playlistRef.current !== playlist
        ) {
          return;
        }
        let ops = 0;
        while (afterCursor < finalQueue.length && ops < CHUNK_SIZE) {
          playlist.add({ uri: finalQueue[afterCursor].uri });
          afterCursor += 1;
          ops += 1;
        }
        if (afterCursor < finalQueue.length) {
          setTimeout(step, 0);
        } else {
          nativeQueueSyncedRef.current = true;
        }
      };

      requestAnimationFrame(() => {
        if (
          !isMountedRef.current ||
          queueSyncGenerationRef.current !== gen ||
          playlistRef.current !== playlist
        ) {
          return;
        }
        setTimeout(step, 260);
      });
    },
    [],
  );

  const startQueueAt = useCallback(
    (finalQueue: Track[], index: number) => {
      const playlist = playlistRef.current;
      const track = finalQueue[index];
      if (!playlist || !track) return;

      const gen = ++queueSyncGenerationRef.current;
      const anchor = nativeAnchorRef.current;
      const targetNativeIdx = anchor.nativeIndex + (index - anchor.jsIndex);
      const canReuseNative =
        nativeQueueSyncedRef.current &&
        isSameQueue(queueRef.current, finalQueue) &&
        targetNativeIdx >= anchor.nativeIndex &&
        targetNativeIdx < playlist.trackCount;

      if (!isSameQueue(queueRef.current, finalQueue)) {
        queueRef.current = finalQueue;
        setQueue(finalQueue);
      }

      currentIndexRef.current = index;
      currentTrackIdRef.current = track.id;
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(track.duration);

      if (canReuseNative) {
        playlist.skipTo(targetNativeIdx);
        playlist.play();
      } else if (finalQueue.length <= 15) {
        isReorderingQueueRef.current = true;
        nativeQueueSyncedRef.current = true;
        nativeAnchorRef.current = { jsIndex: 0, nativeIndex: 0 };
        playlist.clear();
        for (const item of finalQueue) {
          playlist.add({ uri: item.uri });
        }
        playlist.skipTo(index);
        playlist.play();
        isReorderingQueueRef.current = false;
      } else {
        isReorderingQueueRef.current = true;
        nativeAnchorRef.current = { jsIndex: index, nativeIndex: 0 };
        playlist.clear();
        playlist.add({ uri: track.uri });
        playlist.skipTo(0);
        playlist.play();
        isReorderingQueueRef.current = false;

        if (index + 1 < finalQueue.length) {
          nativeQueueSyncedRef.current = false;
          scheduleChunkedTailFill(playlist, finalQueue, index + 1, gen);
        } else {
          nativeQueueSyncedRef.current = true;
        }
      }

      void applyEqualizerToPlaylist(
        playlist,
        equalizerRef.current.enabled,
        equalizerRef.current.bands,
      );
      syncLockScreenForTrack(playlist, track);
      recordRecent(track.id);
    },
    [recordRecent, scheduleChunkedTailFill, syncLockScreenForTrack],
  );

  useEffect(() => {
    startQueueAtRef.current = startQueueAt;
  }, [startQueueAt]);

  const scheduleNativeTailSyncFromCurrent = useCallback(
    (targetQueue: Track[], targetIndex: number, gen: number) => {
      const playlist = playlistRef.current;
      if (!playlist || targetIndex < 0 || targetIndex >= targetQueue.length) {
        return;
      }

      nativeQueueSyncedRef.current = false;

      let curNativeIdx = Math.max(0, playlist.currentIndex);
      if (playlist.trackCount === 0) {
        playlist.add({ uri: targetQueue[targetIndex].uri });
        curNativeIdx = 0;
      }
      nativeAnchorRef.current = { jsIndex: targetIndex, nativeIndex: curNativeIdx };

      let phase: 'trimTail' | 'fillTail' = 'trimTail';
      let afterCursor = targetIndex + 1;
      const CHUNK_SIZE = 25;

      const step = () => {
        if (
          !isMountedRef.current ||
          queueSyncGenerationRef.current !== gen ||
          playlistRef.current !== playlist
        ) {
          return;
        }

        let ops = 0;
        if (phase === 'trimTail') {
          while (playlist.trackCount > curNativeIdx + 1 && ops < CHUNK_SIZE) {
            playlist.remove(playlist.trackCount - 1);
            ops += 1;
          }
          if (playlist.trackCount <= curNativeIdx + 1) {
            phase = 'fillTail';
          }
        }

        if (phase === 'fillTail') {
          while (afterCursor < targetQueue.length && ops < CHUNK_SIZE) {
            playlist.add({ uri: targetQueue[afterCursor].uri });
            afterCursor += 1;
            ops += 1;
          }
        }

        if (phase === 'trimTail' || afterCursor < targetQueue.length) {
          setTimeout(step, 0);
        } else {
          nativeQueueSyncedRef.current = true;
        }
      };

      requestAnimationFrame(() => {
        if (
          !isMountedRef.current ||
          queueSyncGenerationRef.current !== gen ||
          playlistRef.current !== playlist
        ) {
          return;
        }
        setTimeout(step, 0);
      });
    },
    [],
  );

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[]) => {
      const hasNewQueue = Boolean(newQueue && newQueue.length > 0);
      const baseQueue = hasNewQueue
        ? newQueue!
        : queueRef.current.length > 0
          ? queueRef.current
          : [track];

      let index = baseQueue.findIndex((t) => t.id === track.id);
      let finalQueue = baseQueue;

      if (index === -1) {
        finalQueue = [track, ...baseQueue];
        index = 0;
      }

      const isPlayingFromSameQueue =
        !hasNewQueue || isSameQueue(queueRef.current, finalQueue);

      if (isPlayingFromSameQueue && queueRef.current.length > 0) {
        const curIdx = queueRef.current.findIndex((t) => t.id === track.id);
        if (curIdx !== -1) {
          startQueueAt(queueRef.current, curIdx);
          return;
        }
      }

      originalQueueRef.current = finalQueue;
      if (shuffleRef.current && finalQueue.length > 1) {
        const shuffled = buildShuffledQueueKeepingCurrent(finalQueue, track);
        startQueueAt(shuffled, 0);
        return;
      }

      startQueueAt(finalQueue, index);
    },
    [startQueueAt],
  );

  const playShuffled = useCallback(
    (tracksToPlay: Track[]) => {
      if (tracksToPlay.length === 0) return;
      originalQueueRef.current = tracksToPlay;
      const shuffled = shuffleTracks(tracksToPlay);
      shuffleRef.current = true;
      setShuffle(true);
      storage.savePrefs({ shuffle: true, repeatMode: repeatModeRef.current });
      startQueueAt(shuffled, 0);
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

      const anchor = nativeAnchorRef.current;
      const nativeInsertAt = anchor.nativeIndex + (insertAt - anchor.jsIndex);
      if (
        nativeQueueSyncedRef.current &&
        nativeInsertAt > anchor.nativeIndex &&
        nativeInsertAt <= playlist.trackCount
      ) {
        playlist.insert({ uri: track.uri }, nativeInsertAt);
      } else {
        const gen = ++queueSyncGenerationRef.current;
        scheduleNativeTailSyncFromCurrent(nextQueue, curIdx, gen);
      }

      if (originalQueueRef.current.length > 0) {
        const origCurIdx = originalQueueRef.current.findIndex(
          (t) => t.id === currentTrack.id,
        );
        const origInsertAt =
          origCurIdx !== -1 ? origCurIdx + 1 : originalQueueRef.current.length;
        const nextOrig = [...originalQueueRef.current];
        nextOrig.splice(origInsertAt, 0, track);
        originalQueueRef.current = nextOrig;
      }
    },
    [currentTrack, playTrack, scheduleNativeTailSyncFromCurrent],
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

  const commitOptimisticTrackIndex = useCallback(
    (playlist: AudioPlaylist, activeQueue: Track[], targetIdx: number) => {
      const targetTrack = activeQueue[targetIdx];
      if (!targetTrack) return;
      currentIndexRef.current = targetIdx;
      currentTrackIdRef.current = targetTrack.id;
      setCurrentIndex(targetIdx);
      setCurrentTime(0);
      setDuration(targetTrack.duration);
      syncLockScreenForTrack(playlist, targetTrack);
      recordRecent(targetTrack.id);
    },
    [recordRecent, syncLockScreenForTrack],
  );

  const playNext = useCallback(() => {
    const playlist = playlistRef.current;
    const activeQueue = queueRef.current;
    if (!playlist || activeQueue.length === 0) return;

    const nextIdx = currentIndexRef.current + 1;
    if (nextIdx >= activeQueue.length) {
      if (shuffleRef.current && activeQueue.length > 1) {
        const base =
          originalQueueRef.current.length > 0 ? originalQueueRef.current : activeQueue;
        const freshQueue = shuffleTracks(base);
        const lastTrack = activeQueue[currentIndexRef.current];
        if (freshQueue.length > 1 && lastTrack && freshQueue[0].id === lastTrack.id) {
          [freshQueue[0], freshQueue[1]] = [freshQueue[1], freshQueue[0]];
        }
        startQueueAt(freshQueue, 0);
        return;
      }
      const anchor = nativeAnchorRef.current;
      if (
        anchor.jsIndex > 0 ||
        anchor.nativeIndex > 0 ||
        !nativeQueueSyncedRef.current ||
        playlist.trackCount === 0
      ) {
        startQueueAt(activeQueue, 0);
        return;
      }
      commitOptimisticTrackIndex(playlist, activeQueue, 0);
      playlist.skipTo(0);
      playlist.play();
      return;
    }

    const anchor = nativeAnchorRef.current;
    const targetNativeIdx = anchor.nativeIndex + (nextIdx - anchor.jsIndex);
    if (targetNativeIdx < anchor.nativeIndex || targetNativeIdx >= playlist.trackCount) {
      startQueueAt(activeQueue, nextIdx);
      return;
    }

    commitOptimisticTrackIndex(playlist, activeQueue, nextIdx);
    if (repeatModeRef.current === 'one') {
      playlist.skipTo(targetNativeIdx);
    } else {
      playlist.next();
    }
    playlist.play();
  }, [commitOptimisticTrackIndex, startQueueAt]);

  const playPrevious = useCallback(
    (forcePrevious = false) => {
      const playlist = playlistRef.current;
      const activeQueue = queueRef.current;
      if (!playlist || activeQueue.length === 0) return;

      if (!forcePrevious && currentTimeRef.current > 3) {
        setCurrentTime(0);
        void playlist.seekTo(0);
        return;
      }

      const prevIdx = currentIndexRef.current - 1;
      const targetIdx = prevIdx < 0 ? activeQueue.length - 1 : prevIdx;
      const anchor = nativeAnchorRef.current;
      const targetNativeIdx = anchor.nativeIndex + (targetIdx - anchor.jsIndex);

      if (targetNativeIdx < anchor.nativeIndex || targetNativeIdx >= playlist.trackCount) {
        startQueueAt(activeQueue, targetIdx);
        return;
      }

      commitOptimisticTrackIndex(playlist, activeQueue, targetIdx);
      if (prevIdx < 0 || repeatModeRef.current === 'one') {
        playlist.skipTo(targetNativeIdx);
      } else {
        playlist.previous();
      }
      playlist.play();
    },
    [commitOptimisticTrackIndex, startQueueAt],
  );

  const getCurrentTime = useCallback(() => currentTimeRef.current, []);

  const seekTo = useCallback(async (seconds: number) => {
    const playlist = playlistRef.current;
    if (!playlist) return;
    setCurrentTime(seconds);
    await playlist.seekTo(seconds);
  }, []);

  const dismissPlayer = useCallback(() => {
    const playlist = playlistRef.current;
    queueSyncGenerationRef.current += 1;
    nativeQueueSyncedRef.current = true;
    nativeAnchorRef.current = { jsIndex: 0, nativeIndex: 0 };
    isReorderingQueueRef.current = false;
    lockScreenActiveRef.current = false;
    releaseEqualizer();
    try {
      playlist?.pause();
      playlist?.clearLockScreenControls();
      playlist?.clear();
    } catch {
      // Ignore
    }
    queueRef.current = [];
    originalQueueRef.current = [];
    currentIndexRef.current = -1;
    currentTrackIdRef.current = null;
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const toggleShuffle = useCallback(() => {
    const next = !shuffleRef.current;
    shuffleRef.current = next;
    setShuffle(next);
    storage.savePrefs({ shuffle: next, repeatMode: repeatModeRef.current });

    const curQueue = queueRef.current;
    const curIdx = currentIndexRef.current;
    const activeTrack = curIdx >= 0 && curIdx < curQueue.length ? curQueue[curIdx] : null;
    if (!activeTrack || curQueue.length <= 1) return;

    const gen = ++queueSyncGenerationRef.current;

    if (next) {
      if (originalQueueRef.current.length === 0) {
        originalQueueRef.current = curQueue;
      }
      const shuffled = buildShuffledQueueKeepingCurrent(originalQueueRef.current, activeTrack);
      queueRef.current = shuffled;
      currentIndexRef.current = 0;
      currentTrackIdRef.current = activeTrack.id;
      setQueue(shuffled);
      setCurrentIndex(0);
      scheduleNativeTailSyncFromCurrent(shuffled, 0, gen);
    } else {
      const restored =
        originalQueueRef.current.length > 0 ? originalQueueRef.current : curQueue;
      const targetIndex = restored.findIndex((t) => t.id === activeTrack.id);
      if (targetIndex !== -1) {
        queueRef.current = restored;
        currentIndexRef.current = targetIndex;
        currentTrackIdRef.current = activeTrack.id;
        setQueue(restored);
        setCurrentIndex(targetIndex);
        scheduleNativeTailSyncFromCurrent(restored, targetIndex, gen);
      }
    }
  }, [scheduleNativeTailSyncFromCurrent]);

  const requestFindInList = useCallback((trackId: string) => {
    setFindInListTarget((prev) => ({
      trackId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const clearFindInList = useCallback(() => {
    setFindInListTarget(null);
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

  const progressValue = useMemo<PlaybackProgressContextValue>(
    () => ({
      isBuffering,
      currentTime,
      duration,
    }),
    [isBuffering, currentTime, duration],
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
      shuffle,
      repeatMode,
      getCurrentTime,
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
      findInListTarget,
      requestFindInList,
      clearFindInList,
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
      shuffle,
      repeatMode,
      getCurrentTime,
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
      findInListTarget,
      requestFindInList,
      clearFindInList,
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

  return (
    <PlayerContext.Provider value={value}>
      <PlaybackProgressContext.Provider value={progressValue}>
        {children}
      </PlaybackProgressContext.Provider>
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return ctx;
}

export function usePlaybackProgress(): PlaybackProgressContextValue {
  const ctx = useContext(PlaybackProgressContext);
  if (!ctx) {
    throw new Error('usePlaybackProgress must be used within a PlayerProvider');
  }
  return ctx;
}
