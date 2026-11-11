import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { LogBox, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/src/components/Toast";
import { InteractionSounds } from "@/src/components/InteractionSounds";
import { AnalyticsObserver } from "@/src/components/AnalyticsObserver";
import { IncomingCallListener } from "@/src/components/IncomingCallListener";
import { AuthProvider } from "@/src/context/AuthContext";
import { ThemeProvider, useTheme } from "@/src/context/ThemeContext";
import { ProgressionProvider } from "@/src/context/ProgressionContext";
import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { syncPendingMutations } from "@/src/api/client";


// Disable logbox errors etc so that users can see the app
// and agent works as expected.
LogBox.ignoreAllLogs(true)

// Keep the native splash visible from cold start until icon fonts register.
// Required because @expo/vector-icons' componentDidMount fallback fires
// Font.loadAsync against a broken vendor path if any <Icon> mounts before
// the family is registered — which throws on Android Expo Go.
SplashScreen.preventAutoHideAsync();

function ThemedApp() {
  const { colors, isDark } = useTheme();
  useEffect(() => {
    void syncPendingMutations();
    const target = globalThis as typeof globalThis & { addEventListener?: (name: string, listener: () => void) => void; removeEventListener?: (name: string, listener: () => void) => void };
    const onOnline = () => { void syncPendingMutations(); };
    target.addEventListener?.("online", onOnline);
    return () => target.removeEventListener?.("online", onOnline);
  }, []);
  return (
    <View style={[styles.backdrop, { backgroundColor: colors.surfaceSecondary }]}> 
      <InteractionSounds />
      <IncomingCallListener />
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "transparent" },
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="open" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="panic" options={{ animation: "fade", gestureEnabled: false }} />
        <Stack.Screen name="craving" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="journal" />
        <Stack.Screen name="money" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="share" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="premium" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="fox" />
        <Stack.Screen name="marketplace" />
        <Stack.Screen name="selfies" />
        <Stack.Screen name="quit-plan" />
        <Stack.Screen name="games" />
        <Stack.Screen name="daily-checkin" />
        <Stack.Screen name="rewards" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="call/[id]" options={{ animation: "fade", gestureEnabled: false }} />
        <Stack.Screen name="group/[id]" />
        <Stack.Screen name="group-room/[id]" options={{ animation: "fade", gestureEnabled: false }} />
        <Stack.Screen name="admin" />
        <Stack.Screen name="blog/index" />
        <Stack.Screen name="guides/[slug]" />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, width: "100%", height: "100%", overflow: "hidden" },
});

export default function RootLayout() {
  const [iconsLoaded, iconsError] = useIconFonts();
  const [fontsLoaded, fontsError] = useFonts({
    Jakarta: require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
  });

  const loaded = iconsLoaded && fontsLoaded;
  const error = iconsError || fontsError;

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  // Expo Go may use the CDN workaround; production and web bundle Ionicons.
  // Fall through on error so a temporary font failure cannot wedge the app.
  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider>
            <AuthProvider>
              <ProgressionProvider>
                <AnalyticsObserver />
                <ToastProvider>
                  <ThemedApp />
                </ToastProvider>
              </ProgressionProvider>
            </AuthProvider>
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
