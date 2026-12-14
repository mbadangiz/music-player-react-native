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
  RADIUS,
  SPACING,
  THEME_PRESETS,
} from '../../constants/theme';
import { usePlayer } from '../../context/PlayerContext';
import type { AccentId, ThemeId } from '../../types/music';

const THEME_IDS: ThemeId[] = ['midnight', 'obsidian', 'slate'];
const ACCENT_IDS: AccentId[] = ['blue', 'cyan', 'indigo', 'emerald', 'rose'];

export default function SettingsScreen() {
  const {
    themeId,
    accentId,
    themeColors,
    setThemeId,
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
        <Text style={styles.headerTitle}>Settings</Text>
        <Text style={styles.headerSubtitle}>Preferences, Theme & Audio</Text>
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
            <Text style={styles.brandTitle}>MUSICA</Text>
            <Text style={styles.brandMeta}>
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

        <Text style={styles.sectionLabel}>Audio & Equalizer</Text>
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
              <Text style={styles.rowTitle}>Equalizer</Text>
              <Text style={styles.rowSubtitle}>
                {equalizer.enabled ? `${equalizer.preset} preset active` : '5-band EQ & presets'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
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
          />
        </View>

        <Text style={styles.sectionLabel}>Appearance & Colors</Text>
        <View
          style={[
            styles.card,
            { backgroundColor: themeColors.surface, borderColor: themeColors.border },
          ]}
        >
          <View style={styles.appearanceBlock}>
            <Text style={styles.appearanceLabel}>Theme</Text>
            <View style={styles.themeRow}>
              {THEME_IDS.map((id) => {
                const preset = THEME_PRESETS[id];
                const active = themeId === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setThemeId(id)}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: preset.surfaceElevated,
                        borderColor: active ? themeColors.primary : themeColors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.themeSwatch,
                        { backgroundColor: preset.background, borderColor: preset.border },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.themeChipText,
                        active && { color: themeColors.primaryLight, fontWeight: '700' },
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.appearanceLabel, { marginTop: SPACING.md }]}>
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
                      active && { borderColor: COLORS.white },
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

        <Text style={styles.sectionLabel}>Library & Storage</Text>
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
              <Text style={styles.rowTitle}>
                {isScanning ? 'Scanning Device...' : 'Rescan Audio Library'}
              </Text>
              <Text style={styles.rowSubtitle}>
                Refresh offline songs, folders, and metadata
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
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
}: SettingToggleRowProps) {
  return (
    <View style={styles.actionRow}>
      <View style={[styles.iconBox, { backgroundColor: primaryMuted }]}>
        <Ionicons name={icon} size={18} color={primaryLight} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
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
  themeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  themeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
  },
  themeSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
  },
  themeChipText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 11,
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
