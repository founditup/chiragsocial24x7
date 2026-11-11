import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { useTheme } from "@/src/context/ThemeContext";
import { radius } from "@/src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

export function TabIcon3D({ active, inactive, focused, color }: { active: IconName; inactive: IconName; focused: boolean; color: string }) {
  const { colors } = useTheme();
  const lift = useSharedValue(focused ? -2 : 0);
  const scale = useSharedValue(focused ? 1 : 0.94);

  useEffect(() => {
    lift.value = withSpring(focused ? -2 : 0, { damping: 14, stiffness: 230 });
    scale.value = withSpring(focused ? 1 : 0.94, { damping: 14, stiffness: 230 });
  }, [focused, lift, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }, { scale: scale.value }] }));

  return (
    <Animated.View style={[styles.well, { backgroundColor: focused ? colors.surfaceTertiary : "transparent", borderColor: focused ? colors.border : "transparent" }, focused && styles.active, animatedStyle]}>
      <Ionicons name={focused ? active : inactive} size={22} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  well: { width: 38, height: 36, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  active: { borderBottomWidth: 4, boxShadow: "0 7px 12px rgba(15,23,42,0.14)", elevation: 5 },
});
