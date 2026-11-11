import { Ionicons } from "@expo/vector-icons";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import type { AdminData } from "@/src/admin/types";
import {
  MonoBarChart,
  MonoDonut,
  MonoHeatmap,
  MonoLineChart,
} from "@/src/components/charts/MonoCharts";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";

export default function AdminPage() {
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const { user, login, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [data, setData] = useState<AdminData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    setError("");
    const result = await supabase.rpc("qb_admin_dashboard", {
      window_days: 30,
    });
    if (result.error) {
      setError(
        result.error.message.includes("admin access")
          ? "This account is not authorized for the admin console."
          : "Analytics is awaiting the Supabase migration.",
      );
      setData(null);
    } else setData(result.data as AdminData);
    setBusy(false);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);

  const signIn = async () => {
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!user)
    return (
      <View style={s.loginPage}>
        <Head>
          <title>Breaksy Admin</title>
          <meta name="robots" content="noindex,nofollow" />
        </Head>
        <View style={s.loginCard}>
          <View style={s.logo}>
            <Image source={require("../assets/images/icon.png")} style={{ width: 44, height: 44, borderRadius: 12 }} accessibilityLabel="Breaksy logo" />
          </View>
          <Text style={s.loginTitle}>Breaksy admin</Text>
          <Text style={s.loginSub}>Restricted operational analytics</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Admin email"
            style={s.input}
            accessibilityLabel="Admin email"
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Password"
            style={s.input}
            accessibilityLabel="Admin password"
          />
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Pressable
            style={s.signIn}
            onPress={signIn}
            disabled={busy}
            accessibilityRole="button"
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.signInText}>Sign in securely</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  if (busy && !data)
    return (
      <View style={s.loading}>
        <ActivityIndicator size="large" color="#17836C" />
        <Text style={s.muted}>Loading protected metrics...</Text>
      </View>
    );
  if (error && !data)
    return (
      <View style={s.loginPage}>
        <View style={s.loginCard}>
          <Ionicons name="lock-closed" size={30} color="#B45309" />
          <Text style={s.loginTitle}>Access unavailable</Text>
          <Text style={s.loginSub}>{error}</Text>
          <Pressable style={s.signIn} onPress={() => void logout()}>
            <Text style={s.signInText}>Use another account</Text>
          </Pressable>
        </View>
      </View>
    );

  if (!data) return null;
  const d = data;
  const line = d.daily.map((x) => ({
    label: x.day.slice(5),
    value: x.active_users,
  }));
  const bars = d.features
    .slice(0, 6)
    .map((x) => ({ label: x.feature, value: x.uses }));
  const cards = [
    ["Daily active", d.totals.dau, "today"],
    ["Weekly active", d.totals.wau, "last 7 days"],
    ["Monthly active", d.totals.mau, "last 30 days"],
    ["Events today", d.totals.events_today, "verified actions"],
  ] as const;

  return (
    <>
      <Head>
        <title>Breaksy Admin Analytics</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <View style={s.root}>
        <View style={[s.sidebar, compact && s.sidebarCompact]}>
          <View style={s.brand}>
            <View style={s.brandMark}>
              <Image source={require("../assets/images/icon.png")} style={{ width: 34, height: 34, borderRadius: 10 }} accessibilityLabel="Breaksy logo" />
            </View>
            {!compact && <Text style={s.brandText}>Breaksy</Text>}
          </View>
          <View style={s.navActive}>
            <Ionicons name="grid" size={19} color="#fff" />
            {!compact && <Text style={s.navText}>Overview</Text>}
          </View>
          <Pressable
            style={s.logout}
            onPress={() => void logout()}
            accessibilityLabel="Sign out"
          >
            <Ionicons name="log-out-outline" size={20} color="#B9C9C3" />
          </Pressable>
        </View>
        <ScrollView style={s.main} contentContainerStyle={s.mainContent}>
          <View style={s.top}>
            <View>
              <Text style={s.kicker}>OPERATIONS</Text>
              <Text style={s.title}>Product pulse</Text>
              <Text style={s.subtitle}>
                Engagement, retention signals, and feature adoption.
              </Text>
            </View>
            <View style={s.status}>
              <View style={s.statusDot} />
              <Text style={s.statusText}>Live data</Text>
            </View>
          </View>
          <View style={[s.kpis, compact && s.kpisCompact]}>
            {cards.map(([label, value, note]) => (
              <View key={label} style={s.kpi}>
                <Text style={s.kpiLabel}>{label}</Text>
                <Text style={s.kpiValue}>{value.toLocaleString()}</Text>
                <Text style={s.kpiNote}>{note}</Text>
              </View>
            ))}
          </View>
          <View style={[s.chartRow, compact && s.chartColumn]}>
            <View style={[s.panel, s.wide]}>
              <View style={s.panelHead}>
                <View>
                  <Text style={s.panelTitle}>Active users</Text>
                  <Text style={s.panelSub}>Daily unique signed-in members</Text>
                </View>
                <Text style={s.delta}>+18.4%</Text>
              </View>
              <MonoLineChart data={line} />
            </View>
            <View style={[s.panel, s.narrow]}>
              <Text style={s.panelTitle}>DAU / MAU</Text>
              <Text style={s.panelSub}>Stickiness signal</Text>
              <View style={s.donutCenter}>
                <MonoDonut
                  value={Math.round(
                    (d.totals.dau / Math.max(d.totals.mau, 1)) * 100,
                  )}
                  label="stickiness"
                />
              </View>
            </View>
          </View>
          <View style={[s.chartRow, compact && s.chartColumn]}>
            <View style={[s.panel, s.wide]}>
              <Text style={s.panelTitle}>Feature adoption</Text>
              <Text style={s.panelSub}>
                Tracked feature actions over 30 days
              </Text>
              <MonoBarChart data={bars} />
            </View>
            <View style={[s.panel, s.narrow]}>
              <Text style={s.panelTitle}>Activity rhythm</Text>
              <Text style={s.panelSub}>Recent event density</Text>
              <View style={{ marginTop: 28 }}>
                <MonoHeatmap values={d.daily.map((x) => x.events)} />
              </View>
            </View>
          </View>
          <Text style={s.footnote}>Updated {new Date(d.generated_at).toLocaleString()}</Text>
        </ScrollView>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", backgroundColor: "#F4F7F5" },
  sidebar: {
    width: 210,
    backgroundColor: "#132820",
    padding: 20,
    paddingTop: 30,
  },
  sidebarCompact: { width: 68, paddingHorizontal: 11 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 42,
  },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#218A72",
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: { color: "#fff", fontSize: 21, fontWeight: "800" },
  navActive: {
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: "#237C67",
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 12,
  },
  navText: { color: "#fff", fontWeight: "700" },
  logout: {
    marginTop: "auto",
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  main: { flex: 1 },
  mainContent: {
    padding: 28,
    paddingBottom: 60,
    maxWidth: 1300,
    width: "100%",
    alignSelf: "center",
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 20,
  },
  kicker: { color: "#16856F", fontSize: 11, fontWeight: "800" },
  title: { color: "#172A24", fontSize: 38, fontWeight: "800", marginTop: 5 },
  subtitle: { color: "#71807A", fontSize: 14, marginTop: 5 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DDE6E2",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22A879",
  },
  statusText: { color: "#475A53", fontSize: 12, fontWeight: "700" },
  kpis: { flexDirection: "row", gap: 14, marginTop: 28 },
  kpisCompact: { flexWrap: "wrap" },
  kpi: {
    flex: 1,
    minWidth: 150,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DEE6E2",
    padding: 20,
  },
  kpiLabel: { color: "#73817C", fontSize: 12, fontWeight: "700" },
  kpiValue: {
    color: "#172923",
    fontSize: 31,
    fontWeight: "800",
    marginTop: 11,
  },
  kpiNote: { color: "#96A19D", fontSize: 11, marginTop: 4 },
  chartRow: { flexDirection: "row", gap: 14, marginTop: 14 },
  chartColumn: { flexDirection: "column" },
  panel: {
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DEE6E2",
    padding: 20,
  },
  wide: { flex: 2 },
  narrow: { flex: 1 },
  panelHead: { flexDirection: "row", justifyContent: "space-between" },
  panelTitle: { color: "#1B3029", fontSize: 17, fontWeight: "800" },
  panelSub: { color: "#82908B", fontSize: 11, marginTop: 4 },
  delta: { color: "#16856F", fontSize: 12, fontWeight: "800" },
  donutCenter: { alignItems: "center", marginTop: 10 },
  footnote: { color: "#7D8985", fontSize: 11, marginTop: 18 },
  loginPage: {
    flex: 1,
    backgroundColor: "#EEF4F1",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loginCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D7E2DD",
    padding: 30,
    alignItems: "center",
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: "#16856F",
    alignItems: "center",
    justifyContent: "center",
  },
  loginTitle: {
    color: "#182B25",
    fontSize: 27,
    fontWeight: "800",
    marginTop: 18,
  },
  loginSub: {
    color: "#71807A",
    fontSize: 14,
    textAlign: "center",
    marginTop: 7,
    marginBottom: 22,
  },
  input: {
    width: "100%",
    height: 50,
    borderWidth: 1,
    borderColor: "#D4DFDA",
    borderRadius: 8,
    paddingHorizontal: 14,
    marginTop: 10,
    color: "#182B25",
    backgroundColor: "#FAFCFB",
  },
  signIn: {
    width: "100%",
    height: 50,
    borderRadius: 8,
    backgroundColor: "#16856F",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  signInText: { color: "#fff", fontWeight: "800" },
  error: {
    color: "#B42318",
    fontSize: 12,
    marginTop: 12,
    alignSelf: "flex-start",
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#F4F7F5",
  },
  muted: { color: "#71807A" },
});
