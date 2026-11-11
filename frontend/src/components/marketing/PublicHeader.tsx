import { Link } from "expo-router";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

export function PublicHeader({ inverted = false }: { inverted?: boolean }) {
  const foreground = inverted ? "#FFFFFF" : "#13231F";
  return (
    <View style={styles.header}>
      <Link href="/" asChild>
        <Pressable style={styles.brand} accessibilityRole="link" accessibilityLabel="Breaksy home">
          <Image source={require("../../../assets/images/icon.png")} style={styles.mark} accessibilityLabel="Breaksy logo" />
          <Text style={[styles.brandText, { color: foreground }]}>Breaksy</Text>
        </Pressable>
      </Link>
      <View style={styles.links}>
        <Link href="/blog" style={[styles.link, { color: foreground }]}>Journal</Link>
        <Link href="/auth" asChild><Pressable style={StyleSheet.flatten([styles.appButton, inverted && styles.appButtonLight])}><Text style={[styles.appButtonText, inverted && { color: "#14342B" }]}>Open app</Text></Pressable></Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: 24, paddingVertical: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", zIndex: 5 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: { width: 38, height: 38, borderRadius: 12 },
  brandText: { fontSize: 23, fontWeight: "800", letterSpacing: 0 },
  links: { flexDirection: "row", alignItems: "center", gap: 18 },
  link: { fontSize: 15, fontWeight: "700" },
  appButton: { minHeight: 42, paddingHorizontal: 18, borderRadius: 14, backgroundColor: "#173F35", alignItems: "center", justifyContent: "center" },
  appButtonLight: { backgroundColor: "#FFFFFF" },
  appButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
