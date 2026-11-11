import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/src/context/ThemeContext";
import { supabase } from "@/src/lib/supabase";
import { fonts, spacing } from "@/src/theme";

export default function OAuthCallback() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const [message, setMessage] = useState("Finishing secure sign in...");

  useEffect(() => {
    let active = true;
    const complete = async () => {
      if (params.error_description) throw new Error(params.error_description);
      if (!params.code) throw new Error("The confirmation response did not contain an authorization code.");
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) throw error;
      if (active) router.replace("/open");
    };
    void complete().catch((error) => {
      if (active) setMessage(error instanceof Error ? error.message : "Account confirmation could not be completed.");
    });
    return () => { active = false; };
  }, [params.code, params.error_description, router]);

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceSecondary }]} testID="oauth-callback-screen">
      <ActivityIndicator color={colors.brand} size="large" />
      <Text style={[styles.message, { color: colors.onSurface }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xl },
  message: { maxWidth: 420, textAlign: "center", fontSize: 15, lineHeight: 22, fontFamily: fonts.regular },
});
