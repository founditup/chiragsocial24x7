import { Redirect } from "expo-router";
import { ActivityIndicator, Platform, View } from "react-native";

import { LandingPage } from "@/src/components/marketing/LandingPage";
import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";

export default function Index() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }} testID="app-loading">
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (Platform.OS === "web" && !user) return <LandingPage />;
  if (!user) return <Redirect href="/auth" />;
  if (!user.onboarded) return <Redirect href="/onboarding" />;
  return <Redirect href="/(tabs)" />;
}
