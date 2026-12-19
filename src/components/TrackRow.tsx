import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { formatDuration } from '../utils/formatters';
import { ArtworkTile } from './ArtworkTile';

interface TrackRowProps {
  track: Track;
  isActive: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  isHighlighted?: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
  onMorePress?: () => void;
}

export const TrackRow = memo(function TrackRow({
  track,
  isActive,
  isPlaying,
  isFavorite,
  isHighlighted = false,
  onPress,
  onToggleFavorite,
  onMorePress,
}: TrackRowProps) {
  const { themeColors } = usePlayer();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        isActive && { backgroundColor: themeColors.primaryMuted },
        isHighlighted && {
          backgroundColor: themeColors.primaryMuted,
          borderLeftWidth: 3,
          borderLeftColor: themeColors.primaryLight,
        },
        pressed && styles.rowPressed,
      ]}
    >
      <ArtworkTile
        seed={`${track.album}-${track.artist}`}
        trackId={track.id}
        trackUri={track.uri}
        size={48}
        borderRadius={RADIUS.sm}
        isActive={isActive}
      />

      <View style={styles.info}>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            { color: isActive ? themeColors.primaryLight : themeColors.textPrimary },
          ]}
        >
          {track.title}
        </Text>
        <View style={styles.metaRow}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: themeColors.card,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Text style={[styles.badgeText, { color: themeColors.textSecondary }]}>
              {track.extension}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={[styles.subtitle, { color: themeColors.textSecondary }]}
          >
            {track.artist} · {formatDuration(track.duration)}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onToggleFavorite}
        hitSlop={10}
        style={styles.iconButton}
      >
        <Ionicons
          name={isFavorite ? 'heart' : 'heart-outline'}
          size={20}
          color={isFavorite ? themeColors.primaryLight : themeColors.textMuted}
        />
      </Pressable>

      {onMorePress ? (
        <Pressable onPress={onMorePress} hitSlop={10} style={styles.iconButton}>
          <Ionicons name="ellipsis-vertical" size={18} color={themeColors.textSecondary} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  rowActive: {
    backgroundColor: COLORS.primaryMuted,
  },
  rowHighlighted: {
    backgroundColor: 'rgba(59, 130, 246, 0.28)',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primaryLight,
  },
  rowPressed: {
    opacity: 0.75,
  },
  info: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  titleActive: {
    color: COLORS.primaryLight,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badge: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeText: {
    color: COLORS.textSecondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  subtitle: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  iconButton: {
    padding: 6,
  },
});
