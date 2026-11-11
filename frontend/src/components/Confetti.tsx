import React, { useEffect, useMemo } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

const COLORS = ["#22C55E", "#38BDF8", "#F97316", "#FACC15", "#F472B6", "#A78BFA"];
const { height: SCREEN_H, width: SCREEN_W } = Dimensions.get("window");

type PieceSpec = { left: number; delay: number; color: string; size: number; duration: number; spin: number };

function Piece({ spec }: { spec: PieceSpec }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(spec.delay, withTiming(1, { duration: spec.duration, easing: Easing.in(Easing.quad) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: -40 + progress.value * (SCREEN_H + 80) },
      { rotate: `${progress.value * spec.spin}deg` },
    ],
    opacity: progress.value < 0.9 ? 1 : (1 - progress.value) * 10,
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        style,
        { left: spec.left, backgroundColor: spec.color, width: spec.size, height: spec.size * 1.6, borderRadius: 2 },
      ]}
    />
  );
}

export default function Confetti({ count = 30 }: { count?: number }) {
  const pieces = useMemo<PieceSpec[]>(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * SCREEN_W,
        delay: Math.random() * 500,
        color: COLORS[i % COLORS.length],
        size: 7 + Math.random() * 7,
        duration: 2000 + Math.random() * 1200,
        spin: 360 + Math.random() * 720,
      })),
    [count],
  );

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]} testID="confetti-overlay">
      {pieces.map((p, i) => (
        <Piece key={i} spec={p} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: "absolute", top: -50 },
});
