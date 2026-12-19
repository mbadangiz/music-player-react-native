import React, { useCallback, useMemo, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ArtworkTile } from '../components/ArtworkTile';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/formatters';

export default function CreatePlaylistScreen() {
  const { playlistId } = useLocalSearchParams<{ playlistId?: string }>();
  const {
    themeColors,
    tracks,
    playlists,
    createPlaylist,
    addTracksToPlaylist,
  } = usePlayer();

  const targetPlaylist = useMemo(
    () => (playlistId ? playlists.find((p) => p.id === playlistId) : undefined),
    [playlistId, playlists],
  );

  const isAddMode = Boolean(targetPlaylist);

  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.back();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const availableTracks = useMemo(() => {
    const base = targetPlaylist
      ? tracks.filter((t) => !targetPlaylist.trackIds.includes(t.id))
      : tracks;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q),
    );
  }, [query, targetPlaylist, tracks]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const canSubmit = isAddMode
    ? selectedIds.length > 0
    : name.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    if (isAddMode && targetPlaylist) {
      addTracksToPlaylist(targetPlaylist.id, selectedIds);
    } else {
      createPlaylist(name.trim(), selectedIds);
    }
    router.back();
  };

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      edges={['top', 'bottom']}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={themeColors.textPrimary} />
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text
            numberOfLines={1}
            style={[styles.headerTitle, { color: themeColors.textPrimary }]}
          >
            {isAddMode ? `Add to ${targetPlaylist?.name}` : 'New Playlist'}
          </Text>
          <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
            {selectedIds.length} {selectedIds.length === 1 ? 'song' : 'songs'} selected
          </Text>
        </View>
      </View>

      {!isAddMode ? (
        <View style={styles.nameSection}>
          <Text style={[styles.label, { color: themeColors.textSecondary }]}>
            Playlist Name
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Late Night Vibes..."
            placeholderTextColor={themeColors.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: themeColors.surfaceElevated,
                borderColor: themeColors.border,
                color: themeColors.textPrimary,
              },
            ]}
            autoFocus
          />
        </View>
      ) : null}

      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: themeColors.surfaceElevated,
            borderColor: themeColors.border,
          },
        ]}
      >
        <Ionicons name="search" size={17} color={themeColors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Filter songs..."
          placeholderTextColor={themeColors.textMuted}
          style={[styles.searchInput, { color: themeColors.textPrimary }]}
          autoCorrect={false}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={17} color={themeColors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={availableTracks}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons
              name="musical-notes-outline"
              size={36}
              color={themeColors.textMuted}
            />
            <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
              {isAddMode
                ? 'All songs from your library are already in this playlist.'
                : 'No songs found.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const checked = selectedIds.includes(item.id);
          return (
            <Pressable
              onPress={() => toggleSelect(item.id)}
              style={[
                styles.trackRow,
                checked && { backgroundColor: themeColors.primaryMuted },
              ]}
            >
              <ArtworkTile
                seed={`${item.album}-${item.artist}`}
                trackId={item.id}
                trackUri={item.uri}
                size={44}
                borderRadius={RADIUS.sm}
              />
              <View style={styles.trackInfo}>
                <Text
                  numberOfLines={1}
                  style={[styles.trackTitle, { color: themeColors.textPrimary }]}
                >
                  {item.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.trackMeta, { color: themeColors.textSecondary }]}
                >
                  {item.artist} · {formatDuration(item.duration)}
                </Text>
              </View>
              <Ionicons
                name={checked ? 'checkbox' : 'square-outline'}
                size={22}
                color={checked ? themeColors.primaryLight : themeColors.textMuted}
              />
            </Pressable>
          );
        }}
      />

      <View
        style={[
          styles.footer,
          {
            backgroundColor: themeColors.surface,
            borderTopColor: themeColors.border,
          },
        ]}
      >
        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={[
            styles.submitBtn,
            { backgroundColor: themeColors.primary },
            !canSubmit && styles.submitBtnDisabled,
          ]}
        >
          <Ionicons name="checkmark" size={20} color={COLORS.white} />
          <Text style={styles.submitText}>
            {isAddMode
              ? `Add ${selectedIds.length} ${selectedIds.length === 1 ? 'Song' : 'Songs'}`
              : `Create Playlist${selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}`}
          </Text>
        </Pressable>
      </View>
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
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  backBtn: {
    padding: 4,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  nameSection: {
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    gap: 6,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  input: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md - 2,
    color: COLORS.textPrimary,
    fontSize: 15,
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    paddingVertical: SPACING.sm + 2,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.md,
  },
  trackInfo: {
    flex: 1,
    gap: 2,
  },
  trackTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  trackMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl * 2,
    gap: SPACING.md,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
  },
  submitBtnDisabled: {
    opacity: 0.45,
  },
  submitText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
