import React from "react";
import { ImageBackground, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { useTheme } from "@/src/context/ThemeContext";
import { radius } from "@/src/theme";

type Variant = "recovery" | "calm" | "community";
const images = {
  recovery: require("../../../assets/images/illustrations/recovery-buddies.jpg"),
  calm: require("../../../assets/images/illustrations/calm-coach.jpg"),
  community: require("../../../assets/images/illustrations/friends-community.jpg"),
};

export function IllustrationStrip({ variant = "recovery", height = 118, style }: { variant?: Variant; height?: number; style?: ViewStyle }) {
  const { isDark } = useTheme();
  return (
    <Animated.View entering={FadeInDown.duration(420).springify()} style={style}>
      <ImageBackground source={images[variant]} resizeMode="cover" imageStyle={styles.image} style={[styles.root, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? "rgba(6,12,15,0.30)" : "rgba(255,255,255,0.06)" }]} />
      </ImageBackground>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", overflow: "hidden", borderRadius: radius.lg, borderWidth: 1, borderBottomWidth: 4, borderColor: "rgba(255,255,255,0.92)", boxShadow: "0 10px 22px rgba(15,23,42,0.13)", elevation: 4 },
  image: { borderRadius: radius.lg },
});
