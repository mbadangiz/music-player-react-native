import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, getArtworkPalette } from '../constants/theme';
import { getTrackArtworkUri } from '../services/artworkExtractor';

interface ArtworkTileProps {
  seed: string;
  trackId?: string;
  trackUri?: string;
  size?: number;
  borderRadius?: number;
  iconName?: keyof typeof Ionicons.glyphMap;
  isActive?: boolean;
  isPlaying?: boolean;
}

export function ArtworkTile({
  seed,
  trackId,
  trackUri,
  size = 48,
  borderRadius = 10,
  iconName = 'musical-notes',
  isActive = false,
  isPlaying = false,
}: ArtworkTileProps) {
  const [darkBg, accent] = getArtworkPalette(seed);
  const [resolved, setResolved] = useState<{ id: string; uri: string | null } | null>(null);
  const iconSize = Math.round(size * 0.44);

  useEffect(() => {
    let active = true;
    if (!trackId || !trackUri) {
      return;
    }

    getTrackArtworkUri(trackId, trackUri).then((uri) => {
      if (active) {
        setResolved({ id: trackId, uri });
      }
    });

    return () => {
      active = false;
    };
  }, [trackId, trackUri]);

  const artworkUri = trackId && resolved?.id === trackId ? resolved.uri : null;

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: artworkUri ? COLORS.surface : darkBg,
          borderWidth: artworkUri ? 0 : 1,
          borderColor: isActive ? COLORS.primaryLight : 'rgba(255,255,255,0.08)',
        },
      ]}
    >
      {artworkUri ? (
        <Image
          source={{ uri: artworkUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
        />
      ) : (
        <>
          <View
            style={[
              styles.innerGlow,
              {
                backgroundColor: accent,
                width: size * 0.72,
                height: size * 0.72,
                borderRadius: size * 0.36,
              },
            ]}
          />
          <Ionicons
            name={isActive && isPlaying ? 'volume-high' : iconName}
            size={iconSize}
            color={COLORS.white}
          />
        </>
      )}

      {artworkUri && isActive && isPlaying ? (
        <View style={styles.playingBadge}>
          <Ionicons name="volume-high" size={Math.max(12, Math.round(size * 0.24))} color={COLORS.white} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
  },
  innerGlow: {
    position: 'absolute',
    opacity: 0.28,
  },
  playingBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(7, 11, 20, 0.78)',
    borderRadius: 999,
    padding: 3,
  },
});
