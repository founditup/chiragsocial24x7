import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { apiGet, apiPatch, apiPost } from "@/src/api/client";
import { MediaSurface, RemoteAudio, createLocalMedia, createPeerConnection, stopMedia } from "@/src/features/calls/media";
import type { BreaksyCallMode } from "@/src/lib/calls";
import { supabase } from "@/src/lib/supabase";

type Call = {
  id: string;
  caller_id: string;
  callee_id: string;
  mode: BreaksyCallMode;
  status: "ringing" | "accepted" | "declined" | "ended" | "missed";
  is_caller: boolean;
  participant: { display_name?: string; username?: string; avatar?: string | null } | null;
};

type Signal = { id: number; sender_id?: string; recipient_id?: string; kind: "offer" | "answer" | "ice"; payload: Record<string, any> };

export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<Call | null>(null);
  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [phase, setPhase] = useState("Connecting securely…");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const peerRef = useRef<any>(null);
  const localRef = useRef<any>(null);
  const lastSignalRef = useRef(0);
  const pendingIceRef = useRef<any[]>([]);
  const handledRef = useRef(new Set<number>());
  const selfIdRef = useRef<string | null>(null);
  const endingRef = useRef(false);
  const restartCountRef = useRef(0);
  const restartBusyRef = useRef(false);

  const sendSignal = useCallback(async (kind: Signal["kind"], payload: Record<string, any>) => {
    await apiPost(`/calls/${id}/signals`, { kind, payload });
  }, [id]);

  const handleSignal = useCallback(async (signal: Signal) => {
    if (handledRef.current.has(signal.id) || !peerRef.current || (signal.recipient_id && signal.recipient_id !== selfIdRef.current)) return;
    handledRef.current.add(signal.id);
    lastSignalRef.current = Math.max(lastSignalRef.current, signal.id);
    const peer = peerRef.current;
    if (signal.kind === "offer") {
      await peer.setRemoteDescription(signal.payload);
      for (const candidate of pendingIceRef.current.splice(0)) await peer.addIceCandidate(candidate);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal("answer", { type: answer.type, sdp: answer.sdp });
      setPhase("Connecting…");
    } else if (signal.kind === "answer") {
      await peer.setRemoteDescription(signal.payload);
      for (const candidate of pendingIceRef.current.splice(0)) await peer.addIceCandidate(candidate);
    } else if (peer.remoteDescription) {
      await peer.addIceCandidate(signal.payload);
    } else {
      pendingIceRef.current.push(signal.payload);
    }
  }, [sendSignal]);

  const restartConnection = useCallback(async () => {
    const peer = peerRef.current;
    if (!peer || restartBusyRef.current || restartCountRef.current >= 3) return;
    restartBusyRef.current = true;
    restartCountRef.current += 1;
    try {
      peer.restartIce?.();
      const offer = await peer.createOffer({ iceRestart: true });
      await peer.setLocalDescription(offer);
      await sendSignal("offer", { type: offer.type, sdp: offer.sdp });
      setPhase("Reconnecting…");
    } catch {
      if (restartCountRef.current >= 3) setError("The call could not reconnect. Check your network and try again.");
    } finally {
      restartBusyRef.current = false;
    }
  }, [sendSignal]);

  const endCall = useCallback(async (notify = true) => {
    if (endingRef.current) return;
    endingRef.current = true;
    if (notify) await apiPatch(`/calls/${id}`, { action: "end" }).catch(() => {});
    peerRef.current?.close?.();
    stopMedia(localRef.current);
    router.back();
  }, [id, router]);

  useEffect(() => {
    let active = true;
    let signalTimer: ReturnType<typeof setInterval> | undefined;
    let statusTimer: ReturnType<typeof setInterval> | undefined;
    let channel: ReturnType<typeof supabase.channel> | undefined;

    const pollSignals = async () => {
      try {
        const response = await apiGet(`/calls/${id}/signals?after=${lastSignalRef.current}`);
        for (const signal of response.items as Signal[]) await handleSignal(signal);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Call connection failed");
      }
    };

    const start = async () => {
      try {
        let current = await apiGet(`/calls/${id}`) as Call;
        if (!current.is_caller && current.status === "ringing") current = await apiPatch(`/calls/${id}`, { action: "accept" });
        if (!active) return;
        if (["declined", "ended", "missed"].includes(current.status)) throw new Error("This call has ended");
        setCall(current);
        selfIdRef.current = current.is_caller ? current.caller_id : current.callee_id;
        const media = await createLocalMedia(current.mode);
        if (!active) return stopMedia(media);
        localRef.current = media;
        setLocalStream(media);
        const peer: any = createPeerConnection();
        peerRef.current = peer;
        media.getTracks().forEach((track: any) => peer.addTrack(track, media));
        peer.onicecandidate = (event: any) => {
          if (event.candidate) void sendSignal("ice", event.candidate.toJSON ? event.candidate.toJSON() : event.candidate);
        };
        peer.ontrack = (event: any) => {
          const stream = event.streams?.[0];
          if (stream) setRemoteStream(stream);
          setPhase("Connected");
        };
        peer.onconnectionstatechange = () => {
          if (peer.connectionState === "connected") {
            restartCountRef.current = 0;
            setError(null);
            setPhase("Connected");
          }
          if (["failed", "disconnected"].includes(peer.connectionState)) {
            setPhase("Reconnecting…");
            if (current.is_caller) void restartConnection();
          }
        };

        channel = supabase.channel(`call:${id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "qb_call_signals", filter: `call_id=eq.${id}` }, (event) => {
            const signal = event.new as Signal & { recipient_id?: string };
            void handleSignal(signal);
          })
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "qb_calls", filter: `id=eq.${id}` }, (event) => {
            const status = (event.new as Call).status;
            if (["declined", "ended", "missed"].includes(status)) void endCall(false);
          }).subscribe((status) => {
            if (status === "SUBSCRIBED") void pollSignals();
          });

        if (current.is_caller) {
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await sendSignal("offer", { type: offer.type, sdp: offer.sdp });
          setPhase("Ringing…");
        }
        await pollSignals();
        signalTimer = setInterval(pollSignals, 1200);
        statusTimer = setInterval(async () => {
          const latest = await apiGet(`/calls/${id}`).catch(() => null) as Call | null;
          if (latest && ["declined", "ended", "missed"].includes(latest.status)) void endCall(false);
        }, 4000);
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : "The call could not be started";
        if (active) setError(/permission|notallowed/i.test(message) ? "Microphone permission is required for calls." : message);
      }
    };

    void start();
    return () => {
      active = false;
      if (signalTimer) clearInterval(signalTimer);
      if (statusTimer) clearInterval(statusTimer);
      if (channel) void supabase.removeChannel(channel);
      peerRef.current?.close?.();
      stopMedia(localRef.current);
    };
  }, [endCall, handleSignal, id, restartConnection, sendSignal]);

  const toggleMute = () => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((track: any) => { track.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    localRef.current?.getVideoTracks().forEach((track: any) => { track.enabled = !next; });
    setCameraOff(next);
  };

  const name = call?.participant?.display_name || call?.participant?.username || "Breaksy friend";
  const avatar = call?.participant?.avatar;
  const videoMode = call?.mode === "video";

  return (
    <View style={styles.root} testID="in-app-call-screen">
      {videoMode && remoteStream ? <MediaSurface stream={remoteStream} /> : (
        <View style={styles.audioStage}>
          {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" /> : (
            <View style={styles.avatarFallback}><Ionicons name="person" size={54} color="#DDF8F0" /></View>
          )}
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.phase}>{error || phase}</Text>
          {!error && !remoteStream && <ActivityIndicator color="#69E3C0" style={{ marginTop: 18 }} />}
        </View>
      )}
      {!videoMode && <RemoteAudio stream={remoteStream} />}

      {videoMode && localStream && !cameraOff && (
        <View style={[styles.preview, { top: insets.top + 18 }]}><MediaSurface stream={localStream} muted mirror /></View>
      )}

      <View style={[styles.topBar, { paddingTop: insets.top + 16 }]} pointerEvents="none">
        <View>
          <Text style={styles.secure}><Ionicons name="lock-closed" size={13} /> Private Breaksy call</Text>
          {videoMode && remoteStream && <Text style={styles.videoName}>{name}</Text>}
        </View>
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom + 24 }]}>
        <CallButton icon={muted ? "mic-off" : "mic"} label={muted ? "Unmute" : "Mute"} onPress={toggleMute} />
        {videoMode && <CallButton icon={cameraOff ? "videocam-off" : "videocam"} label={cameraOff ? "Camera on" : "Camera off"} onPress={toggleCamera} />}
        <CallButton icon="call" label="End" danger onPress={() => void endCall(true)} />
      </View>
    </View>
  );
}

function CallButton({ icon, label, danger, onPress }: { icon: any; label: string; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.controlWrap}>
      <View style={[styles.controlButton, danger && styles.endButton]}><Ionicons name={icon} size={25} color="#fff" /></View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#091713", overflow: "hidden" },
  audioStage: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  avatar: { width: 132, height: 132, borderRadius: 66, borderWidth: 3, borderColor: "rgba(105,227,192,0.55)" },
  avatarFallback: { width: 132, height: 132, borderRadius: 66, alignItems: "center", justifyContent: "center", backgroundColor: "#173C32", borderWidth: 3, borderColor: "#397D6A" },
  name: { marginTop: 22, color: "#fff", fontSize: 27, fontWeight: "800" },
  phase: { marginTop: 8, color: "#A8C5BC", fontSize: 15, textAlign: "center" },
  preview: { position: "absolute", right: 18, width: 112, height: 158, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: "rgba(255,255,255,0.75)", backgroundColor: "#173C32", elevation: 8, zIndex: 3 },
  audioSink: { position: "absolute", width: 1, height: 1, opacity: 0.01, overflow: "hidden" },
  topBar: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: 20, paddingBottom: 16, backgroundColor: "rgba(4,15,12,0.35)" },
  secure: { color: "#DDF8F0", fontSize: 13, fontWeight: "700" },
  videoName: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 5 },
  controls: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", justifyContent: "center", gap: 28, paddingTop: 22, backgroundColor: "rgba(4,15,12,0.78)" },
  controlWrap: { alignItems: "center", gap: 7, minWidth: 58 },
  controlButton: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  endButton: { backgroundColor: "#E84855", borderColor: "#FF8D96" },
  controlLabel: { color: "#E7F2EE", fontSize: 11, fontWeight: "700" }
});
