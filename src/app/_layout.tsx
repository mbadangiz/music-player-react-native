import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { COLORS } from '../constants/theme';
import { PlayerProvider, usePlayer } from '../context/PlayerContext';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden or unavailable
});

SplashScreen.setOptions({
  duration: 250,
  fade: true,
});

function AppShell() {
  const { isReady, themeColors } = usePlayer();

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync().catch(() => {
        // Ignore
      });
    }
  }, [isReady]);

  return (
    <View style={[styles.root, { backgroundColor: themeColors.background }]}>
      <StatusBar style={themeColors.isDark ? 'light' : 'dark'} />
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
            presentation: 'containedTransparentModal',
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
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

      {Platform.OS === 'web' && !isReady ? (
        <View style={styles.webSplashFallback}>
          <Image
            source={require('../../assets/splash-icon.png')}
            style={styles.webSplashLogo}
            contentFit="contain"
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
  webSplashFallback: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#070B14',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  webSplashLogo: {
    width: 180,
    height: 180,
  },
});
