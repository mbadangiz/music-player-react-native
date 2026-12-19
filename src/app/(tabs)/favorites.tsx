import React, { useCallback, useState } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AddToPlaylistModal } from '../../components/AddToPlaylistModal';
import { TrackRow } from '../../components/TrackRow';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { usePlayer } from '../../context/PlayerContext';
import type { Track } from '../../types/music';

export default function FavoritesScreen() {
  const {
    themeColors,
    favoriteTracks,
    currentTrack,
    isPlaying,
    playTrack,
    playShuffled,
    isFavorite,
    toggleFavorite,
  } = usePlayer();

  const [modalTrack, setModalTrack] = useState<Track | null>(null);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (modalTrack) {
          setModalTrack(null);
          return true;
        }
        router.navigate('/');
        return true;
      });
      return () => sub.remove();
    }, [modalTrack]),
  );

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
          Favorites
        </Text>
        <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
          {favoriteTracks.length}{' '}
          {favoriteTracks.length === 1 ? 'liked song' : 'liked songs'}
        </Text>
      </View>

      {favoriteTracks.length > 0 ? (
        <View style={styles.actionRow}>
          <Pressable
            onPress={() => {
              playTrack(favoriteTracks[0], favoriteTracks);
              router.push('/player');
            }}
            style={[styles.playAllBtn, { backgroundColor: themeColors.primary }]}
          >
            <Ionicons name="play" size={18} color={COLORS.white} />
            <Text style={styles.playAllText}>Play All</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              playShuffled(favoriteTracks);
              router.push('/player');
            }}
            style={[
              styles.shuffleBtn,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Ionicons name="shuffle" size={18} color={themeColors.primaryLight} />
            <Text style={[styles.shuffleText, { color: themeColors.primaryLight }]}>
              Shuffle
            </Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={favoriteTracks}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="heart-outline" size={40} color={themeColors.textMuted} />
            <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
              Tap the heart icon on any song to save it to your Favorites.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TrackRow
            track={item}
            isActive={currentTrack?.id === item.id}
            isPlaying={isPlaying}
            isFavorite={isFavorite(item.id)}
            onPress={() => {
              playTrack(item, favoriteTracks);
              router.push('/player');
            }}
            onToggleFavorite={() => toggleFavorite(item.id)}
            onMorePress={() => setModalTrack(item)}
          />
        )}
        contentContainerStyle={styles.listContent}
      />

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
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: 2,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  actionRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md - 2,
    borderRadius: RADIUS.md,
  },
  playAllText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceElevated,
    paddingVertical: SPACING.md - 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  shuffleText: {
    color: COLORS.primaryLight,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl * 2,
    gap: SPACING.md,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  listContent: {
    paddingBottom: SPACING.xl,
  },
});
