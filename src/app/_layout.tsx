import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS, SPACING } from '../constants/theme';
import { PlayerProvider, usePlayer } from '../context/PlayerContext';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden or unavailable
});

function AppShell() {
  const { isReady, themeColors } = usePlayer();
  const [minDelayDone, setMinDelayDone] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Ignore
    });
    const timer = setTimeout(() => setMinDelayDone(true), 550);
    return () => clearTimeout(timer);
  }, []);

  const showLoader = !isReady || !minDelayDone;

  return (
    <View style={[styles.root, { backgroundColor: themeColors.background }]}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: themeColors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="player"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="create-playlist"
          options={{
            animation: 'slide_from_right',
          }}
        />
        <Stack.Screen
          name="equalizer"
          options={{
            animation: 'slide_from_right',
          }}
        />
      </Stack>

      {showLoader ? (
        <View style={styles.loaderOverlay}>
          <Image
            source={require('../../assets/splash-icon.png')}
            style={styles.loaderLogo}
            contentFit="contain"
          />
          <Text style={styles.loaderTitle}>MUSICA</Text>
          <Text style={styles.loaderSub}>Offline Audio Player</Text>
          <ActivityIndicator
            size="small"
            color={COLORS.primaryLight}
            style={styles.spinner}
          />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={styles.root}>
      <PlayerProvider>
        <AppShell />
      </PlayerProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    gap: SPACING.sm,
  },
  loaderLogo: {
    width: 112,
    height: 112,
    marginBottom: SPACING.xs,
  },
  loaderTitle: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
  },
  loaderSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    letterSpacing: 0.6,
  },
  spinner: {
    marginTop: SPACING.md,
  },
});
