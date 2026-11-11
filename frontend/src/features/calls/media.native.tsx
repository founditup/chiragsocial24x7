import React from "react";
import { StyleSheet, View } from "react-native";
import { mediaDevices, RTCPeerConnection, RTCView } from "react-native-webrtc";

import type { BreaksyCallMode } from "@/src/lib/calls";

export async function createLocalMedia(mode: BreaksyCallMode) {
  return mediaDevices.getUserMedia({ audio: true, video: mode === "video" ? { facingMode: "user" } : false });
}

function iceServers() {
  const servers: Record<string, unknown>[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ];
  const urls = process.env.EXPO_PUBLIC_TURN_URLS?.split(",").map((url) => url.trim()).filter(Boolean);
  if (urls?.length) {
    servers.push({
      urls,
      username: process.env.EXPO_PUBLIC_TURN_USERNAME,
      credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL
    });
  }
  return servers;
}

export function createPeerConnection() {
  return new RTCPeerConnection({ iceServers: iceServers(), iceCandidatePoolSize: 10 });
}

export function stopMedia(stream: any | null) {
  stream?.getTracks().forEach((track: any) => track.stop());
}

export function MediaSurface({ stream, muted, mirror = false }: { stream: any | null; muted?: boolean; mirror?: boolean }) {
  if (!stream) return <View style={styles.fill} />;
  return <RTCView streamURL={stream.toURL()} mirror={mirror} objectFit="cover" style={styles.fill} zOrder={muted ? 1 : 0} />;
}

export function RemoteAudio({ stream }: { stream: any | null }) {
  if (!stream) return null;
  return <RTCView streamURL={stream.toURL()} objectFit="cover" style={styles.audio} />;
}

const styles = StyleSheet.create({ fill: { flex: 1 }, audio: { position: "absolute", width: 1, height: 1, opacity: 0.01 } });
