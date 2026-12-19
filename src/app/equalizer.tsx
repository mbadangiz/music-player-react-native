import React, { useCallback } from 'react';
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
import Slider from '@react-native-community/slider';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { usePlayer } from '../context/PlayerContext';
import { isEqualizerSupported } from '../../modules/music-equalizer';

const BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

const PRESETS: Record<string, [number, number, number, number, number]> = {
  Flat: [0, 0, 0, 0, 0],
  'Bass Boost': [7, 5, 1, 0, 2],
  Vocal: [-2, 0, 5, 4, 1],
  Pop: [-1, 3, 5, 3, -1],
  Rock: [5, 2, -1, 3, 5],
  Electronic: [6, 4, 0, 2, 6],
};

export default function EqualizerScreen() {
  const { themeColors, equalizer, setEqualizer } = usePlayer();
  const eqSupported = isEqualizerSupported();

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.back();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  const handleToggle = (enabled: boolean) => {
    setEqualizer({ ...equalizer, enabled });
  };

  const handleSelectPreset = (presetName: string) => {
    const bands = PRESETS[presetName];
    if (!bands) return;
    setEqualizer({
      enabled: true,
      preset: presetName,
      bands: [...bands] as [number, number, number, number, number],
    });
  };

  const handleBandChange = (index: number, value: number) => {
    const rounded = Math.round(value);
    const nextBands = [...equalizer.bands] as [number, number, number, number, number];
    nextBands[index] = rounded;
    setEqualizer({
      enabled: true,
      preset: 'Custom',
      bands: nextBands,
    });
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
        <View style={styles.headerText}>
          <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>
            Equalizer
          </Text>
          <Text style={[styles.headerSub, { color: themeColors.textSecondary }]}>
            {equalizer.enabled ? `${equalizer.preset} · Active` : 'Disabled'}
          </Text>
        </View>
        <Switch
          value={equalizer.enabled}
          onValueChange={handleToggle}
          trackColor={{ false: themeColors.border, true: themeColors.primary }}
          thumbColor={COLORS.white}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!eqSupported ? (
          <View
            style={[
              styles.noticeCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}
          >
            <Ionicons name="information-circle-outline" size={18} color={themeColors.primaryLight} />
            <Text style={[styles.noticeText, { color: themeColors.textSecondary }]}>
              Hardware equalizer effects apply on Android native builds (APK / Dev Client).
            </Text>
          </View>
        ) : null}

        <Text style={[styles.sectionLabel, { color: themeColors.textSecondary }]}>
          Presets
        </Text>
        <View style={styles.presetsWrap}>
          {Object.keys(PRESETS).map((presetName) => {
            const active = equalizer.preset === presetName && equalizer.enabled;
            return (
              <Pressable
                key={presetName}
                onPress={() => handleSelectPreset(presetName)}
                style={[
                  styles.presetPill,
                  {
                    backgroundColor: active
                      ? themeColors.primary
                      : themeColors.surfaceElevated,
                    borderColor: active ? themeColors.primary : themeColors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: active ? COLORS.white : themeColors.textSecondary },
                    active && { fontWeight: '700' },
                  ]}
                >
                  {presetName}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLabel, { color: themeColors.textSecondary }]}>
          Frequency Bands (-12dB to +12dB)
        </Text>
        <View
          style={[
            styles.bandsCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              opacity: equalizer.enabled ? 1 : 0.55,
            },
          ]}
        >
          {BAND_LABELS.map((label, index) => {
            const val = equalizer.bands[index];
            return (
              <View key={label} style={styles.bandRow}>
                <View style={styles.bandLabelRow}>
                  <Text style={[styles.bandName, { color: themeColors.textPrimary }]}>
                    {label}
                  </Text>
                  <Text
                    style={[
                      styles.bandValue,
                      {
                        color:
                          val !== 0
                            ? themeColors.primaryLight
                            : themeColors.textSecondary,
                      },
                    ]}
                  >
                    {val > 0 ? `+${val} dB` : `${val} dB`}
                  </Text>
                </View>
                <Slider
                  style={styles.slider}
                  minimumValue={-12}
                  maximumValue={12}
                  step={1}
                  value={val}
                  minimumTrackTintColor={themeColors.primary}
                  maximumTrackTintColor={themeColors.border}
                  thumbTintColor={themeColors.primaryLight}
                  onValueChange={(v) => handleBandChange(index, v)}
                />
              </View>
            );
          })}
        </View>

        <Pressable
          onPress={() => handleSelectPreset('Flat')}
          style={[
            styles.resetBtn,
            {
              backgroundColor: themeColors.surfaceElevated,
              borderColor: themeColors.border,
            },
          ]}
        >
          <Ionicons name="refresh-outline" size={18} color={themeColors.primaryLight} />
          <Text style={[styles.resetText, { color: themeColors.primaryLight }]}>
            Reset to Flat
          </Text>
        </Pressable>
      </ScrollView>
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
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '800',
  },
  headerSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  noticeText: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: SPACING.sm,
    marginTop: SPACING.sm,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  presetPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  presetText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  bandsCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  bandRow: {
    gap: 2,
  },
  bandLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bandName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  bandValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  slider: {
    width: '100%',
    height: 36,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: SPACING.md,
  },
  resetText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
