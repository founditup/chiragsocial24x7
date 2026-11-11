import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPost } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { RemoteAudio, createLocalMedia, createPeerConnection, stopMedia } from "@/src/features/calls/media";
import { supabase } from "@/src/lib/supabase";

type Participant = { id: string; display_name?: string; username?: string; avatar?: string | null; muted?: boolean };
type Room = { id: string; group_id: string; host_id: string; title: string; status: "live" | "ended"; participant_count: number; capacity: number; participants: Participant[] };
type Signal = { id: number; sender_id: string; recipient_id: string; kind: "offer" | "answer" | "ice"; payload: Record<string, any> };

export default function GroupAudioRoom() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [room, setRoom] = useState<Room | null>(null);
  const [phase, setPhase] = useState("Joining live room…");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, any>>({});
  const localRef = useRef<any>(null);
  const peersRef = useRef(new Map<string, any>());
  const pendingIceRef = useRef(new Map<string, any[]>());
  const handledRef = useRef(new Set<number>());
  const lastSignalRef = useRef(0);
  const activeRef = useRef(true);

  const sendSignal = useCallback(async (recipientId: string, kind: Signal["kind"], payload: Record<string, any>) => {
    await apiPost(`/group-rooms/${id}/signals`, { recipient_id: recipientId, kind, payload });
  }, [id]);

  const ensurePeer = useCallback((peerId: string) => {
    const existing = peersRef.current.get(peerId);
    if (existing) return existing;
    const peer: any = createPeerConnection();
    peersRef.current.set(peerId, peer);
    localRef.current?.getTracks().forEach((track: any) => peer.addTrack(track, localRef.current));
    peer.onicecandidate = (event: any) => {
      if (event.candidate) void sendSignal(peerId, "ice", event.candidate.toJSON ? event.candidate.toJSON() : event.candidate);
    };
    peer.ontrack = (event: any) => {
      const stream = event.streams?.[0];
      if (stream && activeRef.current) setRemoteStreams((current) => ({ ...current, [peerId]: stream }));
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") setPhase("Live now");
      if (["failed", "closed"].includes(peer.connectionState)) {
        peersRef.current.delete(peerId);
        setRemoteStreams((current) => { const next = { ...current }; delete next[peerId]; return next; });
      }
    };
    return peer;
  }, [sendSignal]);

  const handleSignal = useCallback(async (signal: Signal) => {
    if (!user || signal.recipient_id !== user.id || handledRef.current.has(signal.id)) return;
    handledRef.current.add(signal.id);
    lastSignalRef.current = Math.max(lastSignalRef.current, signal.id);
    const peer = ensurePeer(signal.sender_id);
    if (signal.kind === "offer") {
      await peer.setRemoteDescription(signal.payload);
      for (const candidate of pendingIceRef.current.get(signal.sender_id) ?? []) await peer.addIceCandidate(candidate);
      pendingIceRef.current.delete(signal.sender_id);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal(signal.sender_id, "answer", { type: answer.type, sdp: answer.sdp });
    } else if (signal.kind === "answer") {
      await peer.setRemoteDescription(signal.payload);
      for (const candidate of pendingIceRef.current.get(signal.sender_id) ?? []) await peer.addIceCandidate(candidate);
      pendingIceRef.current.delete(signal.sender_id);
    } else if (peer.remoteDescription) {
      await peer.addIceCandidate(signal.payload);
    } else {
      pendingIceRef.current.set(signal.sender_id, [...(pendingIceRef.current.get(signal.sender_id) ?? []), signal.payload]);
    }
  }, [ensurePeer, sendSignal, user]);

  const connectParticipants = useCallback(async (nextRoom: Room) => {
    if (!user || !localRef.current) return;
    const activeIds = new Set(nextRoom.participants.map((participant) => participant.id));
    for (const [peerId, peer] of peersRef.current) {
      if (!activeIds.has(peerId)) {
        peer.close?.();
        peersRef.current.delete(peerId);
      }
    }
    for (const participant of nextRoom.participants) {
      if (participant.id === user.id || peersRef.current.has(participant.id)) continue;
      const peer = ensurePeer(participant.id);
      if (user.id.localeCompare(participant.id) < 0) {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        await sendSignal(participant.id, "offer", { type: offer.type, sdp: offer.sdp });
      }
    }
  }, [ensurePeer, sendSignal, user]);

  const leave = useCallback(async (endRoom = false) => {
    if (endRoom) await apiPost(`/group-rooms/${id}/end`).catch(() => {});
    else await apiPost(`/group-rooms/${id}/leave`).catch(() => {});
    peersRef.current.forEach((peer) => peer.close?.());
    stopMedia(localRef.current);
    router.back();
  }, [id, router]);

  useEffect(() => {
    activeRef.current = true;
    const peers = peersRef.current;
    let signalTimer: ReturnType<typeof setInterval> | undefined;
    let roomTimer: ReturnType<typeof setInterval> | undefined;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const refreshRoom = async () => {
      const latest = await apiGet(`/group-rooms/${id}`) as Room;
      if (!activeRef.current) return;
      if (latest.status === "ended") return void leave(false);
      setRoom(latest);
      await connectParticipants(latest);
    };
    const pollSignals = async () => {
      const response = await apiGet(`/group-rooms/${id}/signals?after=${lastSignalRef.current}`);
      for (const signal of response.items as Signal[]) await handleSignal(signal);
    };
    const start = async () => {
      try {
        const media = await createLocalMedia("audio");
        if (!activeRef.current) return stopMedia(media);
        localRef.current = media;
        const joined = await apiPost(`/group-rooms/${id}/join`) as Room;
        setRoom(joined);
        await connectParticipants(joined);
        await pollSignals();
        setPhase(joined.participant_count > 1 ? "Connecting voices…" : "Waiting for others…");
        channel = supabase.channel(`group-room:${id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "qb_group_room_signals", filter: `room_id=eq.${id}` }, (event) => void handleSignal(event.new as Signal))
          .on("postgres_changes", { event: "*", schema: "public", table: "qb_group_room_participants", filter: `room_id=eq.${id}` }, () => void refreshRoom())
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "qb_group_rooms", filter: `id=eq.${id}` }, () => void refreshRoom())
          .subscribe();
        signalTimer = setInterval(() => void pollSignals().catch(() => {}), 1200);
        roomTimer = setInterval(() => void refreshRoom().catch(() => {}), 4000);
      } catch (reason) {
        if (activeRef.current) setError(reason instanceof Error ? reason.message : "The live room could not be joined");
      }
    };
    void start();
    return () => {
      activeRef.current = false;
      if (signalTimer) clearInterval(signalTimer);
      if (roomTimer) clearInterval(roomTimer);
      if (channel) void supabase.removeChannel(channel);
      peers.forEach((peer) => peer.close?.());
      stopMedia(localRef.current);
      void apiPost(`/group-rooms/${id}/leave`).catch(() => {});
    };
  }, [connectParticipants, handleSignal, id, leave]);

  const toggleMute = () => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((track: any) => { track.enabled = !next; });
    setMuted(next);
  };

  return (
    <View style={styles.root} testID="group-audio-room-screen">
      {Object.entries(remoteStreams).map(([peerId, stream]) => <RemoteAudio key={peerId} stream={stream} />)}
      <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
        <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
        <Text style={styles.capacity}>{room?.participant_count ?? 0}/{room?.capacity ?? 12}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 90, paddingBottom: insets.bottom + 150 }]}>
        <Text style={styles.eyebrow}>BREAKSY SUPPORT CIRCLE</Text>
        <Text style={styles.title}>{room?.title || "Live audio room"}</Text>
        <Text style={styles.phase}>{error || phase}</Text>
        {!room && !error && <ActivityIndicator color="#69E3C0" style={{ marginTop: 18 }} />}
        <View style={styles.peopleGrid}>
          {room?.participants.map((participant) => {
            const speaking = Boolean(remoteStreams[participant.id]);
            return (
              <View key={participant.id} style={styles.person}>
                <View style={[styles.avatar, speaking && styles.avatarSpeaking]}><Text style={styles.avatarText}>{(participant.display_name || participant.username || "?").slice(0, 1).toUpperCase()}</Text></View>
                {participant.id === room.host_id && <View style={styles.hostBadge}><Ionicons name="star" size={10} color="#091713" /></View>}
                <Text style={styles.personName} numberOfLines={1}>{participant.display_name || participant.username || "Member"}</Text>
                <Text style={styles.personRole}>{participant.id === room.host_id ? "Host" : speaking ? "Connected" : "Listening"}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.note}><Ionicons name="shield-checkmark" size={18} color="#69E3C0" /><Text style={styles.noteText}>Audio stays peer-to-peer. Only invited group members can enter.</Text></View>
      </ScrollView>
      <View style={[styles.controls, { paddingBottom: insets.bottom + 20 }]}>
        <Control icon={muted ? "mic-off" : "mic"} label={muted ? "Unmute" : "Mute"} onPress={toggleMute} />
        <Control icon="exit" label="Leave" danger onPress={() => void leave(false)} />
        {room?.host_id === user?.id && <Control icon="stop-circle" label="End room" danger onPress={() => void leave(true)} />}
      </View>
    </View>
  );
}

function Control({ icon, label, danger, onPress }: { icon: any; label: string; danger?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.control}><View style={[styles.controlIcon, danger && styles.danger]}><Ionicons name={icon} size={24} color="#fff" /></View><Text style={styles.controlLabel}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#091713" },
  header: { position: "absolute", zIndex: 2, top: 0, left: 0, right: 0, paddingHorizontal: 22, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  livePill: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: "rgba(232,72,85,0.18)", borderWidth: 1, borderColor: "rgba(255,120,130,0.45)", flexDirection: "row", alignItems: "center", gap: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FF6570" },
  liveText: { color: "#FFBBC0", fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  capacity: { color: "#A8C5BC", fontSize: 13, fontWeight: "700" },
  content: { paddingHorizontal: 24, alignItems: "center" },
  eyebrow: { color: "#69E3C0", fontSize: 11, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: "#fff", fontSize: 27, fontWeight: "900", textAlign: "center", marginTop: 9 },
  phase: { color: "#A8C5BC", fontSize: 14, textAlign: "center", marginTop: 8 },
  peopleGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 24, marginTop: 42 },
  person: { width: 92, alignItems: "center", position: "relative" },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#173C32", borderWidth: 3, borderColor: "#397D6A", alignItems: "center", justifyContent: "center" },
  avatarSpeaking: { borderColor: "#69E3C0", boxShadow: "0 0 18px rgba(105,227,192,0.5)" },
  avatarText: { color: "#E7F2EE", fontSize: 28, fontWeight: "900" },
  hostBadge: { position: "absolute", top: 54, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: "#FFD76A", borderWidth: 2, borderColor: "#091713", alignItems: "center", justifyContent: "center" },
  personName: { color: "#fff", fontSize: 13, fontWeight: "800", marginTop: 9, maxWidth: 90 },
  personRole: { color: "#7FA398", fontSize: 10, marginTop: 2 },
  note: { width: "100%", borderRadius: 16, padding: 15, backgroundColor: "rgba(105,227,192,0.08)", borderWidth: 1, borderColor: "rgba(105,227,192,0.2)", flexDirection: "row", alignItems: "center", gap: 10, marginTop: 42 },
  noteText: { color: "#A8C5BC", fontSize: 12, lineHeight: 18, flex: 1 },
  controls: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 18, flexDirection: "row", justifyContent: "center", gap: 28, backgroundColor: "rgba(4,15,12,0.93)", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.13)" },
  control: { alignItems: "center", minWidth: 62, gap: 7 },
  controlIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.15)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  danger: { backgroundColor: "#D94350", borderColor: "#FF7A84" },
  controlLabel: { color: "#D9E9E4", fontSize: 11, fontWeight: "700" }
});
