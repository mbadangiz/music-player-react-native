import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ArtworkTile } from '../../components/ArtworkTile';
import { TrackRow } from '../../components/TrackRow';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { usePlayer } from '../../context/PlayerContext';
import type { Playlist, Track } from '../../types/music';

export default function PlaylistsScreen() {
  const {
    themeColors,
    tracks,
    playlists,
    deletePlaylist,
    removeTrackFromPlaylist,
    currentTrack,
    isPlaying,
    playTrack,
    playShuffled,
    isFavorite,
    toggleFavorite,
  } = usePlayer();

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (selectedPlaylistId) {
          setSelectedPlaylistId(null);
          return true;
        }
        router.navigate('/');
        return true;
      });
      return () => sub.remove();
    }, [selectedPlaylistId]),
  );

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const selectedPlaylist: Playlist | undefined = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId),
    [playlists, selectedPlaylistId],
  );

  const selectedTracks = useMemo(() => {
    if (!selectedPlaylist) return [];
    return selectedPlaylist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [selectedPlaylist, trackMap]);

  const confirmDelete = (playlist: Playlist) => {
    Alert.alert(
      'Delete Playlist',
      `Are you sure you want to delete "${playlist.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            if (selectedPlaylistId === playlist.id) {
              setSelectedPlaylistId(null);
            }
            deletePlaylist(playlist.id);
          },
        },
      ],
    );
  };

  if (selectedPlaylist) {
    return (
      <SafeAreaView
        style={[styles.screen, { backgroundColor: themeColors.background }]}
        edges={['top']}
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => setSelectedPlaylistId(null)}
            style={styles.backBtn}
            hitSlop={10}
          >
            <Ionicons name="arrow-back" size={22} color={themeColors.textPrimary} />
            <View style={styles.headerTextWrap}>
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, { color: themeColors.textPrimary }]}
              >
                {selectedPlaylist.name}
              </Text>
              <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
                {selectedTracks.length}{' '}
                {selectedTracks.length === 1 ? 'song' : 'songs'}
              </Text>
            </View>
          </Pressable>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/create-playlist',
                  params: { playlistId: selectedPlaylist.id },
                })
              }
              hitSlop={10}
              style={[
                styles.iconPill,
                { backgroundColor: themeColors.primaryMuted },
              ]}
            >
              <Ionicons name="add" size={20} color={themeColors.primaryLight} />
            </Pressable>

            <Pressable
              onPress={() => confirmDelete(selectedPlaylist)}
              hitSlop={10}
              style={[styles.iconPill, { backgroundColor: COLORS.dangerMuted }]}
            >
              <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
            </Pressable>
          </View>
        </View>

        {selectedTracks.length > 0 ? (
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                playTrack(selectedTracks[0], selectedTracks);
                router.push('/player');
              }}
              style={[styles.playAllBtn, { backgroundColor: themeColors.primary }]}
            >
              <Ionicons name="play" size={18} color={COLORS.white} />
              <Text style={styles.playAllText}>Play All</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                playShuffled(selectedTracks);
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
          data={selectedTracks}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="musical-note-outline"
                size={40}
                color={themeColors.textMuted}
              />
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
                This playlist is empty. Add songs from your offline library.
              </Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/create-playlist',
                    params: { playlistId: selectedPlaylist.id },
                  })
                }
                style={[styles.emptyCtaBtn, { backgroundColor: themeColors.primary }]}
              >
                <Ionicons name="add" size={18} color={COLORS.white} />
                <Text style={styles.emptyCtaText}>Add Songs</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              isPlaying={isPlaying}
              isFavorite={isFavorite(item.id)}
              onPress={() => {
                playTrack(item, selectedTracks);
                router.push('/player');
              }}
              onToggleFavorite={() => toggleFavorite(item.id)}
              onMorePress={() =>
                Alert.alert(
                  'Remove Song',
                  `Remove "${item.title}" from ${selectedPlaylist.name}?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Remove',
                      style: 'destructive',
                      onPress: () =>
                        removeTrackFromPlaylist(selectedPlaylist.id, item.id),
                    },
                  ],
                )
              }
            />
          )}
          contentContainerStyle={styles.listContent}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
          <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
            Playlists
          </Text>
          <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
            {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'}
          </Text>
        </View>

        <Pressable
          onPress={() => router.push('/create-playlist')}
          style={[styles.newPlaylistBtn, { backgroundColor: themeColors.primary }]}
        >
          <Ionicons name="add" size={18} color={COLORS.white} />
          <Text style={styles.newPlaylistText}>New Playlist</Text>
        </Pressable>
      </View>

      <FlatList
        data={playlists}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="list-outline" size={42} color={themeColors.textMuted} />
            <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
              No playlists yet. Create a playlist and pick your favorite tracks.
            </Text>
            <Pressable
              onPress={() => router.push('/create-playlist')}
              style={[styles.emptyCtaBtn, { backgroundColor: themeColors.primary }]}
            >
              <Ionicons name="add" size={18} color={COLORS.white} />
              <Text style={styles.emptyCtaText}>Create Playlist</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setSelectedPlaylistId(item.id)}
            style={({ pressed }) => [styles.playlistRow, pressed && { opacity: 0.75 }]}
          >
            <ArtworkTile
              seed={item.name}
              size={52}
              borderRadius={RADIUS.md}
              iconName="list"
            />
            <View style={styles.playlistInfo}>
              <Text
                numberOfLines={1}
                style={[styles.playlistName, { color: themeColors.textPrimary }]}
              >
                {item.name}
              </Text>
              <Text style={[styles.playlistMeta, { color: themeColors.textSecondary }]}>
                {item.trackIds.length} {item.trackIds.length === 1 ? 'song' : 'songs'}
              </Text>
            </View>
            <Pressable
              onPress={() => confirmDelete(item)}
              hitSlop={10}
              style={styles.deleteIconBtn}
            >
              <Ionicons name="trash-outline" size={18} color={themeColors.textMuted} />
            </Pressable>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>
        )}
        contentContainerStyle={styles.listContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  backBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  headerTextWrap: {
    flex: 1,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.full,
  },
  newPlaylistText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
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
    paddingVertical: SPACING.md - 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  shuffleText: {
    fontSize: 14,
    fontWeight: '700',
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.md,
  },
  playlistInfo: {
    flex: 1,
    gap: 3,
  },
  playlistName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  playlistMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  deleteIconBtn: {
    padding: 6,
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
  emptyCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.full,
    marginTop: SPACING.xs,
  },
  emptyCtaText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: SPACING.xl,
  },
});
