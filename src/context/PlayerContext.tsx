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
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { PermissionStatus } from 'expo-media-library';
import { deriveModeAndContrast, getThemeColors } from '../constants/theme';
import type {
  AccentId,
  ContrastLevel,
  EqualizerSettings,
  Playlist,
  RepeatMode,
  ThemeId,
  ThemeMode,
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

const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

const LOCK_SCREEN_OPTIONS: AudioLockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
  showSeekForward: true,
  showSeekBackward: true,
};

function toPlaylistLoop(mode: RepeatMode): AudioPlaylistLoopMode {
  // JS manages 'all' and 'off' queue advancement in single-track native mode
  // to avoid Android Media3 Invalid PlayerInfo index mismatches on dynamic queues.
  return mode === 'one' ? 'single' : 'none';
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
  themeMode: ThemeMode;
  contrastLevel: ContrastLevel;
  accentId: AccentId;
  themeColors: ReturnType<typeof getThemeColors>;
  setThemeId: (id: ThemeId) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setContrastLevel: (contrast: ContrastLevel) => void;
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
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');
  const [contrastLevel, setContrastLevelState] = useState<ContrastLevel>('standard');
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
    () => getThemeColors(themeId, accentId, themeMode, contrastLevel),
    [themeId, accentId, themeMode, contrastLevel],
  );

  const queueRef = useRef(queue);
  const originalQueueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef(currentIndex);
  const currentTrackIdRef = useRef<string | null>(null);
  const currentTimeRef = useRef(currentTime);
  const isReorderingQueueRef = useRef(false);
  const hasHandledFinishForCurrentRef = useRef(false);
  const trackStartedAtRef = useRef(0);
  const trackSawPlaybackRef = useRef(false);
  const playNextRef = useRef<(() => void) | null>(null);
  const playPreviousRef = useRef<((forcePrevious?: boolean) => void) | null>(null);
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
    const derived = deriveModeAndContrast(id);
    setThemeIdState(id);
    setThemeModeState(derived.mode);
    setContrastLevelState(derived.contrast);
    storage.saveTheme(id);
    storage.saveThemeMode(derived.mode);
    storage.saveContrast(derived.contrast);
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    storage.saveThemeMode(mode);
  }, []);

  const setContrastLevel = useCallback((contrast: ContrastLevel) => {
    setContrastLevelState(contrast);
    storage.saveContrast(contrast);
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
    if (IS_EXPO_GO) {
      return;
    }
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
        if (status.playing || status.currentTime > 0.5) {
          trackSawPlaybackRef.current = true;
        }
        const elapsedMs = Date.now() - trackStartedAtRef.current;
        const reachedNearEnd =
          status.duration > 0 && status.currentTime >= Math.max(0.5, status.duration - 2);
        if (
          status.didJustFinish &&
          status.trackCount > 0 &&
          !isReorderingQueueRef.current &&
          !hasHandledFinishForCurrentRef.current &&
          repeatModeRef.current !== 'one' &&
          elapsedMs > 1200 &&
          (trackSawPlaybackRef.current || reachedNearEnd)
        ) {
          const activeQueue = queueRef.current;
          const idx = currentIndexRef.current;
          const canAdvance =
            activeQueue.length > 0 &&
            (idx + 1 < activeQueue.length ||
              repeatModeRef.current === 'all' ||
              (shuffleRef.current && activeQueue.length > 1));
          if (canAdvance) {
            hasHandledFinishForCurrentRef.current = true;
            playNextRef.current?.();
          }
        }
      });

      trackSub = playlist.addListener(
        'trackChanged',
        ({ previousIndex: prevNativeIdx, currentIndex: nextNativeIdx }) => {
          if (!isMounted || isReorderingQueueRef.current) return;
          // Single-item native mode: AudioPlaylist emits sentinel indices for lock-screen controls.
          if (playlist && playlist.trackCount <= 1) {
            if (prevNativeIdx === 0 && nextNativeIdx === 1) {
              playNextRef.current?.();
            } else if (prevNativeIdx === 0 && nextNativeIdx === -1) {
              playPreviousRef.current?.(true);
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
      storage.loadThemeMode(),
      storage.loadContrast(),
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
          savedThemeMode,
          savedContrast,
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
          const derived = deriveModeAndContrast(savedTheme);
          setThemeIdState(savedTheme);
          setThemeModeState(savedThemeMode ?? derived.mode);
          setContrastLevelState(savedContrast ?? derived.contrast);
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
      if (!IS_EXPO_GO) {
        try {
          playlist?.clearLockScreenControls();
        } catch {
          // Ignore
        }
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

  const startQueueAt = useCallback(
    (finalQueue: Track[], index: number) => {
      const playlist = playlistRef.current;
      const track = finalQueue[index];
      if (!playlist || !track) return;

      if (!isSameQueue(queueRef.current, finalQueue)) {
        queueRef.current = finalQueue;
        setQueue(finalQueue);
      }

      hasHandledFinishForCurrentRef.current = false;
      trackStartedAtRef.current = Date.now();
      trackSawPlaybackRef.current = false;
      currentIndexRef.current = index;
      currentTrackIdRef.current = track.id;
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(track.duration);

      // Always keep at most 1 item in the native AudioPlaylist (index 0) so Android
      // Media3 MediaSession never hits out-of-bounds "Invalid PlayerInfo update" crashes
      // during track switches, swipes, shuffle toggles, or dynamic queue changes.
      isReorderingQueueRef.current = true;
      try {
        playlist.clear();
        playlist.add({ uri: track.uri });
        playlist.play();
      } finally {
        isReorderingQueueRef.current = false;
      }

      void applyEqualizerToPlaylist(
        playlist,
        equalizerRef.current.enabled,
        equalizerRef.current.bands,
      );
      syncLockScreenForTrack(playlist, track);
      recordRecent(track.id);
    },
    [recordRecent, syncLockScreenForTrack],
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

      // If the tapped track is already the active track, keep playing/resume from its
      // current position instead of clearing and reloading it from 0:00.
      const playlist = playlistRef.current;
      if (playlist && currentTrackIdRef.current === track.id && playlist.trackCount > 0) {
        if (!isPlayingFromSameQueue) {
          originalQueueRef.current = finalQueue;
          const nextQueue =
            shuffleRef.current && finalQueue.length > 1
              ? buildShuffledQueueKeepingCurrent(finalQueue, track)
              : finalQueue;
          const nextIdx = nextQueue.findIndex((t) => t.id === track.id);
          queueRef.current = nextQueue;
          setQueue(nextQueue);
          if (nextIdx !== -1) {
            currentIndexRef.current = nextIdx;
            setCurrentIndex(nextIdx);
          }
        }
        if (!playlist.playing) {
          playlist.play();
        }
        return;
      }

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
      if (!currentTrack || !playlistRef.current) {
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
    const activeQueue = queueRef.current;
    if (!playlistRef.current || activeQueue.length === 0) return;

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
      startQueueAt(activeQueue, 0);
      return;
    }

    startQueueAt(activeQueue, nextIdx);
  }, [startQueueAt]);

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
      startQueueAt(activeQueue, targetIdx);
    },
    [startQueueAt],
  );

  useEffect(() => {
    playNextRef.current = playNext;
    playPreviousRef.current = playPrevious;
  }, [playNext, playPrevious]);

  const getCurrentTime = useCallback(() => currentTimeRef.current, []);

  const seekTo = useCallback(async (seconds: number) => {
    const playlist = playlistRef.current;
    if (!playlist) return;
    setCurrentTime(seconds);
    await playlist.seekTo(seconds);
  }, []);

  const dismissPlayer = useCallback(() => {
    const playlist = playlistRef.current;
    hasHandledFinishForCurrentRef.current = false;
    trackStartedAtRef.current = 0;
    trackSawPlaybackRef.current = false;
    isReorderingQueueRef.current = false;
    lockScreenActiveRef.current = false;
    releaseEqualizer();
    try {
      playlist?.pause();
      if (!IS_EXPO_GO) {
        playlist?.clearLockScreenControls();
      }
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
      }
    }
  }, []);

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
      themeMode,
      contrastLevel,
      accentId,
      themeColors,
      setThemeId,
      setThemeMode,
      setContrastLevel,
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
      themeMode,
      contrastLevel,
      accentId,
      themeColors,
      setThemeId,
      setThemeMode,
      setContrastLevel,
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
