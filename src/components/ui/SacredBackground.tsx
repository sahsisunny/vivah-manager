import React from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { MotifId } from '@/theme/palettes';

const MOTIF_IMAGES: Record<Exclude<MotifId, 'none'>, ImageSourcePropType> = {
  ganesh: require('../../../assets/sacred/ganesh.jpg'),
  radha_krishna: require('../../../assets/sacred/radha_krishna.jpg'),
  mandala: require('../../../assets/sacred/mandala.jpg'),
};

interface SacredMotifThumbProps {
  motifId: MotifId;
  size?: number;
}

export function SacredMotifThumb({ motifId, size = 56 }: SacredMotifThumbProps) {
  if (motifId === 'none') return null;
  return (
    <Image
      source={MOTIF_IMAGES[motifId]}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
      }}
      resizeMode="cover"
    />
  );
}

/**
 * Realistic devotional fine-art background image (Shree Ganesh, Radha Krishna, or Vivah Kalash Mandala)
 * rendered at subtle opacity so screen cards and text remain crisp and legible.
 */
export function SacredBackground() {
  const motifId = useAppStore((s) => s.motifId);
  const palette = useThemePalette();

  if (motifId === 'none') return null;

  return (
    <View style={styles.container} pointerEvents="none">
      <Image
        source={MOTIF_IMAGES[motifId]}
        style={[styles.bgImage, { opacity: palette.isDark ? 0.09 : 0.14 }]}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    zIndex: 0,
  },
  bgImage: {
    width: '100%',
    height: '100%',
    opacity: 0.14,
  },
});
