import React, { useCallback, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {
  ACCENT_PRESETS,
  COLORS,
  CONTRAST_OPTIONS,
  getAccentTintedPalette,
  RADIUS,
  SPACING,
} from '../../constants/theme';
import { usePlayer } from '../../context/PlayerContext';
import type { AccentId, ThemeMode } from '../../types/music';

const THEME_MODES: { id: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'dark', label: 'Dark', icon: 'moon' },
  { id: 'light', label: 'Light', icon: 'sunny' },
];
const ACCENT_IDS: AccentId[] = ['blue', 'cyan', 'indigo', 'emerald', 'rose'];

export default function SettingsScreen() {
  const {
    themeMode,
    contrastLevel,
    accentId,
    themeColors,
    setThemeMode,
    setContrastLevel,
    setAccentId,
    equalizer,
    tracks,
    playlists,
    favoriteIds,
    rescanLibrary,
    isScanning,
  } = usePlayer();

  const [gapless, setGapless] = useState(true);
  const [autoResume, setAutoResume] = useState(false);
  const [lockScreenControls, setLockScreenControls] = useState(true);
  const [skipShortClips, setSkipShortClips] = useState(true);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.navigate('/');
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: themeColors.background }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
          Settings
        </Text>
        <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
          Preferences, Theme & Audio
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.brandCard,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.border,
            },
          ]}
        >
          <Image
            source={require('../../../assets/splash-icon.png')}
            style={styles.brandLogo}
            contentFit="contain"
          />
          <View style={styles.brandInfo}>
            <Text style={[styles.brandTitle, { color: themeColors.textPrimary }]}>
              MUSICA
            </Text>
            <Text style={[styles.brandMeta, { color: themeColors.textSecondary }]}>
              {tracks.length} songs · {playlists.length} playlists · {favoriteIds.length} favorites
            </Text>
          </View>
          <View
            style={[
              styles.versionBadge,
              { backgroundColor: themeColors.primaryMuted },
            ]}
          >
            <Text style={[styles.versionText, { color: themeColors.primaryLight }]}>
              v1.0
            </Text>
          </View>
        </View>

        <Text style={[styles.sectionLabel, { color: themeColors.textSecondary }]}>
          Audio & Equalizer
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.border },
          ]}
        >
          <Pressable
            onPress={() => router.push('/equalizer')}
            style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.75 }]}
          >
            <View style={[styles.iconBox, { backgroundColor: themeColors.primaryMuted }]}>
              <Ionicons name="options-outline" size={18} color={themeColors.primaryLight} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: themeColors.textPrimary }]}>
                Equalizer
              </Text>
              <Text style={[styles.rowSubtitle, { color: themeColors.textSecondary }]}>
                {equalizer.enabled ? `${equalizer.preset} preset active` : '5-band EQ & presets'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: themeColors.border }]} />
          <SettingToggleRow
            icon="infinite-outline"
            title="Gapless Playback"
            subtitle="Smooth transitions between tracks"
            value={gapless}
            onValueChange={setGapless}
            primaryColor={themeColors.primary}
            primaryLight={themeColors.primaryLight}
            primaryMuted={themeColors.primaryMuted}
            borderColor={themeColors.border}
            textPrimary={themeColors.textPrimary}
            textSecondary={themeColors.textSecondary}
          />
          <View style={[styles.divider, { backgroundColor: themeColors.border }]} />
          <SettingToggleRow
            icon="headset-outline"
            title="Auto-Resume on Headset"
            subtitle="Continue playback when headphones connect"
            value={autoResume}
            onValueChange={setAutoResume}
            primaryColor={themeColors.primary}
            primaryLight={themeColors.primaryLight}
            primaryMuted={themeColors.primaryMuted}
            borderColor={themeColors.border}
            textPrimary={themeColors.textPrimary}
            textSecondary={themeColors.textSecondary}
          />
          <View style={[styles.divider, { backgroundColor: themeColors.border }]} />
          <SettingToggleRow
            icon="phone-portrait-outline"
            title="Lock Screen Controls"
            subtitle="Show artwork and controls on lock screen"
            value={lockScreenControls}
            onValueChange={setLockScreenControls}
            primaryColor={themeColors.primary}
            primaryLight={themeColors.primaryLight}
            primaryMuted={themeColors.primaryMuted}
            borderColor={themeColors.border}
            textPrimary={themeColors.textPrimary}
            textSecondary={themeColors.textSecondary}
          />
        </View>

        <Text style={[styles.sectionLabel, { color: themeColors.textSecondary }]}>
          Appearance & Colors
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.border },
          ]}
        >
          <View style={styles.appearanceBlock}>
            <Text style={[styles.appearanceLabel, { color: themeColors.textSecondary }]}>
              Appearance Mode
            </Text>
            <View
              style={[
                styles.modeTrack,
                {
                  backgroundColor: themeColors.card,
                  borderColor: themeColors.border,
                },
              ]}
            >
              {THEME_MODES.map((mode) => {
                const active = themeMode === mode.id;
                return (
                  <Pressable
                    key={mode.id}
                    onPress={() => setThemeMode(mode.id)}
                    style={[
                      styles.modeSegment,
                      active && {
                        backgroundColor: themeColors.primary,
                      },
                    ]}
                  >
                    <Ionicons
                      name={mode.icon}
                      size={16}
                      color={active ? COLORS.white : themeColors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.modeSegmentText,
                        { color: active ? COLORS.white : themeColors.textSecondary },
                        active && { fontWeight: '700' },
                      ]}
                    >
                      {mode.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[
                styles.appearanceLabel,
                { color: themeColors.textSecondary, marginTop: SPACING.md },
              ]}
            >
              Contrast
            </Text>
            <View style={styles.contrastRow}>
              {CONTRAST_OPTIONS.map((option) => {
                const preview = getAccentTintedPalette(themeMode, option.id, accentId);
                const active = contrastLevel === option.id;
                return (
                  <Pressable
                    key={option.id}
                    onPress={() => setContrastLevel(option.id)}
                    style={[
                      styles.contrastChip,
                      {
                        backgroundColor: preview.surfaceElevated,
                        borderColor: active ? themeColors.primary : preview.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.contrastSwatch,
                        {
                          backgroundColor: preview.background,
                          borderColor: preview.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.contrastSwatchDot,
                          { backgroundColor: preview.textPrimary },
                        ]}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.contrastChipText,
                        { color: active ? themeColors.primaryLight : preview.textPrimary },
                        active && { fontWeight: '700' },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[
                styles.appearanceLabel,
                { color: themeColors.textSecondary, marginTop: SPACING.md },
              ]}
            >
              Accent Color
            </Text>
            <View style={styles.accentRow}>
              {ACCENT_IDS.map((id) => {
                const accent = ACCENT_PRESETS[id];
                const active = accentId === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setAccentId(id)}
                    style={[
                      styles.accentDotWrap,
                      active && { borderColor: themeColors.textPrimary },
                    ]}
                  >
                    <View style={[styles.accentDot, { backgroundColor: accent.primary }]}>
                      {active ? (
                        <Ionicons name="checkmark" size={16} color={COLORS.white} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <Text style={[styles.sectionLabel, { color: themeColors.textSecondary }]}>
          Library & Storage
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.border },
          ]}
        >
          <SettingToggleRow
            icon="timer-outline"
            title="Skip Short Audio Clips"
            subtitle="Ignore notification sounds under 5 seconds"
            value={skipShortClips}
            onValueChange={setSkipShortClips}
            primaryColor={themeColors.primary}
            primaryLight={themeColors.primaryLight}
            primaryMuted={themeColors.primaryMuted}
            borderColor={themeColors.border}
            textPrimary={themeColors.textPrimary}
            textSecondary={themeColors.textSecondary}
          />
          <View style={[styles.divider, { backgroundColor: themeColors.border }]} />
          <Pressable
            onPress={rescanLibrary}
            style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.75 }]}
          >
            <View style={[styles.iconBox, { backgroundColor: themeColors.primaryMuted }]}>
              <Ionicons name="refresh" size={18} color={themeColors.primaryLight} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: themeColors.textPrimary }]}>
                {isScanning ? 'Scanning Device...' : 'Rescan Audio Library'}
              </Text>
              <Text style={[styles.rowSubtitle, { color: themeColors.textSecondary }]}>
                Refresh offline songs, folders, and metadata
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={themeColors.textMuted} />
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface SettingToggleRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  primaryColor: string;
  primaryLight: string;
  primaryMuted: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
}

function SettingToggleRow({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  primaryColor,
  primaryLight,
  primaryMuted,
  borderColor,
  textPrimary,
  textSecondary,
}: SettingToggleRowProps) {
  return (
    <View style={styles.actionRow}>
      <View style={[styles.iconBox, { backgroundColor: primaryMuted }]}>
        <Ionicons name={icon} size={18} color={primaryLight} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: textPrimary }]}>{title}</Text>
        <Text style={[styles.rowSubtitle, { color: textSecondary }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: borderColor, true: primaryColor }}
        thumbColor={COLORS.white}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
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
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  brandLogo: {
    width: 48,
    height: 48,
  },
  brandInfo: {
    flex: 1,
    gap: 2,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  brandMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  versionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  versionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: SPACING.sm,
    marginTop: SPACING.xs,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.lg,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  divider: {
    height: 1,
    marginLeft: 62,
  },
  appearanceBlock: {
    padding: SPACING.md,
  },
  appearanceLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: SPACING.sm,
  },
  modeTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeSegment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.sm,
  },
  modeSegmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  contrastRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  contrastChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
  },
  contrastSwatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contrastSwatchDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  contrastChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  accentRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  accentDotWrap: {
    padding: 3,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  accentDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
