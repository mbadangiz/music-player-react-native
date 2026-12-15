import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, getArtworkPalette } from '../constants/theme';
import {
  getCachedTrackArtworkUri,
  getTrackArtworkUri,
} from '../services/artworkExtractor';

interface ArtworkTileProps {
  seed: string;
  trackId?: string;
  trackUri?: string;
  size?: number;
  borderRadius?: number;
  iconName?: keyof typeof Ionicons.glyphMap;
  isActive?: boolean;
}

export const ArtworkTile = memo(function ArtworkTile({
  seed,
  trackId,
  trackUri,
  size = 48,
  borderRadius = 10,
  iconName = 'musical-notes',
  isActive = false,
}: ArtworkTileProps) {
  const [darkBg, accent] = getArtworkPalette(seed);
  const syncCached = trackId ? getCachedTrackArtworkUri(trackId) : undefined;
  const [resolved, setResolved] = useState<{ id: string; uri: string | null } | null>(() =>
    syncCached !== undefined && trackId ? { id: trackId, uri: syncCached } : null,
  );
  const [wasCachedOnTrackChange] = useState(() => syncCached !== undefined);
  const iconSize = Math.round(size * 0.44);

  useEffect(() => {
    let active = true;
    if (!trackId || !trackUri) {
      return;
    }
    if (getCachedTrackArtworkUri(trackId) !== undefined) {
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

  const artworkUri =
    syncCached !== undefined
      ? syncCached
      : trackId && resolved?.id === trackId
        ? resolved.uri
        : null;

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
          recyclingKey={trackId}
          cachePolicy="memory-disk"
          priority={isActive ? 'high' : 'normal'}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={wasCachedOnTrackChange || syncCached !== undefined ? 0 : 120}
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
            name={iconName}
            size={iconSize}
            color={COLORS.white}
          />
        </>
      )}
    </View>
  );
});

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
});
