import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

export type RitualPatternKind =
  | 'marigold'
  | 'henna'
  | 'sangeet'
  | 'jaali'
  | 'lotus'
  | 'silk';

export function resolveRitualPattern(
  title?: string | null,
  templateKey?: string | null
): { kind: RitualPatternKind; tint: string } {
  const hay = `${templateKey ?? ''} ${title ?? ''}`.toLowerCase();

  if (hay.includes('haldi') || hay.includes('हल्दी') || hay.includes('matkor') || hay.includes('मटकोर')) {
    return { kind: 'marigold', tint: '#D97706' };
  }
  if (hay.includes('mehendi') || hay.includes('mehndi') || hay.includes('मेहंदी')) {
    return { kind: 'henna', tint: '#16A34A' };
  }
  if (hay.includes('sangeet') || hay.includes('संगीत') || hay.includes('dj')) {
    return { kind: 'sangeet', tint: '#9333EA' };
  }
  if (hay.includes('tilak') || hay.includes('तिलक') || hay.includes('barchhekai') || hay.includes('sagai')) {
    return { kind: 'jaali', tint: '#DC2626' };
  }
  if (
    hay.includes('vivah') ||
    hay.includes('विवाह') ||
    hay.includes('jaimala') ||
    hay.includes('जयमाला') ||
    hay.includes('parchhan') ||
    hay.includes('phere')
  ) {
    return { kind: 'lotus', tint: '#9F1239' };
  }
  return { kind: 'silk', tint: '#4F46E5' };
}

interface RitualPatternBgProps {
  title?: string | null;
  templateKey?: string | null;
  color?: string | null;
  opacity?: number;
}

/**
 * Subtle repeating SVG texture/pattern matched to the ritual name (Haldi, Mehendi, Sangeet, Tilak, Vivah, etc.).
 */
export function RitualPatternBg({
  title,
  templateKey,
  color,
  opacity = 0.08,
}: RitualPatternBgProps) {
  const resolved = resolveRitualPattern(title, templateKey);
  const stroke = color || resolved.tint;
  const patternId = `pat-${resolved.kind}`;

  return (
    <View style={styles.container} pointerEvents="none">
      <Svg width="100%" height="100%" opacity={opacity}>
        <Defs>
          {resolved.kind === 'marigold' ? (
            <Pattern id={patternId} width="28" height="28" patternUnits="userSpaceOnUse">
              <Circle cx="14" cy="14" r="6" stroke={stroke} strokeWidth="1.2" fill="none" />
              <Circle cx="14" cy="14" r="2" fill={stroke} />
              <Circle cx="0" cy="0" r="3" stroke={stroke} strokeWidth="1" fill="none" />
              <Circle cx="28" cy="28" r="3" stroke={stroke} strokeWidth="1" fill="none" />
            </Pattern>
          ) : resolved.kind === 'henna' ? (
            <Pattern id={patternId} width="32" height="32" patternUnits="userSpaceOnUse">
              <Path
                d="M4 16 Q16 4 28 16 Q16 28 4 16 Z"
                stroke={stroke}
                strokeWidth="1.2"
                fill="none"
              />
              <Circle cx="16" cy="16" r="2.2" fill={stroke} />
            </Pattern>
          ) : resolved.kind === 'sangeet' ? (
            <Pattern id={patternId} width="30" height="30" patternUnits="userSpaceOnUse">
              <Path
                d="M0 15 Q7.5 7 15 15 T30 15"
                stroke={stroke}
                strokeWidth="1.3"
                fill="none"
              />
              <Circle cx="15" cy="7" r="1.6" fill={stroke} />
              <Circle cx="26" cy="23" r="1.4" fill={stroke} />
            </Pattern>
          ) : resolved.kind === 'jaali' ? (
            <Pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <Path
                d="M12 0 L24 12 L12 24 L0 12 Z"
                stroke={stroke}
                strokeWidth="1.1"
                fill="none"
              />
              <Circle cx="12" cy="12" r="2" fill={stroke} />
            </Pattern>
          ) : resolved.kind === 'lotus' ? (
            <Pattern id={patternId} width="34" height="34" patternUnits="userSpaceOnUse">
              <Path
                d="M17 5 Q23 14 17 23 Q11 14 17 5 Z"
                stroke={stroke}
                strokeWidth="1.1"
                fill="none"
              />
              <Path
                d="M8 17 Q17 11 26 17 Q17 23 8 17 Z"
                stroke={stroke}
                strokeWidth="1.1"
                fill="none"
              />
              <Circle cx="17" cy="17" r="1.8" fill={stroke} />
            </Pattern>
          ) : (
            <Pattern id={patternId} width="22" height="22" patternUnits="userSpaceOnUse">
              <Path d="M0 22 L22 0 M-5 5 L5 -5 M17 27 L27 17" stroke={stroke} strokeWidth="1" />
            </Pattern>
          )}
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${patternId})`} />
      </Svg>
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
    borderRadius: 14,
  },
});
