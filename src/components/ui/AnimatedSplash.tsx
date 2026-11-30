import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useThemePalette } from '@/stores/useAppStore';
import { SacredMotifThumb } from './SacredBackground';

interface AnimatedSplashProps {
  isReady: boolean;
}

export function AnimatedSplash({ isReady }: AnimatedSplashProps) {
  const palette = useThemePalette();
  const [hidden, setHidden] = useState(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.5)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const ringRotate = useRef(new Animated.Value(0)).current;
  const rippleScale = useRef(new Animated.Value(0.85)).current;
  const rippleOpacity = useRef(new Animated.Value(0.55)).current;
  const titleTranslateY = useRef(new Animated.Value(22)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const shimmerX = useRef(new Animated.Value(-160)).current;
  const minTimeElapsed = useRef(false);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 5,
        tension: 60,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.loop(
        Animated.timing(ringRotate, {
          toValue: 1,
          duration: 9000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ),
      Animated.loop(
        Animated.parallel([
          Animated.timing(rippleScale, {
            toValue: 1.55,
            duration: 1800,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(rippleOpacity, {
            toValue: 0,
            duration: 1800,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      ),
      Animated.sequence([
        Animated.delay(240),
        Animated.parallel([
          Animated.timing(titleOpacity, {
            toValue: 1,
            duration: 460,
            useNativeDriver: true,
          }),
          Animated.timing(titleTranslateY, {
            toValue: 0,
            duration: 460,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.loop(
        Animated.sequence([
          Animated.delay(450),
          Animated.timing(shimmerX, {
            toValue: 180,
            duration: 1100,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ),
    ]).start();

    const timer = setTimeout(() => {
      minTimeElapsed.current = true;
    }, 1350);

    return () => clearTimeout(timer);
  }, [
    logoOpacity,
    logoScale,
    ringRotate,
    rippleOpacity,
    rippleScale,
    shimmerX,
    titleOpacity,
    titleTranslateY,
  ]);

  useEffect(() => {
    if (!isReady) return;
    const waitMs = minTimeElapsed.current ? 0 : 1000;
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(containerScale, {
          toValue: 1.12,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => setHidden(true));
    }, waitMs);
    return () => clearTimeout(t);
  }, [containerOpacity, containerScale, isReady]);

  if (hidden) return null;

  const rotateInterpolate = ringRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        {
          backgroundColor: palette.primary,
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}
    >
      <View style={styles.bgThumbWrap}>
        <SacredMotifThumb motifId="ganesh" size={280} />
      </View>

      <View style={styles.center}>
        {/* Expanding Ripple Aura */}
        <Animated.View
          style={[
            styles.ripple,
            {
              borderColor: '#FEF3C7',
              opacity: rippleOpacity,
              transform: [{ scale: rippleScale }],
            },
          ]}
        />

        {/* Rotating Golden Mandala Ring */}
        <Animated.View
          style={[
            styles.rotatingRing,
            { transform: [{ rotate: rotateInterpolate }] },
          ]}
        >
          <Svg width={164} height={164} viewBox="0 0 164 164">
            <Circle
              cx="82"
              cy="82"
              r="76"
              stroke="#FDE68A"
              strokeWidth="1.6"
              strokeDasharray="6 6"
              fill="none"
            />
            <Circle
              cx="82"
              cy="82"
              r="68"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1"
              strokeDasharray="2 8"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Emblem Card */}
        <Animated.View
          style={[
            styles.logoCard,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Image
            source={require('../../../assets/icon.png')}
            style={styles.logo}
            resizeMode="cover"
          />
          <Animated.View
            style={[
              styles.shimmer,
              { transform: [{ translateX: shimmerX }, { rotate: '22deg' }] },
            ]}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: titleOpacity,
              transform: [{ translateY: titleTranslateY }],
            },
          ]}
        >
          <Text style={styles.hindiTitle}>॥ शुभ विवाह ॥</Text>
          <Text style={styles.title}>Vivah Manager</Text>
          <Text style={styles.subtitle}>Offline Family Wedding Planner</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bgThumbWrap: {
    position: 'absolute',
    opacity: 0.08,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ripple: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 2,
    top: -10,
  },
  rotatingRing: {
    position: 'absolute',
    top: -24,
    width: 164,
    height: 164,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCard: {
    width: 116,
    height: 116,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 2.5,
    borderColor: '#FDE68A',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  shimmer: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    width: 34,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  textBlock: {
    alignItems: 'center',
    marginTop: 28,
  },
  hindiTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FDE68A',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.84)',
    marginTop: 6,
  },
});
