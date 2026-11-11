import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { Image } from "expo-image";

import { useTheme } from "@/src/context/ThemeContext";
import { MAX_GAME_SCORE, useProgression, validDailyDate, validRunId } from "@/src/context/ProgressionContext";
import { useAuth } from "@/src/context/AuthContext";
import { apiGet } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { fonts, radius, spacing } from "@/src/theme";
import { askPlayGuide, loadPlayGuideHistory } from "@/src/features/play/play-guide";
import { useFreemiumAccess } from "@/src/features/premium/entitlement";

type GameId = "run" | "crush";

type Game = {
  id: GameId;
  title: string;
  subtitle: string;
  duration: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  accent: string;
  tint: string;
  artPath: string;
};

const GAMES: Game[] = [
  {
    id: "run",
    title: "Breaksy Run",
    subtitle: "A little courage. A new personal best.",
    duration: "Endless",
    icon: "flash",
    accent: "#167C68",
    tint: "#DDF4EC",
    artPath: "run/preview.png",
  },
  {
    id: "crush",
    title: "Craving Crush",
    subtitle: "Small matches. Bright possibilities.",
    duration: "Level by level",
    icon: "diamond",
    accent: "#C8346E",
    tint: "#FFE6EF",
    artPath: "crush/preview.png",
  },
];

const REMOTE_GAME_ORIGIN = "https://breaksy-1.vercel.app";
const GAME_COMPLETE_EVENT = "breaksy:game-complete";

function gameAssetUrl(path: string) {
  const origin = Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : REMOTE_GAME_ORIGIN;
  return `${origin}/breaksy-games/${path}`;
}

type GameBridgeMessage = {
  type?: string;
  game?: string;
  score?: number;
  message?: string;
  runId?: string;
  level?: number;
  firstCompletion?: boolean;
  daily?: string | null;
};

function parseBridgeMessage(value: unknown): GameBridgeMessage | null {
  if (typeof value === "string") {
    if (value.length > 16384) return null;
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as GameBridgeMessage) : null;
}

function gameUrl(game: Game, streak: number, level: number, userId: string) {
  const origin = Platform.OS === "web" && typeof window !== "undefined" ? window.location.origin : REMOTE_GAME_ORIGIN;
  const params = new URLSearchParams({ days: String(streak), streak: String(streak), streakDays: String(streak), level: String(level), userId });
  return `${origin}/breaksy-games/${game.id}?${params.toString()}`;
}

function isSafeGameNavigation(url: string, expected: string) {
  if (url === "about:blank") return true;
  try {
    const candidate = new URL(url);
    const target = new URL(expected);
    const directory = target.pathname.replace(/\/index\.html$/, "");
    return candidate.origin === target.origin && [directory, `${directory}/`, `${directory}/index.html`].includes(candidate.pathname);
  } catch {
    return false;
  }
}

export default function GamesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isPhone = width <= 430;
  const isCompactPhone = width <= 360;
  const progression = useProgression();
  const { user } = useAuth();
  const access = useFreemiumAccess(user?.id || "local", user?.created_at);
  const toast = useToast();
  const [activeId, setActiveId] = useState<GameId | null>(null);
  const [playerKey, setPlayerKey] = useState(0);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [launch, setLaunch] = useState<{ url: string; userId: string } | null>(null);
  const [dashboard, setDashboard] = useState<{ userId: string; streakStart: string | null } | null>(null);
  const [guidePrompt, setGuidePrompt] = useState("");
  const [guideResponse, setGuideResponse] = useState("");
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideError, setGuideError] = useState("");
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const currentRunRef = useRef<string | null>(null);
  const runContextRef = useRef<{ level?: number; daily: string | null }>({ daily: null });
  const completedRunsRef = useRef(new Set<string>());
  const activeGame = useMemo(() => GAMES.find((game) => game.id === activeId), [activeId]);
  const launchUserId = user?.id || "guest";
  const isTabRoute = pathname === "/play";

  useFocusEffect(useCallback(() => () => {
    currentRunRef.current = null;
    setActiveId(null);
    setLaunch(null);
    setPlayerLoading(false);
  }, []));

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    if (user?.id) void apiGet("/dashboard").then((data) => {
      if (!cancelled) setDashboard({ userId: user.id, streakStart: data.streak_start ?? null });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [user?.id]));

  useEffect(() => {
    setActiveId(null);
    setLaunch(null);
    currentRunRef.current = null;
    completedRunsRef.current.clear();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    void loadPlayGuideHistory(user.id).then((items) => setGuideResponse(items.at(-1)?.response ?? ""));
  }, [user?.id]);

  const streakStart = dashboard?.userId === user?.id ? dashboard?.streakStart : user?.streak_start;
  const startedAt = streakStart ? new Date(streakStart).getTime() : NaN;
  const streakDays = Number.isFinite(startedAt) ? Math.max(0, Math.floor((Date.now() - startedAt) / 86400000)) : 0;

  const handleBridgeMessage = useCallback((message: GameBridgeMessage | null) => {
    if (!message?.type || !activeId || message.game !== activeId || launch?.userId !== launchUserId) return;
    if (message.type === "breaksy:game-exit") {
      currentRunRef.current = null;
      runContextRef.current = { daily: null };
      setActiveId(null);
      setLaunch(null);
      setPlayerLoading(false);
      setPlayerError(null);
      return;
    }
    if (message.type === "breaksy:game-ready") {
      setPlayerLoading(false);
      setPlayerError(null);
      return;
    }
    if (message.type === "breaksy:game-start") {
      if (!validRunId(message.runId)) return;
      const daily = message.daily ?? null;
      if (daily !== null && (activeId !== "crush" || !validDailyDate(daily) || daily !== new Date().toISOString().slice(0, 10))) return;
      if (activeId === "crush" && (!Number.isInteger(message.level) || message.level! < 1 || message.level! > 10000)) return;
      if (activeId === "crush" && !access.hasAccess && message.level! > 2) {
        setActiveId(null);
        setLaunch(null);
        setPlayerLoading(false);
        router.push("/premium");
        return;
      }
      currentRunRef.current = message.runId;
      runContextRef.current = { level: message.level, daily };
      setPlayerLoading(false);
      setPlayerError(null);
      return;
    }
    if (message.type === "breaksy:game-error") {
      setPlayerLoading(false);
      setPlayerError(typeof message.message === "string" ? message.message.slice(0, 200) : "The game could not start.");
      return;
    }
    if (message.type === GAME_COMPLETE_EVENT) {
      if (!validRunId(message.runId) || message.runId !== currentRunRef.current || completedRunsRef.current.has(`${activeId}:${message.runId}`)) return;
      if (typeof message.score !== "number" || !Number.isFinite(message.score) || message.score < 0 || message.score > MAX_GAME_SCORE) return;
      if (activeId === "crush" && (!Number.isInteger(message.level) || message.level! < 1 || message.level! > 10000 || typeof message.firstCompletion !== "boolean")) return;
      if (activeId === "crush" && !access.hasAccess && message.level! > 2) return;
      const daily = message.daily ?? null;
      if (daily !== runContextRef.current.daily || (activeId === "crush" && message.level !== runContextRef.current.level)) return;
      if (daily !== null && (!validDailyDate(daily) || daily !== new Date().toISOString().slice(0, 10))) return;
      completedRunsRef.current.add(`${activeId}:${message.runId}`);
      currentRunRef.current = null;
      const reward = progression.recordGame(activeId, message.score, message.runId, { level: message.level, firstCompletion: message.firstCompletion, daily });
      if (reward) toast.show(reward.xp > 0
        ? `${daily ? "Daily challenge complete" : activeId === "crush" ? "New level cleared" : "Run saved"}: +${reward.xp} XP and +${reward.coins} coins`
        : `${daily ? "Daily challenge replay" : "Level replay"} complete. High score saved.`, "success");
    }
  }, [access.hasAccess, activeId, launch?.userId, launchUserId, progression, router, toast]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onMessage = (event: MessageEvent) => {
      if (!launch || event.origin !== new URL(launch.url).origin || event.source !== frameRef.current?.contentWindow) return;
      handleBridgeMessage(parseBridgeMessage(event.data));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [handleBridgeMessage, launch]);

  const launchGame = useCallback((id: GameId) => {
    const game = GAMES.find((item) => item.id === id)!;
    const url = gameUrl(game, streakDays, progression.level, launchUserId);
    currentRunRef.current = null;
    runContextRef.current = { daily: null };
    setPlayerError(null);
    setPlayerLoading(true);
    setLaunch({ url, userId: launchUserId });
    setActiveId(id);
  }, [launchUserId, progression.level, streakDays]);

  const retryGame = () => {
    currentRunRef.current = null;
    setPlayerError(null);
    setPlayerLoading(true);
    setPlayerKey((current) => current + 1);
  };

  const askGuide = async () => {
    if (guideLoading) return;
    if (!user?.id) {
      setGuideError("Sign in to use the adaptive play guide and keep its suggestions with your journey.");
      return;
    }
    setGuideLoading(true);
    setGuideError("");
    try {
      setGuideResponse(await askPlayGuide({
        userId: user.id,
        prompt: guidePrompt,
        streakDays,
        level: progression.level,
        runBest: progression.gameHighScores.run ?? 0,
        crushBest: progression.gameHighScores.crush ?? 0,
      }));
      setGuidePrompt("");
    } catch (error) {
      setGuideError(error instanceof Error ? error.message : "The play guide could not respond.");
    } finally {
      setGuideLoading(false);
    }
  };

  if (activeGame && launch && launch.userId === launchUserId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]}> 
        <View style={[styles.playerHeader, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.card, borderColor: colors.border }]}> 
          <Pressable
            accessibilityLabel="Back to games"
            accessibilityRole="button"
            onPress={() => setActiveId(null)}
            style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.surfaceTertiary }, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
          </Pressable>
          <View style={styles.playerTitleWrap}>
            <Text style={[styles.playerTitle, { color: colors.onSurface }]}>{activeGame.title}</Text>
            <Text style={[styles.playerMeta, { color: colors.muted }]}>A little play. A fresh perspective.</Text>
          </View>
          <View style={[styles.livePill, { backgroundColor: activeGame.tint }]}>
            <View style={[styles.liveDot, { backgroundColor: activeGame.accent }]} />
            <Text style={[styles.liveText, { color: activeGame.accent }]}>PLAY</Text>
          </View>
        </View>

        {Platform.OS === "web" ? (
          <View style={[styles.frameWrap, isTabRoute && styles.frameWrapTab]}>
            {React.createElement("iframe", {
              key: `${activeGame.id}-${playerKey}`,
              ref: frameRef,
              src: launch.url,
              title: activeGame.title,
              allow: "autoplay; fullscreen",
              referrerPolicy: "no-referrer",
              onLoad: () => setPlayerLoading(false),
              style: { width: "100%", height: "100%", border: 0, display: "block" },
            })}
          </View>
        ) : (
          <View style={[styles.frameWrap, isTabRoute && styles.frameWrapTab]}>
            <WebView
              key={`${activeGame.id}-${playerKey}`}
              source={{ uri: launch.url }}
              originWhitelist={["https://*"]}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              setSupportMultipleWindows={false}
              bounces={false}
              overScrollMode="never"
              onLoadStart={() => setPlayerLoading(true)}
              onLoadEnd={() => setPlayerLoading(false)}
              onError={(event) => {
                setPlayerLoading(false);
                setPlayerError(event.nativeEvent.description || "The game could not load.");
              }}
              onHttpError={(event) => {
                if (event.nativeEvent.statusCode >= 400) {
                  setPlayerLoading(false);
                  setPlayerError("The game service is temporarily unavailable.");
                }
              }}
              onMessage={(event) => {
                if (isSafeGameNavigation(event.nativeEvent.url, launch.url)) handleBridgeMessage(parseBridgeMessage(event.nativeEvent.data));
              }}
              onShouldStartLoadWithRequest={({ url }) => isSafeGameNavigation(url, launch.url)}
              style={styles.webView}
            />
          </View>
        )}

        {playerLoading && !playerError ? (
          <View style={[styles.playerOverlay, isTabRoute && styles.playerOverlayTab, { backgroundColor: colors.surfaceSecondary }]} pointerEvents="none">
            <ActivityIndicator size="large" color={activeGame.accent} />
            <Text style={[styles.loadingTitle, { color: colors.onSurface }]}>Building your world</Text>
            <Text style={[styles.loadingText, { color: colors.muted }]}>One calm breath, then play.</Text>
          </View>
        ) : null}

        {playerError ? (
          <View style={[styles.playerOverlay, isTabRoute && styles.playerOverlayTab, { backgroundColor: colors.surfaceSecondary }]}> 
            <View style={[styles.errorIcon, { backgroundColor: activeGame.tint }]}> 
              <Ionicons name="cloud-offline-outline" size={30} color={activeGame.accent} />
            </View>
            <Text style={[styles.loadingTitle, { color: colors.onSurface }]}>Let&apos;s try that again</Text>
            <Text style={[styles.loadingText, { color: colors.muted }]}>{playerError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry game"
              onPress={retryGame}
              style={({ pressed }) => [styles.retryButton, { backgroundColor: activeGame.accent }, pressed && styles.pressed]}
            >
              <Ionicons name="refresh" size={18} color="#FFFFFF" />
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surfaceSecondary }]} testID="games-hub">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, isPhone && styles.contentPhone, { paddingTop: insets.top + spacing.md }]}
      >
        <View style={[styles.topBar, isPhone && styles.topBarPhone]}>
          {isTabRoute ? <View style={styles.iconButtonSpacer} /> : (
            <Pressable
              accessibilityLabel="Go back"
              accessibilityRole="button"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card, borderColor: colors.border }, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onSurface} />
            </Pressable>
          )}
          <View style={[styles.streakPill, { backgroundColor: colors.card, borderColor: colors.border }]}> 
            <Ionicons name="flame" size={16} color={colors.streak} />
            <Text style={[styles.streakText, { color: colors.onSurfaceSecondary }]}>{streakDays} DAY STREAK</Text>
          </View>
        </View>

        <View style={[styles.hero, isPhone && styles.heroPhone]}>
          <Text style={[styles.eyebrow, { color: colors.brand }]}>YOUR NEXT LITTLE WIN</Text>
          <Text style={[styles.title, { color: colors.onSurface }]}>Breaksy Arcade</Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceSecondary }]}>Level {progression.level}  ·  {progression.coins} coins  ·  {progression.xp} XP</Text>
        </View>
        {!access.loading && !access.isPremium && access.day === 3 ? <Text style={[styles.guideText, { color: colors.onSurface }]}>Day 3 of your free week. Keep playing; higher Craving Crush levels are included through day 7.</Text> : null}
        {!access.loading && !access.isPremium && access.day === 6 ? <Text style={[styles.guideText, { color: colors.onSurface }]}>Day 6 of your free week. After day 7, Craving Crush levels 1-2 stay free; level 3+ needs Premium.</Text> : null}

        <View style={[styles.guideCard, isCompactPhone && styles.guideCardCompact, { backgroundColor: colors.card, borderColor: colors.border }]} testID="play-ai-guide">
          <View style={[styles.guideIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="sparkles" size={22} color={colors.brand} /></View>
          <View style={styles.guideCopy}>
            <Text style={[styles.guideTitle, { color: colors.onSurface }]}>Adaptive play guide</Text>
            <Text style={[styles.guideText, { color: colors.muted }]}>{guideResponse || "Tell the guide how this moment feels. It will suggest a short, useful play reset using your current progress."}</Text>
            {!!guideError && <Text style={[styles.guideError, { color: colors.error }]} accessibilityRole="alert">{guideError}</Text>}
            <View style={styles.guideComposer}>
              <TextInput
                value={guidePrompt}
                onChangeText={setGuidePrompt}
                placeholder="I feel restless and need a quick reset..."
                placeholderTextColor={colors.muted}
                style={[styles.guideInput, { color: colors.onSurface, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
                maxLength={240}
                testID="play-ai-input"
                onSubmitEditing={askGuide}
              />
              <Pressable testID="play-ai-submit" accessibilityRole="button" accessibilityLabel="Ask the adaptive play guide" disabled={!guidePrompt.trim() || guideLoading} onPress={askGuide} style={[styles.guideButton, { backgroundColor: guidePrompt.trim() ? colors.brand : colors.surfaceTertiary }]}>
                {guideLoading ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={19} color={guidePrompt.trim() ? "#fff" : colors.muted} />}
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.grid}>
          {GAMES.map((game) => {
            const content = (
              <>
              <View style={[styles.cardArt, isPhone && styles.cardArtPhone, { backgroundColor: game.tint }]}>
                <Image source={{ uri: gameAssetUrl(game.artPath) }} style={styles.cardArtImage} contentFit="cover" contentPosition={{ top: "55%", left: "50%" }} transition={220} />
                <View style={[styles.cardIcon, { backgroundColor: game.accent }]}> 
                  <Ionicons name={game.icon} size={26} color="#FFFFFF" />
                </View>
              </View>
              <View style={[styles.cardBody, isPhone && styles.cardBodyPhone]}>
                <View style={styles.cardTitleRow}>
                  <Text style={[styles.cardTitle, { color: colors.onSurface }]}>{game.title}</Text>
                  <Ionicons name="arrow-forward-circle" size={24} color={game.accent} />
                </View>
                <Text style={[styles.cardSubtitle, { color: colors.muted }]}>{game.subtitle}</Text>
                <View style={styles.metaRow}>
                  <Ionicons name="trophy-outline" size={14} color={game.accent} />
                  <Text style={[styles.metaText, { color: colors.muted }]}>{game.duration}</Text>
                  <View style={[styles.metaDot, { backgroundColor: colors.border }]} />
                  <Text style={[styles.metaText, { color: colors.muted }]}>Best {progression.gameHighScores[game.id] ?? 0}</Text>
                </View>
              </View>
              </>
            );
            return (
              <Pressable
                key={game.id}
                disabled={access.loading}
                accessibilityHint={`Starts a ${game.duration} game`}
                accessibilityLabel={`${game.title}. ${game.subtitle}`}
                accessibilityRole="button"
                onPress={() => launchGame(game.id)}
                style={({ pressed }) => [
                  styles.gameCard,
                  isPhone && styles.gameCardPhone,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  pressed && styles.cardPressed,
                ]}
                testID={`game-${game.id}`}
              >
                {content}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.footerNote}>
          <Ionicons name="heart-outline" size={19} color={colors.brand} />
          <Text style={[styles.footerText, { color: colors.onSurfaceSecondary }]}>A fresh start is always a win.</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: "100%", maxWidth: 980, alignSelf: "center", paddingHorizontal: spacing.lg, paddingBottom: 80 },
  contentPhone: { paddingHorizontal: spacing.md, paddingBottom: 128 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xl },
  topBarPhone: { marginBottom: spacing.lg },
  iconButton: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  iconButtonSpacer: { width: 44, height: 44 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  streakPill: { height: 38, borderRadius: 999, paddingHorizontal: spacing.md, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  streakText: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800", letterSpacing: 0 },
  hero: { alignItems: "center", paddingHorizontal: spacing.md, marginBottom: spacing.xxl },
  heroPhone: { paddingHorizontal: 0, marginBottom: spacing.xl },
  heroIcon: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  eyebrow: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "800", letterSpacing: 0, marginBottom: spacing.sm },
  title: { fontFamily: fonts.regular, fontSize: 34, lineHeight: 40, fontWeight: "900", textAlign: "center", letterSpacing: 0 },
  subtitle: { fontFamily: fonts.regular, maxWidth: 520, textAlign: "center", fontSize: 14, lineHeight: 20, marginTop: spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
  guideCard: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, marginBottom: spacing.xl },
  guideCardCompact: { flexDirection: "column", alignItems: "flex-start" },
  guideIcon: { width: 46, height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  guideCopy: { flex: 1, minWidth: 0 },
  guideTitle: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, fontWeight: "800" },
  guideText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginTop: spacing.xs },
  guideError: { fontFamily: fonts.regular, fontSize: 12, marginTop: spacing.xs },
  guideComposer: { flexDirection: "row", gap: spacing.sm, alignItems: "center", marginTop: spacing.md },
  guideInput: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  guideButton: { width: 46, height: 46, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  gameCard: { flexGrow: 1, flexShrink: 1, flexBasis: 360, minWidth: 0, borderWidth: 1, borderRadius: 8, overflow: "hidden", boxShadow: "0 10px 26px rgba(19,35,31,0.08)" },
  gameCardPhone: { width: "100%", flexBasis: "100%", flexGrow: 0 },
  cardPressed: { opacity: 0.92, transform: [{ translateY: 2 }] },
  cardArt: { height: 230, overflow: "hidden", alignItems: "flex-start", justifyContent: "flex-end", padding: 16 },
  cardArtPhone: { height: 180 },
  cardArtImage: { ...StyleSheet.absoluteFillObject },
  cardArtShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(8,20,18,0.16)" },
  orbit: { position: "absolute", borderWidth: 1 },
  orbitLarge: { width: 220, height: 90, borderRadius: 110, transform: [{ rotate: "-10deg" }] },
  orbitSmall: { width: 150, height: 150, borderRadius: 75 },
  cardIcon: { width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center", boxShadow: "0 8px 18px rgba(19,35,31,0.18)" },
  artDot: { width: 10, height: 10, borderRadius: 5, position: "absolute", top: 34, right: 62 },
  number: { position: "absolute", left: 14, bottom: -17, fontFamily: fonts.regular, fontSize: 72, fontWeight: "900" },
  cardBody: { padding: spacing.lg },
  cardBodyPhone: { paddingVertical: spacing.lg, paddingHorizontal: spacing.md },
  cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  cardTitle: { flex: 1, fontFamily: fonts.regular, fontSize: 20, lineHeight: 26, fontWeight: "800" },
  cardSubtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginTop: spacing.xs },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: spacing.md },
  metaText: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "600" },
  metaDot: { width: 3, height: 3, borderRadius: 2, marginHorizontal: 3 },
  footerNote: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.lg, marginTop: spacing.md },
  footerText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  playerHeader: { minHeight: 70, paddingHorizontal: spacing.md, paddingBottom: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: 1 },
  playerTitleWrap: { flex: 1 },
  playerTitle: { fontFamily: fonts.regular, fontSize: 16, fontWeight: "800" },
  playerMeta: { fontFamily: fonts.regular, fontSize: 11, marginTop: 2 },
  livePill: { height: 30, borderRadius: 999, flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontFamily: fonts.regular, fontSize: 10, fontWeight: "900" },
  frameWrap: { flex: 1, minHeight: 420, backgroundColor: "#0E1718" },
  frameWrapTab: { marginBottom: 80 },
  webView: { flex: 1, backgroundColor: "#0E1718" },
  playerOverlay: { ...StyleSheet.absoluteFillObject, top: 70, alignItems: "center", justifyContent: "center", padding: spacing.xxl },
  playerOverlayTab: { bottom: 80 },
  loadingTitle: { fontFamily: fonts.regular, fontSize: 21, fontWeight: "800", marginTop: spacing.lg, textAlign: "center" },
  loadingText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, marginTop: spacing.xs, textAlign: "center", maxWidth: 300 },
  errorIcon: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center" },
  retryButton: { height: 48, borderRadius: radius.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, paddingHorizontal: spacing.xl, marginTop: spacing.lg },
  retryText: { color: "#FFFFFF", fontFamily: fonts.regular, fontSize: 15, fontWeight: "800" },
});
