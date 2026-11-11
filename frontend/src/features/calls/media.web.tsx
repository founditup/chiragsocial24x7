import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";

import type { BreaksyCallMode } from "@/src/lib/calls";

export async function createLocalMedia(mode: BreaksyCallMode) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls are not supported by this browser");
  return navigator.mediaDevices.getUserMedia({ audio: true, video: mode === "video" ? { facingMode: "user" } : false });
}

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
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

export function stopMedia(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function MediaSurface({ stream, muted, mirror = false }: { stream: MediaStream | null; muted?: boolean; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      if (stream) void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return (
    <View style={styles.fill}>
      {React.createElement("video", {
        ref,
        autoPlay: true,
        playsInline: true,
        muted: Boolean(muted),
        style: { width: "100%", height: "100%", objectFit: "cover", transform: mirror ? "scaleX(-1)" : undefined }
      })}
    </View>
  );
}

export function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      if (stream) void ref.current.play().catch(() => {});
    }
  }, [stream]);
  return React.createElement("audio", { ref, autoPlay: true, playsInline: true, style: { display: "none" } });
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: "hidden" } });
