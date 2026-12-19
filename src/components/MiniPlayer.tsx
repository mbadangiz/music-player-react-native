import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlaybackProgress, usePlayer } from '../context/PlayerContext';
import { ArtworkTile } from './ArtworkTile';

function MiniPlayerProgress({
  borderColor,
  fillColor,
}: {
  borderColor: string;
  fillColor: string;
}) {
  const { currentTime, duration } = usePlaybackProgress();
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  return (
    <View style={[styles.progressTrack, { backgroundColor: borderColor }]}>
      <View
        style={[
          styles.progressFill,
          { width: `${progress * 100}%`, backgroundColor: fillColor },
        ]}
      />
    </View>
  );
}

export function MiniPlayer() {
  const {
    themeColors,
    currentTrack,
    isPlaying,
    togglePlayPause,
    playNext,
    dismissPlayer,
  } = usePlayer();

  const [translateX] = useState(() => new Animated.Value(0));

  useEffect(() => {
    translateX.setValue(0);
  }, [currentTrack?.id, translateX]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          !isPlaying && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderMove: (_, g) => {
          if (!isPlaying) {
            translateX.setValue(g.dx);
          }
        },
        onPanResponderRelease: (_, g) => {
          if (!isPlaying && (Math.abs(g.dx) > 95 || Math.abs(g.vx) > 0.6)) {
            const target = g.dx >= 0 ? 420 : -420;
            Animated.timing(translateX, {
              toValue: target,
              duration: 180,
              useNativeDriver: true,
            }).start(() => {
              dismissPlayer();
            });
          } else {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [dismissPlayer, isPlaying, translateX],
  );

  if (!currentTrack) {
    return null;
  }

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.container,
        {
          backgroundColor: themeColors.surfaceElevated,
          borderColor: themeColors.border,
          transform: [{ translateX }],
        },
      ]}
    >
      <Pressable
        onPress={() => router.push('/player')}
        style={({ pressed }) => [pressed && { opacity: 0.92 }]}
      >
        <MiniPlayerProgress
          borderColor={themeColors.border}
          fillColor={themeColors.primary}
        />

        <View style={styles.content}>
          <ArtworkTile
            seed={`${currentTrack.album}-${currentTrack.artist}`}
            trackId={currentTrack.id}
            trackUri={currentTrack.uri}
            size={42}
            borderRadius={RADIUS.sm}
            isActive
          />

          <View style={styles.textBlock}>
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
              {currentTrack.artist}
            </Text>
          </View>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              togglePlayPause();
            }}
            hitSlop={10}
            style={styles.controlButton}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={22}
              color={themeColors.textPrimary}
            />
          </Pressable>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              playNext();
            }}
            hitSlop={10}
            style={styles.controlButton}
          >
            <Ionicons name="play-skip-forward" size={20} color={themeColors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              dismissPlayer();
            }}
            hitSlop={10}
            style={styles.controlButton}
          >
            <Ionicons name="close" size={20} color={themeColors.textMuted} />
          </Pressable>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    marginHorizontal: SPACING.sm,
    marginBottom: SPACING.xs,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  artist: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  controlButton: {
    padding: 6,
  },
});
