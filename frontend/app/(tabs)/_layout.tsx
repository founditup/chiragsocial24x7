import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import React from "react";
import { Platform, StyleSheet } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { TabIcon3D } from "@/src/components/ui/TabIcon3D";
import { fonts } from "@/src/theme";

export default function TabsLayout() {
  const { colors, isDark } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        tabBarActiveBackgroundColor: "transparent",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          position: "absolute",
          left: 12,
          right: 12,
          bottom: 8,
          height: 72,
          borderWidth: 1,
          borderTopColor: colors.border,
          borderColor: colors.border,
          borderRadius: 20,
          backgroundColor: Platform.OS === "ios" ? "transparent" : colors.tabBar,
          boxShadow: "0 12px 32px rgba(19,35,31,0.14)",
          elevation: 7,
          overflow: "hidden",
        },
        tabBarItemStyle: { paddingVertical: 5, marginHorizontal: 2, borderRadius: 12 },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "800", fontFamily: fonts.regular },
        tabBarBackground: () =>
          Platform.OS === "ios" ? (
            <BlurView intensity={92} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          ) : null,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarButtonTestID: "tab-home",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="home" inactive="home-outline" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="journey"
        options={{
          title: "Journey",
          tabBarButtonTestID: "tab-journey",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="leaf" inactive="leaf-outline" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="play"
        options={{
          title: "Play",
          tabBarButtonTestID: "tab-play",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="game-controller" inactive="game-controller-outline" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="coach"
        options={{
          title: "Coach",
          tabBarButtonTestID: "tab-coach",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="chatbubble-ellipses" inactive="chatbubble-ellipses-outline" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="social"
        options={{
          title: "Friends",
          tabBarButtonTestID: "tab-social",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="people" inactive="people-outline" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarButtonTestID: "tab-profile",
          tabBarIcon: ({ color, focused }) => <TabIcon3D active="person" inactive="person-outline" focused={focused} color={color} />,
        }}
      />
    </Tabs>
  );
}
