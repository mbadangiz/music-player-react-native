import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  FlatList,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { ArtworkTile } from '../components/ArtworkTile';
import { TrackRow } from '../components/TrackRow';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlaybackProgress, usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { formatDuration } from '../utils/formatters';

interface PlayerSliderSectionProps {
  trackDuration: number;
  primaryColor: string;
  primaryLightColor: string;
  borderColor: string;
  textSecondaryColor: string;
  onSeekTo: (seconds: number) => Promise<void>;
}

const PlayerSliderSection = memo(function PlayerSliderSection({
  trackDuration,
  primaryColor,
  primaryLightColor,
  borderColor,
  textSecondaryColor,
  onSeekTo,
}: PlayerSliderSectionProps) {
  const { currentTime, duration } = usePlaybackProgress();
  const [isSeeking, setIsSeeking] = useState(false);
  const [seekPreview, setSeekPreview] = useState(0);

  const sliderValue = isSeeking ? seekPreview : currentTime;
  const maxDuration = duration > 0 ? duration : Math.max(trackDuration, 1);

  return (
    <View style={styles.sliderSection}>
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={maxDuration}
        value={Math.min(sliderValue, maxDuration)}
        minimumTrackTintColor={primaryColor}
        maximumTrackTintColor={borderColor}
        thumbTintColor={primaryLightColor}
        onSlidingStart={() => {
          setIsSeeking(true);
        }}
        onValueChange={(val) => setSeekPreview(val)}
        onSlidingComplete={async (val) => {
          setIsSeeking(false);
          await onSeekTo(val);
        }}
      />
      <View style={styles.timeRow}>
        <Text style={[styles.timeText, { color: textSecondaryColor }]}>
          {formatDuration(sliderValue)}
        </Text>
        <Text style={[styles.timeText, { color: textSecondaryColor }]}>
          {formatDuration(maxDuration)}
        </Text>
      </View>
    </View>
  );
});

export default function PlayerScreen() {
  const {
    themeColors,
    queue,
    currentIndex,
    currentTrack,
    isPlaying,
    shuffle,
    repeatMode,
    getCurrentTime,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    toggleShuffle,
    cycleRepeatMode,
    playTrack,
    isFavorite,
    toggleFavorite,
    requestFindInList,
  } = usePlayer();

  const { width, height } = useWindowDimensions();
  const safeWidth = Math.max(width, 320);
  const safeHeight = Math.max(height, 640);
  const artworkSize = Math.min(safeWidth - 48, 340);

  const [showQueue, setShowQueue] = useState(false);
  const [modalTrack, setModalTrack] = useState<Track | null>(null);

  const [sheetY] = useState(() => new Animated.Value(safeHeight));
  const [swipeX] = useState(() => new Animated.Value(0));

  const isAnimatingSwipeRef = useRef(false);
  const queueListRef = useRef<FlatList<Track>>(null);

  // Smooth entry slide-up on mount
  useEffect(() => {
    sheetY.setValue(safeHeight);
    Animated.timing(sheetY, {
      toValue: 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [safeHeight, sheetY]);

  const closePlayer = useCallback(
    (afterClose?: () => void) => {
      sheetY.stopAnimation();
      Animated.timing(sheetY, {
        toValue: safeHeight,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        if (afterClose) {
          afterClose();
        } else {
          router.back();
        }
      });
    },
    [safeHeight, sheetY],
  );

  const hasMultiple = queue.length > 1;
  const prevTrack =
    hasMultiple && currentIndex >= 0
      ? queue[(currentIndex - 1 + queue.length) % queue.length]
      : null;
  const nextTrack =
    hasMultiple && currentIndex >= 0
      ? queue[(currentIndex + 1) % queue.length]
      : null;

  // Reset carousel offset on the exact frame currentTrack swaps
  useLayoutEffect(() => {
    swipeX.setValue(0);
    isAnimatingSwipeRef.current = false;
  }, [currentTrack?.id, swipeX]);

  const triggerSlideToTrack = useCallback(
    (direction: 'next' | 'prev') => {
      if (!hasMultiple) {
        if (direction === 'next') playNext();
        else playPrevious(true);
        return;
      }

      if (isAnimatingSwipeRef.current) {
        swipeX.stopAnimation();
        swipeX.setValue(0);
        isAnimatingSwipeRef.current = false;
        if (direction === 'next') playNext();
        else playPrevious(true);
        return;
      }

      isAnimatingSwipeRef.current = true;
      const targetX = direction === 'next' ? -safeWidth : safeWidth;
      Animated.timing(swipeX, {
        toValue: targetX,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          isAnimatingSwipeRef.current = false;
          return;
        }
        if (direction === 'next') {
          playNext();
        } else {
          playPrevious(true);
        }
      });
    },
    [hasMultiple, playNext, playPrevious, safeWidth, swipeX],
  );

  const handleNextPress = useCallback(() => {
    triggerSlideToTrack('next');
  }, [triggerSlideToTrack]);

  const handlePrevPress = useCallback(() => {
    if (getCurrentTime() > 3) {
      playPrevious(false);
      return;
    }
    triggerSlideToTrack('prev');
  }, [getCurrentTime, playPrevious, triggerSlideToTrack]);

  const handleFindInList = useCallback(() => {
    if (!currentTrack) return;
    requestFindInList(currentTrack.id);
    closePlayer(() => {
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.navigate('/');
    });
  }, [closePlayer, currentTrack, requestFindInList]);

  // Top bar vertical drag-down to dismiss
  const topBarPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          !showQueue && g.dy > 8 && g.dy > Math.abs(g.dx) * 1.2,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) {
            sheetY.setValue(g.dy);
          }
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 0.65) {
            closePlayer();
          } else {
            Animated.spring(sheetY, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 5,
              speed: 18,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(sheetY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [closePlayer, sheetY, showQueue],
  );

  // Artwork horizontal carousel pan responder
  const horizontalPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          !showQueue &&
          Math.abs(g.dx) > 10 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const resistance = hasMultiple ? 1 : 0.28;
          const clamped = Math.max(
            -safeWidth,
            Math.min(safeWidth, g.dx * resistance),
          );
          swipeX.setValue(clamped);
        },
        onPanResponderRelease: (_, g) => {
          if (!hasMultiple) {
            Animated.spring(swipeX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 7,
              speed: 18,
            }).start();
            return;
          }

          const isSwipeLeft = g.dx < -safeWidth * 0.2 || g.vx < -0.4;
          const isSwipeRight = g.dx > safeWidth * 0.2 || g.vx > 0.4;

          if (isSwipeLeft || isSwipeRight) {
            const targetX = isSwipeLeft ? -safeWidth : safeWidth;
            Animated.timing(swipeX, {
              toValue: targetX,
              duration: 185,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (!finished) {
                return;
              }
              if (isSwipeLeft) {
                playNext();
              } else {
                playPrevious(true);
              }
            });
          } else {
            Animated.spring(swipeX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 6,
              speed: 20,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [hasMultiple, playNext, playPrevious, safeWidth, showQueue, swipeX],
  );

  // Scroll Up Next queue near currentIndex when toggled open
  useEffect(() => {
    if (!showQueue || currentIndex < 0 || currentIndex >= queue.length) return;
    const timer = setTimeout(() => {
      try {
        queueListRef.current?.scrollToIndex({
          index: currentIndex,
          animated: false,
          viewPosition: 0.35,
        });
      } catch {
        // Fallback handled by onScrollToIndexFailed
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [showQueue, currentIndex, queue.length]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (modalTrack) {
          setModalTrack(null);
          return true;
        }
        if (showQueue) {
          setShowQueue(false);
          return true;
        }
        closePlayer();
        return true;
      });
      return () => sub.remove();
    }, [closePlayer, modalTrack, showQueue]),
  );

  // Interpolations for smooth sheet & carousel motion
  const backdropOpacity = useMemo(
    () =>
      sheetY.interpolate({
        inputRange: [0, safeHeight],
        outputRange: [0.7, 0],
        extrapolate: 'clamp',
      }),
    [safeHeight, sheetY],
  );

  const sheetScale = useMemo(
    () =>
      sheetY.interpolate({
        inputRange: [0, safeHeight],
        outputRange: [1, 0.94],
        extrapolate: 'clamp',
      }),
    [safeHeight, sheetY],
  );

  const centerScale = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-safeWidth, 0, safeWidth],
        outputRange: [0.86, 1, 0.86],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const centerOpacity = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-safeWidth, 0, safeWidth],
        outputRange: [0.35, 1, 0.35],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const nextTranslateX = useMemo(
    () => Animated.add(swipeX, safeWidth),
    [safeWidth, swipeX],
  );

  const nextScale = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-safeWidth, 0],
        outputRange: [1, 0.86],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const nextOpacity = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-safeWidth, -safeWidth * 0.15, 0],
        outputRange: [1, 0.72, 0.35],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const prevTranslateX = useMemo(
    () => Animated.add(swipeX, -safeWidth),
    [safeWidth, swipeX],
  );

  const prevScale = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [0, safeWidth],
        outputRange: [0.86, 1],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const prevOpacity = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [0, safeWidth * 0.15, safeWidth],
        outputRange: [0.35, 0.72, 1],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  const metaTranslateX = useMemo(
    () => Animated.multiply(swipeX, 0.14),
    [swipeX],
  );

  const metaOpacity = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-safeWidth * 0.7, 0, safeWidth * 0.7],
        outputRange: [0.2, 1, 0.2],
        extrapolate: 'clamp',
      }),
    [safeWidth, swipeX],
  );

  if (!currentTrack) {
    return (
      <View style={styles.modalRoot}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: themeColors.background,
              transform: [{ translateY: sheetY }, { scale: sheetScale }],
            },
          ]}
        >
          <SafeAreaView style={styles.screen}>
            <View style={styles.topBar}>
              <Pressable onPress={() => closePlayer()} hitSlop={10}>
                <Ionicons name="chevron-down" size={26} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.topLabel}>Now Playing</Text>
              <View style={{ width: 26 }} />
            </View>
            <View style={styles.emptyWrap}>
              <Ionicons name="musical-notes-outline" size={48} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>No track selected</Text>
            </View>
          </SafeAreaView>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.modalRoot}>
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
      <Animated.View
        style={[
          styles.sheetContainer,
          {
            backgroundColor: themeColors.background,
            transform: [{ translateY: sheetY }, { scale: sheetScale }],
          },
        ]}
      >
        <SafeAreaView
          style={[styles.screen, { backgroundColor: themeColors.background }]}
          edges={['top', 'bottom']}
        >
          <View style={styles.topBar} {...topBarPanResponder.panHandlers}>
            <Pressable onPress={() => closePlayer()} hitSlop={12} style={styles.topBtn}>
              <Ionicons name="chevron-down" size={26} color={themeColors.textPrimary} />
            </Pressable>

            <View style={styles.topCenter}>
              <View style={[styles.dragPill, { backgroundColor: themeColors.border }]} />
              <Text style={[styles.topLabel, { color: themeColors.textMuted }]}>
                NOW PLAYING
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.topSub, { color: themeColors.textPrimary }]}
              >
                {currentTrack.album}
              </Text>
            </View>

            <Pressable
              onPress={() => setShowQueue((prev) => !prev)}
              hitSlop={12}
              style={[
                styles.topBtn,
                showQueue && { backgroundColor: themeColors.primaryMuted },
              ]}
            >
              <Ionicons
                name="list"
                size={22}
                color={showQueue ? themeColors.primaryLight : themeColors.textPrimary}
              />
            </Pressable>
          </View>

          {showQueue ? (
            <View style={styles.queueContainer}>
              <View style={styles.queueHeaderRow}>
                <Text style={[styles.queueHeading, { color: themeColors.textPrimary }]}>
                  Up Next ({queue.length} {queue.length === 1 ? 'track' : 'tracks'})
                </Text>
                {currentIndex >= 0 ? (
                  <Pressable
                    onPress={() => {
                      queueListRef.current?.scrollToIndex({
                        index: currentIndex,
                        animated: true,
                        viewPosition: 0.35,
                      });
                    }}
                    style={[
                      styles.queueLocateBtn,
                      { backgroundColor: themeColors.primaryMuted },
                    ]}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="locate-outline"
                      size={14}
                      color={themeColors.primaryLight}
                    />
                    <Text
                      style={[
                        styles.queueLocateText,
                        { color: themeColors.primaryLight },
                      ]}
                    >
                      Current
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <FlatList
                ref={queueListRef}
                data={queue}
                keyExtractor={(item, index) => `${item.id}_${index}`}
                onScrollToIndexFailed={(info) => {
                  queueListRef.current?.scrollToOffset({
                    offset: info.averageItemLength * info.index,
                    animated: false,
                  });
                }}
                renderItem={({ item }) => (
                  <TrackRow
                    track={item}
                    isActive={item.id === currentTrack.id}
                    isPlaying={isPlaying}
                    isFavorite={isFavorite(item.id)}
                    onPress={() => playTrack(item, queue)}
                    onToggleFavorite={() => toggleFavorite(item.id)}
                    onMorePress={() => setModalTrack(item)}
                  />
                )}
              />
            </View>
          ) : (
            <View style={styles.playerBody}>
              <View
                style={styles.carouselDismissWrap}
                {...topBarPanResponder.panHandlers}
              >
                <View
                  style={styles.carouselViewport}
                  {...horizontalPanResponder.panHandlers}
                >
                {prevTrack ? (
                  <Animated.View
                    key={`prev-${prevTrack.id}`}
                    pointerEvents="none"
                    style={[
                      styles.carouselSlide,
                      {
                        width: safeWidth,
                        opacity: prevOpacity,
                        transform: [
                          { translateX: prevTranslateX },
                          { scale: prevScale },
                        ],
                      },
                    ]}
                  >
                    <View style={styles.artworkShadow}>
                      <ArtworkTile
                        seed={`${prevTrack.album}-${prevTrack.artist}`}
                        trackId={prevTrack.id}
                        trackUri={prevTrack.uri}
                        size={artworkSize}
                        borderRadius={RADIUS.lg}
                        isActive
                      />
                    </View>
                  </Animated.View>
                ) : null}

                <Animated.View
                  key={`curr-${currentTrack.id}`}
                  style={[
                    styles.carouselSlide,
                    {
                      width: safeWidth,
                      opacity: centerOpacity,
                      transform: [{ translateX: swipeX }, { scale: centerScale }],
                    },
                  ]}
                >
                  <View style={styles.artworkShadow}>
                    <ArtworkTile
                      seed={`${currentTrack.album}-${currentTrack.artist}`}
                      trackId={currentTrack.id}
                      trackUri={currentTrack.uri}
                      size={artworkSize}
                      borderRadius={RADIUS.lg}
                      isActive
                    />
                  </View>
                </Animated.View>

                {nextTrack ? (
                  <Animated.View
                    key={`next-${nextTrack.id}`}
                    pointerEvents="none"
                    style={[
                      styles.carouselSlide,
                      {
                        width: safeWidth,
                        opacity: nextOpacity,
                        transform: [
                          { translateX: nextTranslateX },
                          { scale: nextScale },
                        ],
                      },
                    ]}
                  >
                    <View style={styles.artworkShadow}>
                      <ArtworkTile
                        seed={`${nextTrack.album}-${nextTrack.artist}`}
                        trackId={nextTrack.id}
                        trackUri={nextTrack.uri}
                        size={artworkSize}
                        borderRadius={RADIUS.lg}
                        isActive
                      />
                    </View>
                  </Animated.View>
                ) : null}
                </View>
              </View>

              <View style={styles.lowerSection}>
                <View style={styles.trackMetaRow}>
                  <Animated.View
                    style={[
                      styles.trackMetaText,
                      {
                        opacity: metaOpacity,
                        transform: [{ translateX: metaTranslateX }],
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[styles.title, { color: themeColors.textPrimary }]}
                    >
                      {currentTrack.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.artist, { color: themeColors.textSecondary }]}
                    >
                      {currentTrack.artist} · {currentTrack.extension}
                    </Text>
                  </Animated.View>

                  <Pressable
                    onPress={() => toggleFavorite(currentTrack.id)}
                    hitSlop={10}
                    style={styles.metaIconBtn}
                    accessibilityLabel="Toggle favorite"
                  >
                    <Ionicons
                      name={isFavorite(currentTrack.id) ? 'heart' : 'heart-outline'}
                      size={23}
                      color={
                        isFavorite(currentTrack.id)
                          ? themeColors.primaryLight
                          : themeColors.textSecondary
                      }
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => router.push('/equalizer')}
                    hitSlop={10}
                    style={styles.metaIconBtn}
                    accessibilityLabel="Open equalizer"
                  >
                    <Ionicons
                      name="options-outline"
                      size={22}
                      color={themeColors.textSecondary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => setModalTrack(currentTrack)}
                    hitSlop={10}
                    style={styles.metaIconBtn}
                    accessibilityLabel="Add to playlist"
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={23}
                      color={themeColors.textSecondary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={handleFindInList}
                    hitSlop={10}
                    style={styles.metaIconBtn}
                    accessibilityLabel="Find in list"
                  >
                    <Ionicons
                      name="locate-outline"
                      size={22}
                      color={themeColors.textSecondary}
                    />
                  </Pressable>
                </View>

                <PlayerSliderSection
                  trackDuration={currentTrack.duration}
                  primaryColor={themeColors.primary}
                  primaryLightColor={themeColors.primaryLight}
                  borderColor={themeColors.border}
                  textSecondaryColor={themeColors.textSecondary}
                  onSeekTo={seekTo}
                />

                <View style={styles.controlsRow}>
                  <Pressable
                    onPress={toggleShuffle}
                    hitSlop={14}
                    style={({ pressed }) => [
                      styles.secondaryControl,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityLabel="Toggle shuffle"
                  >
                    <Ionicons
                      name="shuffle"
                      size={22}
                      color={shuffle ? themeColors.primaryLight : themeColors.textMuted}
                    />
                  </Pressable>

                  <Pressable
                    onPress={handlePrevPress}
                    hitSlop={12}
                    style={({ pressed }) => [
                      styles.skipControl,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityLabel="Previous track"
                  >
                    <Ionicons name="play-skip-back" size={30} color={themeColors.textPrimary} />
                  </Pressable>

                  <Pressable
                    onPress={togglePlayPause}
                    style={({ pressed }) => [
                      styles.playButton,
                      {
                        backgroundColor: themeColors.primary,
                        shadowColor: themeColors.primary,
                      },
                      pressed && { transform: [{ scale: 0.95 }] },
                    ]}
                    accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                  >
                    <Ionicons
                      name={isPlaying ? 'pause' : 'play'}
                      size={34}
                      color={COLORS.white}
                      style={!isPlaying ? { marginLeft: 3 } : undefined}
                    />
                  </Pressable>

                  <Pressable
                    onPress={handleNextPress}
                    hitSlop={12}
                    style={({ pressed }) => [
                      styles.skipControl,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityLabel="Next track"
                  >
                    <Ionicons
                      name="play-skip-forward"
                      size={30}
                      color={themeColors.textPrimary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={cycleRepeatMode}
                    hitSlop={14}
                    style={({ pressed }) => [
                      styles.secondaryControl,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityLabel="Cycle repeat mode"
                  >
                    <View>
                      <Ionicons
                        name="repeat"
                        size={22}
                        color={
                          repeatMode !== 'off'
                            ? themeColors.primaryLight
                            : themeColors.textMuted
                        }
                      />
                      {repeatMode === 'one' ? (
                        <View
                          style={[
                            styles.repeatOneBadge,
                            { backgroundColor: themeColors.primary },
                          ]}
                        >
                          <Text style={styles.repeatOneText}>1</Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          <AddToPlaylistModal
            track={modalTrack}
            onClose={() => setModalTrack(null)}
          />
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
  },
  sheetContainer: {
    flex: 1,
    overflow: 'hidden',
  },
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  topBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBtnActive: {
    backgroundColor: COLORS.primaryMuted,
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
  },
  dragPill: {
    width: 34,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: 6,
  },
  topLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  topSub: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 15,
  },
  queueContainer: {
    flex: 1,
  },
  queueHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  queueHeading: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  queueLocateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  queueLocateText: {
    fontSize: 11,
    fontWeight: '700',
  },
  playerBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: SPACING.xxl,
  },
  carouselDismissWrap: {
    flex: 1,
  },
  carouselViewport: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  carouselSlide: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artworkShadow: {
    borderRadius: RADIUS.lg,
    elevation: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
  },
  lowerSection: {
    paddingHorizontal: SPACING.xl,
  },
  trackMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginBottom: SPACING.md,
  },
  trackMetaText: {
    flex: 1,
    gap: 4,
    marginRight: SPACING.xs,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  artist: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  metaIconBtn: {
    padding: 6,
  },
  sliderSection: {
    marginBottom: SPACING.lg,
  },
  slider: {
    width: '100%',
    height: 36,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -4,
  },
  timeText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
  },
  secondaryControl: {
    padding: 10,
  },
  skipControl: {
    padding: 10,
  },
  playButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    width: 13,
    height: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: {
    color: COLORS.white,
    fontSize: 8,
    fontWeight: '800',
  },
});
