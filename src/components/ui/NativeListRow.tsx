import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface NativeListRowProps {
  title: string;
  subtitle?: string;
  rightTop?: string;
  rightBottom?: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor?: string;
  iconBg?: string;
  onPress: () => void;
  showChevron?: boolean;
  showDivider?: boolean;
}

export function NativeListRow({
  title,
  subtitle,
  rightTop,
  rightBottom,
  icon,
  iconColor,
  iconBg,
  onPress,
  showChevron = true,
  showDivider = true,
}: NativeListRowProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const resolvedColor = iconColor ?? palette.primary;
  const resolvedBg = iconBg ?? palette.primarySoft;
  return (
    <View>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: palette.primarySoft }}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={[styles.avatar, { backgroundColor: resolvedBg }]}>
          <MaterialCommunityIcons name={icon} size={22} color={resolvedColor} />
        </View>

        <View style={styles.mid}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.right}>
          {rightTop ? <Text style={styles.rightTop}>{rightTop}</Text> : null}
          {rightBottom ? <Text style={styles.rightBottom}>{rightBottom}</Text> : null}
        </View>

        {showChevron ? (
          <MaterialCommunityIcons
            name="chevron-right"
            size={20}
            color={palette.textMuted}
            style={styles.chevron}
          />
        ) : null}
      </Pressable>
      {showDivider ? <View style={styles.divider} /> : null}
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
    backgroundColor: palette.surface,
    minHeight: 64,
  },
  pressed: {
    backgroundColor: palette.surfaceAlt,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginRight: Spacing.md,
  },
  mid: {
    flex: 1,
    justifyContent: 'center' as const,
  },
  title: {
    fontSize: 16,
    fontWeight: '600' as const,
    color: palette.text,
  },
  subtitle: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end' as const,
    marginLeft: Spacing.sm,
  },
  rightTop: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: palette.text,
  },
  rightBottom: {
    fontSize: 12,
    color: palette.textMuted,
    marginTop: 2,
  },
  chevron: {
    marginLeft: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
    marginLeft: 72,
  },
});
