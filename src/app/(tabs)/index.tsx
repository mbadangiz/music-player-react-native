import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AddToPlaylistModal } from '../../components/AddToPlaylistModal';
import { ArtworkTile } from '../../components/ArtworkTile';
import { PermissionGate } from '../../components/PermissionGate';
import { TrackRow } from '../../components/TrackRow';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { usePlayer } from '../../context/PlayerContext';
import { storage } from '../../services/storage';
import type { LibraryTab, SortOption, Track, TrackGroup } from '../../types/music';
import {
  groupByAlbums,
  groupByArtists,
  groupByFolders,
  sortTracks,
} from '../../utils/formatters';

const TABS: { key: LibraryTab; label: string }[] = [
  { key: 'songs', label: 'Songs' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artists' },
  { key: 'folders', label: 'Folders' },
];

const SORT_OPTIONS: { key: SortOption; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'title_asc', label: 'Name (A → Z)', icon: 'text-outline' },
  { key: 'title_desc', label: 'Name (Z → A)', icon: 'text-outline' },
  { key: 'date_desc', label: 'Date Added (Newest)', icon: 'calendar-outline' },
  { key: 'date_asc', label: 'Date Added (Oldest)', icon: 'calendar-outline' },
  { key: 'duration_desc', label: 'Duration (Longest)', icon: 'time-outline' },
  { key: 'duration_asc', label: 'Duration (Shortest)', icon: 'time-outline' },
  { key: 'artist_asc', label: 'Artist (A → Z)', icon: 'person-outline' },
];

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    tracks,
    isScanning,
    permissionStatus,
    scanError,
    requestAndScan,
    rescanLibrary,
    currentTrack,
    isPlaying,
    playTrack,
    playShuffled,
    isFavorite,
    toggleFavorite,
    findInListTarget,
    clearFindInList,
  } = usePlayer();

  const [activeTab, setActiveTab] = useState<LibraryTab>('songs');
  const [selectedGroup, setSelectedGroup] = useState<TrackGroup | null>(null);
  const [modalTrack, setModalTrack] = useState<Track | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('title_asc');
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedTrackId, setHighlightedTrackId] = useState<string | null>(null);

  const songsListRef = useRef<FlatList<Track>>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [sortTranslateY] = useState(() => new Animated.Value(480));

  useEffect(() => {
    storage.loadSort().then(setSortBy);
  }, []);

  useEffect(() => {
    if (sortModalVisible) {
      sortTranslateY.setValue(480);
      Animated.spring(sortTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }).start();
    }
  }, [sortModalVisible, sortTranslateY]);

  const closeSortModal = useCallback(() => {
    Animated.timing(sortTranslateY, {
      toValue: 540,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setSortModalVisible(false));
  }, [sortTranslateY]);

  const sortPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) sortTranslateY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 80 || g.vy > 0.6) {
            closeSortModal();
          } else {
            Animated.spring(sortTranslateY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [closeSortModal, sortTranslateY],
  );

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sortModalVisible) {
          closeSortModal();
          return true;
        }
        if (modalTrack) {
          setModalTrack(null);
          return true;
        }
        if (selectedGroup) {
          setSelectedGroup(null);
          return true;
        }
        if (searchQuery.trim().length > 0) {
          setSearchQuery('');
          return true;
        }
        BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, [closeSortModal, modalTrack, searchQuery, selectedGroup, sortModalVisible]),
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredTracks = useMemo(() => {
    if (!trimmedQuery) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(trimmedQuery) ||
        t.artist.toLowerCase().includes(trimmedQuery) ||
        t.album.toLowerCase().includes(trimmedQuery) ||
        t.folderName.toLowerCase().includes(trimmedQuery),
    );
  }, [tracks, trimmedQuery]);

  const sortedTracks = useMemo(
    () => sortTracks(filteredTracks, sortBy),
    [filteredTracks, sortBy],
  );
  const albums = useMemo(() => groupByAlbums(sortedTracks), [sortedTracks]);
  const artists = useMemo(() => groupByArtists(sortedTracks), [sortedTracks]);
  const folders = useMemo(() => groupByFolders(sortedTracks), [sortedTracks]);

  const activeGroups =
    activeTab === 'albums'
      ? albums
      : activeTab === 'artists'
        ? artists
        : folders;

  const displayedTracks = useMemo(
    () => (selectedGroup ? sortTracks(selectedGroup.tracks, sortBy) : sortedTracks),
    [selectedGroup, sortBy, sortedTracks],
  );

  // Handle "Find in list" requests from PlayerScreen
  useEffect(() => {
    if (!findInListTarget) return;

    const timer = setTimeout(() => {
      if (activeTab !== 'songs') {
        setActiveTab('songs');
        return;
      }
      if (selectedGroup) {
        setSelectedGroup(null);
        return;
      }
      if (searchQuery.length > 0) {
        setSearchQuery('');
        return;
      }

      const targetIdx = displayedTracks.findIndex(
        (t) => t.id === findInListTarget.trackId,
      );
      if (targetIdx === -1) {
        clearFindInList();
        return;
      }

      try {
        songsListRef.current?.scrollToIndex({
          index: targetIdx,
          animated: true,
          viewPosition: 0.45,
        });
      } catch {
        // Fallback handled by onScrollToIndexFailed
      }
      setHighlightedTrackId(findInListTarget.trackId);
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedTrackId(null);
      }, 2200);
      clearFindInList();
    }, 50);

    return () => clearTimeout(timer);
  }, [
    activeTab,
    clearFindInList,
    displayedTracks,
    findInListTarget,
    searchQuery,
    selectedGroup,
  ]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const currentSortLabel =
    SORT_OPTIONS.find((opt) => opt.key === sortBy)?.label ?? 'Name (A → Z)';

  const handleSelectSort = (option: SortOption) => {
    setSortBy(option);
    storage.saveSort(option);
    closeSortModal();
  };

  const handleTabPress = (tab: LibraryTab) => {
    setActiveTab(tab);
    setSelectedGroup(null);
  };

  if (tracks.length === 0) {
    return (
      <SafeAreaView
        style={[styles.screen, { backgroundColor: themeColors.background }]}
        edges={['top']}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>MUSICA</Text>
        </View>
        <PermissionGate
          permissionStatus={permissionStatus}
          isScanning={isScanning}
          scanError={scanError}
          onRequestPermission={requestAndScan}
          onRescan={rescanLibrary}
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
        {selectedGroup ? (
          <Pressable
            onPress={() => setSelectedGroup(null)}
            style={styles.backBtn}
            hitSlop={10}
          >
            <Ionicons name="arrow-back" size={22} color={themeColors.textPrimary} />
            <View style={styles.headerTextWrap}>
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, { color: themeColors.textPrimary }]}
              >
                {selectedGroup.name}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}
              >
                {selectedGroup.subtitle}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.headerTextWrap}>
            <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
              MUSICA
            </Text>
            <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
              {tracks.length} offline {tracks.length === 1 ? 'track' : 'tracks'}
            </Text>
          </View>
        )}

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setSortModalVisible(true)}
            hitSlop={10}
            style={[
              styles.refreshBtn,
              { backgroundColor: themeColors.surface, borderColor: themeColors.border },
            ]}
          >
            <Ionicons name="swap-vertical" size={18} color={themeColors.primaryLight} />
          </Pressable>

          <Pressable
            onPress={rescanLibrary}
            hitSlop={10}
            style={[
              styles.refreshBtn,
              { backgroundColor: themeColors.surface, borderColor: themeColors.border },
            ]}
          >
            <Ionicons
              name="refresh"
              size={19}
              color={isScanning ? themeColors.primaryLight : themeColors.textSecondary}
            />
          </Pressable>
        </View>
      </View>

      {!selectedGroup ? (
        <>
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
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search songs, artists, albums, folders..."
              placeholderTextColor={themeColors.textMuted}
              style={[styles.searchInput, { color: themeColors.textPrimary }]}
              autoCorrect={false}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={themeColors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.tabRow}>
            {TABS.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => handleTabPress(tab.key)}
                  style={[
                    styles.tabPill,
                    {
                      backgroundColor: selected
                        ? themeColors.primary
                        : themeColors.surface,
                      borderColor: selected ? themeColors.primary : themeColors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: selected ? COLORS.white : themeColors.textSecondary },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {activeTab === 'songs' || selectedGroup ? (
        <FlatList
          ref={songsListRef}
          data={displayedTracks}
          extraData={highlightedTrackId}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          onScrollToIndexFailed={(info) => {
            songsListRef.current?.scrollToOffset({
              offset: Math.max(0, info.averageItemLength * info.index),
              animated: false,
            });
            setTimeout(() => {
              songsListRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
                viewPosition: 0.45,
              });
            }, 80);
          }}
          refreshControl={
            <RefreshControl
              refreshing={isScanning}
              onRefresh={rescanLibrary}
              tintColor={themeColors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeaderWrap}>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    if (displayedTracks.length > 0) {
                      playTrack(displayedTracks[0], displayedTracks);
                      router.push('/player');
                    }
                  }}
                  style={({ pressed }) => [
                    styles.playAllBtn,
                    { backgroundColor: themeColors.primary },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons name="play" size={18} color={COLORS.white} />
                  <Text style={styles.playAllText}>Play All</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    playShuffled(displayedTracks);
                    router.push('/player');
                  }}
                  style={({ pressed }) => [
                    styles.shuffleBtn,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                    },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons name="shuffle" size={18} color={themeColors.primaryLight} />
                  <Text style={[styles.shuffleText, { color: themeColors.primaryLight }]}>
                    Shuffle
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => setSortModalVisible(true)}
                style={styles.sortStrip}
              >
                <Ionicons name="funnel-outline" size={13} color={themeColors.textSecondary} />
                <Text style={[styles.sortStripText, { color: themeColors.textSecondary }]}>
                  Sorted by {currentSortLabel}
                </Text>
                <Ionicons name="chevron-down" size={14} color={themeColors.textMuted} />
              </Pressable>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptySearch}>
              <Ionicons name="search-outline" size={34} color={themeColors.textMuted} />
              <Text style={[styles.emptySearchText, { color: themeColors.textSecondary }]}>
                No tracks matching &quot;{searchQuery}&quot;
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              isPlaying={isPlaying}
              isFavorite={isFavorite(item.id)}
              isHighlighted={highlightedTrackId === item.id}
              onPress={() => {
                playTrack(item, displayedTracks);
                router.push('/player');
              }}
              onToggleFavorite={() => toggleFavorite(item.id)}
              onMorePress={() => setModalTrack(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
        />
      ) : (
        <FlatList
          data={activeGroups}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isScanning}
              onRefresh={rescanLibrary}
              tintColor={themeColors.primary}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setSelectedGroup(item)}
              style={({ pressed }) => [
                styles.groupRow,
                pressed && { opacity: 0.75 },
              ]}
            >
              <ArtworkTile
                seed={item.name}
                size={52}
                borderRadius={RADIUS.md}
                iconName={
                  activeTab === 'folders'
                    ? 'folder'
                    : activeTab === 'artists'
                      ? 'person'
                      : 'disc'
                }
              />
              <View style={styles.groupInfo}>
                <Text
                  numberOfLines={1}
                  style={[styles.groupName, { color: themeColors.textPrimary }]}
                >
                  {item.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.groupSubtitle, { color: themeColors.textSecondary }]}
                >
                  {item.subtitle}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={themeColors.textMuted}
              />
            </Pressable>
          )}
          contentContainerStyle={styles.listContent}
        />
      )}

      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeSortModal}
      >
        <Pressable style={styles.sortBackdrop} onPress={closeSortModal}>
          <Animated.View
            style={[
              styles.sortSheet,
              {
                backgroundColor: themeColors.surface,
                borderTopColor: themeColors.border,
                paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md),
                transform: [{ translateY: sortTranslateY }],
              },
            ]}
          >
            <Pressable onPress={(e) => e.stopPropagation()}>
              <Pressable
                onPress={closeSortModal}
                {...sortPanResponder.panHandlers}
                style={styles.sortHandleZone}
                hitSlop={12}
              >
                <View style={[styles.sortHandle, { backgroundColor: themeColors.border }]} />
              </Pressable>

              <Text style={[styles.sortSheetTitle, { color: themeColors.textPrimary }]}>
                Sort Tracks By
              </Text>

              {SORT_OPTIONS.map((option) => {
                const active = sortBy === option.key;
                return (
                  <Pressable
                    key={option.key}
                    onPress={() => handleSelectSort(option.key)}
                    style={[
                      styles.sortOptionRow,
                      active && { backgroundColor: themeColors.primaryMuted },
                    ]}
                  >
                    <Ionicons
                      name={option.icon}
                      size={18}
                      color={active ? themeColors.primaryLight : themeColors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.sortOptionLabel,
                        { color: themeColors.textSecondary },
                        active && { color: themeColors.primaryLight, fontWeight: '700' },
                      ]}
                    >
                      {option.label}
                    </Text>
                    {active ? (
                      <Ionicons name="checkmark" size={18} color={themeColors.primaryLight} />
                    ) : null}
                  </Pressable>
                );
              })}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm + 2,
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
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    paddingVertical: SPACING.sm + 3,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
  },
  tabPill: {
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  tabLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: COLORS.white,
  },
  listHeaderWrap: {
    paddingBottom: SPACING.xs,
  },
  actionRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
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
  sortStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs + 2,
  },
  sortStripText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  emptySearch: {
    alignItems: 'center',
    paddingTop: SPACING.xxl,
    gap: SPACING.sm,
  },
  emptySearchText: {
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.md,
  },
  groupInfo: {
    flex: 1,
    gap: 3,
  },
  groupName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  groupSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  listContent: {
    paddingBottom: SPACING.xl,
  },
  sortBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sortSheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    gap: SPACING.xs,
  },
  sortHandleZone: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  sortHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
  },
  sortSheetTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: SPACING.sm,
  },
  sortOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md - 2,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  sortOptionLabel: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
});
