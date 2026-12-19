import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlayer } from '../context/PlayerContext';
import type { Track } from '../types/music';
import { formatDuration } from '../utils/formatters';

interface AddToPlaylistModalProps {
  track: Track | null;
  onClose: () => void;
}

type DrawerTab = 'actions' | 'details';

export function AddToPlaylistModal({ track, onClose }: AddToPlaylistModalProps) {
  if (!track) return null;
  return <AddToPlaylistSheet key={track.id} track={track} onClose={onClose} />;
}

function AddToPlaylistSheet({ track, onClose }: { track: Track; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const {
    themeColors,
    playlists,
    createPlaylist,
    addTrackToPlaylist,
    playNextInQueue,
    isFavorite,
    toggleFavorite,
    updateTrackMetadata,
  } = usePlayer();

  const [activeTab, setActiveTab] = useState<DrawerTab>('actions');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [editTitle, setEditTitle] = useState(track.title);
  const [editArtist, setEditArtist] = useState(track.artist);
  const [editAlbum, setEditAlbum] = useState(track.album);

  const [translateY] = useState(() => new Animated.Value(480));

  useEffect(() => {
    translateY.setValue(480);
    Animated.spring(translateY, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  }, [translateY]);

  const animateClose = useCallback(() => {
    Animated.timing(translateY, {
      toValue: 560,
      duration: 210,
      useNativeDriver: true,
    }).start(() => {
      onClose();
    });
  }, [onClose, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) {
            translateY.setValue(g.dy);
          }
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 90 || g.vy > 0.6) {
            animateClose();
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [animateClose, translateY],
  );

  const handleCreateAndAdd = () => {
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    createPlaylist(trimmed, track.id);
    setNewPlaylistName('');
    animateClose();
  };

  const handleSelectPlaylist = (playlistId: string) => {
    addTrackToPlaylist(playlistId, track.id);
    animateClose();
  };

  const handleSaveMetadata = () => {
    updateTrackMetadata(track.id, {
      title: editTitle,
      artist: editArtist,
      album: editAlbum,
    });
    animateClose();
  };

  return (
    <Modal
      visible={Boolean(track)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={animateClose}
    >
      <Pressable style={styles.backdrop} onPress={animateClose}>
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderTopColor: themeColors.border,
              paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md),
              transform: [{ translateY }],
            },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            <Pressable
              onPress={animateClose}
              {...panResponder.panHandlers}
              style={styles.handleZone}
              hitSlop={12}
            >
              <View style={[styles.handle, { backgroundColor: themeColors.border }]} />
            </Pressable>

            <View style={styles.trackHeader}>
              <View style={styles.trackHeaderText}>
                <Text
                  numberOfLines={1}
                  style={[styles.trackTitle, { color: themeColors.textPrimary }]}
                >
                  {track.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.trackMeta, { color: themeColors.textSecondary }]}
                >
                  {track.artist} · {track.extension} · {formatDuration(track.duration)}
                </Text>
              </View>
            </View>

            <View style={styles.modeSwitchRow}>
              <Pressable
                onPress={() => setActiveTab('actions')}
                style={[
                  styles.modePill,
                  {
                    backgroundColor:
                      activeTab === 'actions'
                        ? themeColors.primaryMuted
                        : themeColors.surfaceElevated,
                    borderColor:
                      activeTab === 'actions' ? themeColors.primary : themeColors.border,
                  },
                ]}
              >
                <Ionicons
                  name="list-outline"
                  size={15}
                  color={
                    activeTab === 'actions'
                      ? themeColors.primaryLight
                      : themeColors.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.modePillText,
                    { color: themeColors.textSecondary },
                    activeTab === 'actions' && { color: themeColors.primaryLight },
                  ]}
                >
                  Actions & Playlists
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveTab('details')}
                style={[
                  styles.modePill,
                  {
                    backgroundColor:
                      activeTab === 'details'
                        ? themeColors.primaryMuted
                        : themeColors.surfaceElevated,
                    borderColor:
                      activeTab === 'details' ? themeColors.primary : themeColors.border,
                  },
                ]}
              >
                <Ionicons
                  name="create-outline"
                  size={15}
                  color={
                    activeTab === 'details'
                      ? themeColors.primaryLight
                      : themeColors.textSecondary
                  }
                />
                <Text
                  style={[
                    styles.modePillText,
                    { color: themeColors.textSecondary },
                    activeTab === 'details' && { color: themeColors.primaryLight },
                  ]}
                >
                  Details & Edit
                </Text>
              </Pressable>
            </View>

            {activeTab === 'actions' ? (
              <>
                <View style={styles.quickActions}>
                  <Pressable
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    onPress={() => {
                      playNextInQueue(track);
                      animateClose();
                    }}
                  >
                    <Ionicons
                      name="play-forward-outline"
                      size={20}
                      color={themeColors.primaryLight}
                    />
                    <Text
                      style={[
                        styles.quickActionText,
                        { color: themeColors.textPrimary },
                      ]}
                    >
                      Play Next
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.quickActionBtn,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                      },
                    ]}
                    onPress={() => {
                      toggleFavorite(track.id);
                    }}
                  >
                    <Ionicons
                      name={isFavorite(track.id) ? 'heart' : 'heart-outline'}
                      size={20}
                      color={
                        isFavorite(track.id)
                          ? themeColors.primaryLight
                          : themeColors.textPrimary
                      }
                    />
                    <Text
                      style={[
                        styles.quickActionText,
                        { color: themeColors.textPrimary },
                      ]}
                    >
                      {isFavorite(track.id) ? 'Favorited' : 'Favorite'}
                    </Text>
                  </Pressable>
                </View>

                <Text
                  style={[styles.sectionLabel, { color: themeColors.textSecondary }]}
                >
                  Add to Playlist
                </Text>

                <View style={styles.createRow}>
                  <TextInput
                    value={newPlaylistName}
                    onChangeText={setNewPlaylistName}
                    placeholder="New playlist name..."
                    placeholderTextColor={themeColors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: themeColors.surfaceElevated,
                        borderColor: themeColors.border,
                        color: themeColors.textPrimary,
                      },
                    ]}
                    returnKeyType="done"
                    onSubmitEditing={handleCreateAndAdd}
                  />
                  <Pressable
                    onPress={handleCreateAndAdd}
                    style={[
                      styles.createBtn,
                      { backgroundColor: themeColors.primary },
                      !newPlaylistName.trim() && styles.createBtnDisabled,
                    ]}
                  >
                    <Ionicons name="add" size={20} color={COLORS.white} />
                  </Pressable>
                </View>

                <FlatList
                  data={playlists}
                  keyExtractor={(item) => item.id}
                  style={styles.list}
                  ListEmptyComponent={
                    <Text style={[styles.emptyText, { color: themeColors.textMuted }]}>
                      No playlists yet. Create one above.
                    </Text>
                  }
                  renderItem={({ item }) => {
                    const alreadyAdded = item.trackIds.includes(track.id);
                    return (
                      <Pressable
                        onPress={() => handleSelectPlaylist(item.id)}
                        style={[
                          styles.playlistRow,
                          { borderBottomColor: themeColors.border },
                        ]}
                      >
                        <Ionicons
                          name="musical-notes-outline"
                          size={20}
                          color={
                            alreadyAdded
                              ? themeColors.accent
                              : themeColors.textSecondary
                          }
                        />
                        <View style={styles.playlistInfo}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.playlistName,
                              { color: themeColors.textPrimary },
                            ]}
                          >
                            {item.name}
                          </Text>
                          <Text
                            style={[
                              styles.playlistCount,
                              { color: themeColors.textSecondary },
                            ]}
                          >
                            {item.trackIds.length}{' '}
                            {item.trackIds.length === 1 ? 'song' : 'songs'}
                          </Text>
                        </View>
                        {alreadyAdded ? (
                          <Ionicons name="checkmark-circle" size={20} color={themeColors.accent} />
                        ) : (
                          <Ionicons
                            name="add-circle-outline"
                            size={20}
                            color={themeColors.textMuted}
                          />
                        )}
                      </Pressable>
                    );
                  }}
                />
              </>
            ) : (
              <ScrollView style={styles.detailsScroll} keyboardShouldPersistTaps="handled">
                <Text style={[styles.fieldLabel, { color: themeColors.textSecondary }]}>
                  Title
                </Text>
                <TextInput
                  value={editTitle}
                  onChangeText={setEditTitle}
                  style={[
                    styles.input,
                    styles.editInput,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                      color: themeColors.textPrimary,
                    },
                  ]}
                  placeholder="Song title"
                  placeholderTextColor={themeColors.textMuted}
                />

                <Text style={[styles.fieldLabel, { color: themeColors.textSecondary }]}>
                  Artist
                </Text>
                <TextInput
                  value={editArtist}
                  onChangeText={setEditArtist}
                  style={[
                    styles.input,
                    styles.editInput,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                      color: themeColors.textPrimary,
                    },
                  ]}
                  placeholder="Artist name"
                  placeholderTextColor={themeColors.textMuted}
                />

                <Text style={[styles.fieldLabel, { color: themeColors.textSecondary }]}>
                  Album
                </Text>
                <TextInput
                  value={editAlbum}
                  onChangeText={setEditAlbum}
                  style={[
                    styles.input,
                    styles.editInput,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                      color: themeColors.textPrimary,
                    },
                  ]}
                  placeholder="Album name"
                  placeholderTextColor={themeColors.textMuted}
                />

                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: themeColors.surfaceElevated,
                      borderColor: themeColors.border,
                    },
                  ]}
                >
                  <DetailRow label="Format" value={track.extension} />
                  <DetailRow label="Duration" value={formatDuration(track.duration)} />
                  <DetailRow label="Folder" value={track.folderPath} />
                  <DetailRow label="Filename" value={track.filename} />
                </View>

                <Pressable
                  onPress={handleSaveMetadata}
                  style={[styles.saveBtn, { backgroundColor: themeColors.primary }]}
                >
                  <Ionicons name="checkmark" size={18} color={COLORS.white} />
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </Pressable>
              </ScrollView>
            )}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { themeColors } = usePlayer();
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, { color: themeColors.textMuted }]}>{label}</Text>
      <Text
        numberOfLines={2}
        style={[styles.detailValue, { color: themeColors.textSecondary }]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    maxHeight: '84%',
    borderTopWidth: 1,
  },
  handleZone: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  handle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
  },
  trackHeader: {
    marginBottom: SPACING.md,
  },
  trackHeaderText: {
    gap: 2,
  },
  trackTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  trackMeta: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  modePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  modePillText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  quickActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    borderWidth: 1,
  },
  quickActionText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: SPACING.sm,
  },
  createRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  input: {
    flex: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    color: COLORS.textPrimary,
    fontSize: 14,
    borderWidth: 1,
  },
  editInput: {
    flex: 0,
    marginBottom: SPACING.md,
  },
  createBtn: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnDisabled: {
    opacity: 0.45,
  },
  list: {
    maxHeight: 200,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: SPACING.lg,
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    gap: SPACING.md,
    borderBottomWidth: 1,
  },
  playlistInfo: {
    flex: 1,
    gap: 2,
  },
  playlistName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  playlistCount: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  detailsScroll: {
    maxHeight: 380,
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  infoBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  detailLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    marginBottom: SPACING.sm,
  },
  saveBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
