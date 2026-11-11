import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { apiGet, apiPatch } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { supabase } from "@/src/lib/supabase";

type IncomingCall = {
  id: string;
  mode: "audio" | "video";
  status: string;
  participant: { display_name?: string; username?: string; avatar?: string | null } | null;
};

export function IncomingCallListener() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [responding, setResponding] = useState<"accept" | "decline" | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return setIncoming(null);
    const call = await apiGet("/calls/incoming").catch(() => null) as IncomingCall | null;
    setIncoming(call?.status === "ringing" ? call : null);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void refresh();
    const channel = supabase.channel(`incoming-calls:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "qb_calls", filter: `callee_id=eq.${user.id}` }, () => void refresh())
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    const timer = setInterval(refresh, 3000);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      clearInterval(timer);
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [refresh, user]);

  if (!incoming || pathname.startsWith("/call/")) return null;
  const name = incoming.participant?.display_name || incoming.participant?.username || "A Breaksy friend";
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay} accessibilityViewIsModal>
        <View style={styles.card}>
          {incoming.participant?.avatar ? <Image source={{ uri: incoming.participant.avatar }} style={styles.avatar} contentFit="cover" /> : (
            <View style={styles.avatarFallback}><Ionicons name="person" size={34} color="#E3FFF6" /></View>
          )}
          <Text style={styles.eyebrow}>INCOMING {incoming.mode.toUpperCase()} CALL</Text>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.copy}>Private call inside Breaksy</Text>
          <View style={styles.actions}>
            <Pressable disabled={Boolean(responding)} accessibilityRole="button" accessibilityLabel="Decline call" style={styles.action} onPress={async () => {
              setResponding("decline");
              await apiPatch(`/calls/${incoming.id}`, { action: "decline" }).catch(() => {});
              setIncoming(null);
              setResponding(null);
            }}>
              <View style={[styles.circle, { backgroundColor: "#E84855" }]}><Ionicons name="call" size={25} color="#fff" style={{ transform: [{ rotate: "135deg" }] }} /></View>
              <Text style={styles.actionText}>Decline</Text>
            </Pressable>
            <Pressable disabled={Boolean(responding)} accessibilityRole="button" accessibilityLabel="Accept call" style={styles.action} onPress={async () => {
              const callId = incoming.id;
              setResponding("accept");
              try {
                await apiPatch(`/calls/${callId}`, { action: "accept" });
                setIncoming(null);
                router.push(`/call/${callId}` as never);
              } finally {
                setResponding(null);
              }
            }}>
              <View style={[styles.circle, { backgroundColor: "#1CAB84" }]}><Ionicons name={incoming.mode === "video" ? "videocam" : "call"} size={25} color="#fff" /></View>
              <Text style={styles.actionText}>Accept</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(4,15,12,0.82)", padding: 24 },
  card: { width: "100%", maxWidth: 360, alignItems: "center", backgroundColor: "#122B24", borderRadius: 24, padding: 28, borderWidth: 1, borderColor: "#2E6657" },
  avatar: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: "#69E3C0" },
  avatarFallback: { width: 92, height: 92, borderRadius: 46, alignItems: "center", justifyContent: "center", backgroundColor: "#245344", borderWidth: 3, borderColor: "#69E3C0" },
  eyebrow: { color: "#69E3C0", fontSize: 11, fontWeight: "800", marginTop: 20 },
  name: { color: "#fff", fontSize: 24, fontWeight: "800", marginTop: 7 },
  copy: { color: "#A8C5BC", fontSize: 14, marginTop: 5 },
  actions: { flexDirection: "row", gap: 28, marginTop: 28 },
  action: { width: 82, alignItems: "center", gap: 8 },
  circle: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" },
  actionText: { color: "#fff", fontSize: 12, fontWeight: "700" }
});
