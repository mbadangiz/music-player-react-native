import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PermissionStatus } from 'expo-media-library';
import { COLORS, RADIUS, SPACING } from '../constants/theme';

interface PermissionGateProps {
  permissionStatus: PermissionStatus | null;
  isScanning: boolean;
  scanError: string | null;
  onRequestPermission: () => void;
  onRescan: () => void;
}

export function PermissionGate({
  permissionStatus,
  isScanning,
  scanError,
  onRequestPermission,
  onRescan,
}: PermissionGateProps) {
  if (isScanning) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.title}>Scanning Audio Library...</Text>
        <Text style={styles.subtitle}>
          Looking for MP3, FLAC, WAV, M4A, and other offline audio files on your device.
        </Text>
      </View>
    );
  }

  const needsPermission = permissionStatus !== PermissionStatus.GRANTED;

  return (
    <View style={styles.container}>
      <View style={styles.iconCircle}>
        <Ionicons
          name={needsPermission ? 'folder-open-outline' : 'musical-notes-outline'}
          size={38}
          color={COLORS.primaryLight}
        />
      </View>

      <Text style={styles.title}>
        {needsPermission ? 'Allow Audio Access' : 'No Offline Music Found'}
      </Text>

      <Text style={styles.subtitle}>
        {needsPermission
          ? 'MUSICA needs permission to scan and play offline audio files stored on your Android device.'
          : 'No audio files were detected in your device storage. Add MP3, FLAC, or WAV files and tap Rescan.'}
      </Text>

      {scanError ? <Text style={styles.errorText}>{scanError}</Text> : null}

      <Pressable
        onPress={needsPermission ? onRequestPermission : onRescan}
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
      >
        <Ionicons
          name={needsPermission ? 'shield-checkmark-outline' : 'refresh'}
          size={18}
          color={COLORS.white}
        />
        <Text style={styles.buttonText}>
          {needsPermission ? 'Grant Audio Permission' : 'Rescan Device'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.md,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    textAlign: 'center',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.full,
    marginTop: SPACING.sm,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '600',
  },
});
