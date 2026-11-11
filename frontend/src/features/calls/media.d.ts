import type React from "react";

import type { BreaksyCallMode } from "@/src/lib/calls";

export function createLocalMedia(mode: BreaksyCallMode): Promise<any>;
export function createPeerConnection(): any;
export function stopMedia(stream: any | null): void;
export const MediaSurface: React.ComponentType<{ stream: any | null; muted?: boolean; mirror?: boolean }>;
export const RemoteAudio: React.ComponentType<{ stream: any | null }>;
