import React, { useCallback, useMemo, useState } from 'react';
import {
  Animated,
  BackHandler,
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
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { formatDuration } from '../utils/formatters';

export default function PlayerScreen() {
  const {
    themeColors,
    queue,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffle,
    repeatMode,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    toggleShuffle,
    cycleRepeatMode,
    playTrack,
    isFavorite,
    toggleFavorite,
  } = usePlayer();

  const { width } = useWindowDimensions();
  const artworkSize = Math.min(width - 48, 340);

  const [showQueue, setShowQueue] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [isSliderTouched, setIsSliderTouched] = useState(false);
  const [seekPreview, setSeekPreview] = useState(0);
  const [modalTrack, setModalTrack] = useState<Track | null>(null);

  const [swipeX] = useState(() => new Animated.Value(0));

  const artworkOpacity = useMemo(
    () =>
      swipeX.interpolate({
        inputRange: [-140, 0, 140],
        outputRange: [0.45, 1, 0.45],
        extrapolate: 'clamp',
      }),
    [swipeX],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => {
          if (showQueue || isSliderTouched || isSeeking) {
            return false;
          }
          return Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const clamped = Math.max(-140, Math.min(140, g.dx * 0.65));
          swipeX.setValue(clamped);
        },
        onPanResponderRelease: (_, g) => {
          const isSwipeLeft = g.dx < -55 || g.vx < -0.45;
          const isSwipeRight = g.dx > 55 || g.vx > 0.45;

          if (isSwipeLeft || isSwipeRight) {
            const exitOffset = isSwipeLeft ? -140 : 140;
            const enterOffset = isSwipeLeft ? 72 : -72;
            Animated.timing(swipeX, {
              toValue: exitOffset,
              duration: 110,
              useNativeDriver: true,
            }).start(() => {
              if (isSwipeLeft) {
                playNext();
              } else {
                playPrevious();
              }
              swipeX.setValue(enterOffset);
              Animated.spring(swipeX, {
                toValue: 0,
                useNativeDriver: true,
                bounciness: 6,
                speed: 18,
              }).start();
            });
          } else {
            Animated.spring(swipeX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 8,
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
    [isSeeking, isSliderTouched, playNext, playPrevious, showQueue, swipeX],
  );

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
        router.back();
        return true;
      });
      return () => sub.remove();
    }, [modalTrack, showQueue]),
  );

  if (!currentTrack) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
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
    );
  }

  const sliderValue = isSeeking ? seekPreview : currentTime;
  const maxDuration = duration > 0 ? duration : Math.max(currentTrack.duration, 1);

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      edges={['top', 'bottom']}
    >
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.topBtn}>
          <Ionicons name="chevron-down" size={26} color={COLORS.textPrimary} />
        </Pressable>

        <View style={styles.topCenter}>
          <Text style={styles.topLabel}>NOW PLAYING</Text>
          <Text numberOfLines={1} style={styles.topSub}>
            {currentTrack.album}
          </Text>
        </View>

        <Pressable
          onPress={() => setShowQueue((prev) => !prev)}
          hitSlop={12}
          style={[styles.topBtn, showQueue && styles.topBtnActive]}
        >
          <Ionicons
            name="list"
            size={22}
            color={showQueue ? COLORS.primaryLight : COLORS.textPrimary}
          />
        </Pressable>
      </View>

      {showQueue ? (
        <View style={styles.queueContainer}>
          <Text style={styles.queueHeading}>
            Up Next ({queue.length} {queue.length === 1 ? 'track' : 'tracks'})
          </Text>
          <FlatList
            data={queue}
            keyExtractor={(item, index) => `${item.id}_${index}`}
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
        <View style={styles.playerBody} {...panResponder.panHandlers}>
          <Animated.View
            style={[
              styles.swipeableContent,
              {
                opacity: artworkOpacity,
                transform: [{ translateX: swipeX }],
              },
            ]}
          >
            <View style={styles.artworkWrap}>
              <ArtworkTile
                seed={`${currentTrack.album}-${currentTrack.artist}`}
                trackId={currentTrack.id}
                trackUri={currentTrack.uri}
                size={artworkSize}
                borderRadius={RADIUS.lg}
                isActive
              />
            </View>

            <View style={styles.trackMetaRow}>
              <View style={styles.trackMetaText}>
                <Text numberOfLines={1} style={styles.title}>
                  {currentTrack.title}
                </Text>
                <Text numberOfLines={1} style={styles.artist}>
                  {currentTrack.artist} · {currentTrack.extension}
                </Text>
              </View>

              <Pressable
                onPress={() => toggleFavorite(currentTrack.id)}
                hitSlop={10}
                style={styles.metaIconBtn}
              >
                <Ionicons
                  name={isFavorite(currentTrack.id) ? 'heart' : 'heart-outline'}
                  size={24}
                  color={
                    isFavorite(currentTrack.id)
                      ? COLORS.primaryLight
                      : COLORS.textSecondary
                  }
                />
              </Pressable>

              <Pressable
                onPress={() => router.push('/equalizer')}
                hitSlop={10}
                style={styles.metaIconBtn}
              >
                <Ionicons name="options-outline" size={22} color={COLORS.textSecondary} />
              </Pressable>

              <Pressable
                onPress={() => setModalTrack(currentTrack)}
                hitSlop={10}
                style={styles.metaIconBtn}
              >
                <Ionicons name="add-circle-outline" size={24} color={COLORS.textSecondary} />
              </Pressable>
            </View>
          </Animated.View>

          <View
            style={styles.sliderSection}
            onTouchStart={() => {
              setIsSliderTouched(true);
            }}
            onTouchEnd={() => {
              setIsSliderTouched(false);
            }}
            onTouchCancel={() => {
              setIsSliderTouched(false);
            }}
          >
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={maxDuration}
              value={Math.min(sliderValue, maxDuration)}
              minimumTrackTintColor={COLORS.primary}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.primaryLight}
              onSlidingStart={() => {
                setIsSeeking(true);
              }}
              onValueChange={(val) => setSeekPreview(val)}
              onSlidingComplete={async (val) => {
                setIsSeeking(false);
                setIsSliderTouched(false);
                await seekTo(val);
              }}
            />
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatDuration(sliderValue)}</Text>
              <Text style={styles.timeText}>{formatDuration(maxDuration)}</Text>
            </View>
          </View>

          <View style={styles.controlsRow}>
            <Pressable onPress={toggleShuffle} hitSlop={12} style={styles.secondaryControl}>
              <Ionicons
                name="shuffle"
                size={22}
                color={shuffle ? COLORS.primaryLight : COLORS.textMuted}
              />
            </Pressable>

            <Pressable onPress={playPrevious} hitSlop={12} style={styles.skipControl}>
              <Ionicons name="play-skip-back" size={30} color={COLORS.textPrimary} />
            </Pressable>

            <Pressable
              onPress={togglePlayPause}
              style={({ pressed }) => [
                styles.playButton,
                { backgroundColor: themeColors.primary, shadowColor: themeColors.primary },
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={34}
                color={COLORS.white}
                style={!isPlaying ? { marginLeft: 3 } : undefined}
              />
            </Pressable>

            <Pressable onPress={playNext} hitSlop={12} style={styles.skipControl}>
              <Ionicons name="play-skip-forward" size={30} color={COLORS.textPrimary} />
            </Pressable>

            <Pressable onPress={cycleRepeatMode} hitSlop={12} style={styles.secondaryControl}>
              <View>
                <Ionicons
                  name="repeat"
                  size={22}
                  color={repeatMode !== 'off' ? COLORS.primaryLight : COLORS.textMuted}
                />
                {repeatMode === 'one' ? (
                  <View style={styles.repeatOneBadge}>
                    <Text style={styles.repeatOneText}>1</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          </View>
        </View>
      )}

      <AddToPlaylistModal
        track={modalTrack}
        onClose={() => setModalTrack(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  queueHeading: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  playerBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  swipeableContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  artworkWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  trackMetaText: {
    flex: 1,
    gap: 4,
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
