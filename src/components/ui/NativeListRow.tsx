import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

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
            color={Colors.textMuted}
            style={styles.chevron}
          />
        ) : null}
      </Pressable>
      {showDivider ? <View style={styles.divider} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.surface,
    minHeight: 64,
  },
  pressed: {
    backgroundColor: Colors.surfaceAlt,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  mid: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
    marginLeft: Spacing.sm,
  },
  rightTop: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  rightBottom: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  chevron: {
    marginLeft: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
    marginLeft: 72,
  },
});

