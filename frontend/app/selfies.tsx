import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useToast } from "@/src/components/Toast";
import { Button, Card, IconButton, ScreenHeading, SectionHeading } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { useProgression } from "@/src/context/ProgressionContext";
import { useTheme } from "@/src/context/ThemeContext";
import { deleteCloudSelfie } from "@/src/features/media/selfieCloud";
import { deleteLocalSelfieFile, deleteSelfie, loadSelfies, persistSelfieAsset, saveSelfies, type SelfieEntry } from "@/src/features/media/selfieStore";
import { canAddProgressSelfie, useFreemiumAccess } from "@/src/features/premium/entitlement";
import { fonts, radius, spacing } from "@/src/theme";

const DAY_MS = 86_400_000;
const DAYS_PER_PAGE = 30;

function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function recoveryDay(start?: string | null) {
  const started = parseLocalDate(start);
  if (!started) return 1;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.floor((today.getTime() - started.getTime()) / DAY_MS) + 1);
}

function dateForDay(start: string | null | undefined, dayNumber: number) {
  const started = parseLocalDate(start) || new Date(new Date().setHours(0, 0, 0, 0));
  const date = new Date(started);
  date.setDate(date.getDate() + dayNumber - 1);
  return dayKey(date);
}

function dayFromDate(start: string | null | undefined, date: string) {
  const started = parseLocalDate(start);
  const captured = parseLocalDate(date);
  if (!started || !captured) return 0;
  return Math.floor((captured.getTime() - started.getTime()) / DAY_MS) + 1;
}

function migrateLocalEntries(entries: SelfieEntry[], start?: string | null): SelfieEntry[] {
  const ascending = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return ascending.flatMap((entry, index) => {
    const dayNumber = entry.dayNumber || dayFromDate(start, entry.date) || index + 1;
    if (dayNumber < 1) return [];
    return [{ ...entry, dayNumber, visibility: "private" }];
  });
}

export default function Selfies() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { completeSelfie } = useProgression();
  const ownerId = user?.id || "local";
  const access = useFreemiumAccess(ownerId, user?.created_at);
  const journeyStart = user?.streak_start || user?.quit_date;
  const actualDay = recoveryDay(journeyStart);
  const latestAvailableDay = actualDay;

  const [entries, setEntries] = useState<SelfieEntry[]>([]);
  const timelineDays = entries.reduce((latest, entry) => Math.max(latest, entry.dayNumber), actualDay);
  const [selectedDay, setSelectedDay] = useState(latestAvailableDay);
  const [page, setPage] = useState(Math.floor((latestAvailableDay - 1) / DAYS_PER_PAGE));
  const [pledge, setPledge] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selected, setSelected] = useState<SelfieEntry | null>(null);
  const [shareConfirm, setShareConfirm] = useState(false);
  const canCaptureSelectedDay = canAddProgressSelfie(access, Math.max(actualDay, selectedDay));

  useEffect(() => {
    setSelectedDay(latestAvailableDay);
    setPage(Math.floor((latestAvailableDay - 1) / DAYS_PER_PAGE));
  }, [journeyStart, latestAvailableDay, ownerId]);

  const saveEntries = useCallback(async (next: SelfieEntry[]) => {
    const saved = await saveSelfies(ownerId, next);
    if (saved) setEntries(next);
    else toast.show("This photo could not be saved on this device", "error");
    return saved;
  }, [ownerId, toast]);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      const local = migrateLocalEntries(await loadSelfies(ownerId), journeyStart);
      if (!active) return;
      setEntries(local);
      await saveSelfies(ownerId, local);
    };
    void hydrate();
    return () => { active = false; };
  }, [journeyStart, ownerId]);

  const persistPhoto = async (asset: ImagePicker.ImagePickerAsset) => {
    if (Platform.OS === "web") return persistSelfieAsset(asset.uri, "jpg");
    const width = asset.width > 1600 ? 1600 : asset.width;
    const processed = await ImageManipulator.manipulateAsync(
      asset.uri,
      width && width < asset.width ? [{ resize: { width } }] : [],
      { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG },
    );
    return persistSelfieAsset(processed.uri, "jpg");
  };

  const addPhoto = async (source: "camera" | "library") => {
    if (!canCaptureSelectedDay) {
      router.push("/premium");
      return;
    }
    if (selectedDay > latestAvailableDay) {
      toast.show(`Day ${selectedDay} unlocks as your journey continues`, "info");
      return;
    }
    setBusy(true);
    try {
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          toast.show("Camera access is needed for your private progress photo", "info");
          return;
        }
      }
      const result = source === "camera"
        ? await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, allowsEditing: true, aspect: [3, 4], quality: 0.55 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [3, 4], quality: 0.55 });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      const persisted = await persistPhoto(asset);
      const existing = entries.find((entry) => entry.dayNumber === selectedDay);
      const localEntry: SelfieEntry = {
        id: existing?.id || `day-${selectedDay}-${Date.now()}`,
        dayNumber: selectedDay,
        date: dateForDay(journeyStart, selectedDay),
        uri: persisted.uri,
        pledge: pledge.trim(),
        visibility: "private",
        createdAt: existing?.createdAt || new Date().toISOString(),
        storagePath: persisted.storagePath,
        mimeType: asset.mimeType || "image/jpeg",
        syncState: "local",
      };
      let next = [localEntry, ...entries.filter((entry) => entry.dayNumber !== selectedDay)].sort((a, b) => b.dayNumber - a.dayNumber);
      if (!(await saveEntries(next))) {
        await deleteLocalSelfieFile(persisted.uri, persisted.storagePath).catch(() => undefined);
        return;
      }
      if (existing?.uri !== persisted.uri) void deleteLocalSelfieFile(existing?.uri || "", existing?.storagePath).catch(() => undefined);
      setPledge("");
      if (!existing) completeSelfie();

      toast.show(existing ? `Day ${selectedDay} photo updated on this device` : `Day ${selectedDay} saved on this device`, "success");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "Could not save this photo", "error");
    } finally {
      setBusy(false);
    }
  };

  const deletePhoto = async (entry: SelfieEntry) => {
    if (deleting) return;
    setDeleting(true);
    try {
      const current = await loadSelfies(ownerId);
      const latest = current.find((item) => item.dayNumber === entry.dayNumber) || entry;
      await deleteCloudSelfie(ownerId, latest);
      const next = await deleteSelfie(ownerId, latest, current);
      setEntries(next);
      setSelected(null);
      setShareConfirm(false);
      toast.show(`Day ${entry.dayNumber} photo deleted`, "info");
    } catch (error) {
      toast.show(error instanceof Error ? error.message : "The photo could not be deleted", "error");
    } finally {
      setDeleting(false);
    }
  };

  const removePhoto = (entry: SelfieEntry) => {
    const message = `Delete the private Day ${entry.dayNumber} photo? This permanently removes it from this device.`;
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(message)) void deletePhoto(entry);
      return;
    }
    Alert.alert("Delete private photo?", message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deletePhoto(entry),
      },
    ]);
  };

  const downloadOnWeb = (entry: SelfieEntry) => {
    if (typeof document === "undefined") return;
    const link = document.createElement("a");
    link.href = entry.uri;
    link.download = `breaksy-day-${entry.dayNumber}.jpg`;
    link.click();
  };

  const exportPhoto = async (entry: SelfieEntry) => {
    try {
      if (Platform.OS === "web") {
        downloadOnWeb(entry);
        toast.show("A private copy was downloaded", "success");
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(entry.uri, { mimeType: entry.mimeType || "image/jpeg", dialogTitle: "Export a private copy" });
      }
    } catch {
      toast.show("The photo could not be exported", "error");
    }
  };

  const sharePhoto = async (entry: SelfieEntry) => {
    setShareConfirm(false);
    try {
      if (Platform.OS === "web") {
        if (typeof navigator !== "undefined" && navigator.share) {
          const blob = await (await fetch(entry.uri)).blob();
          const file = new File([blob], `breaksy-day-${entry.dayNumber}.jpg`, { type: blob.type || "image/jpeg" });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            await navigator.share({ title: "My Breaksy progress", files: [file] });
            return;
          }
        }
        downloadOnWeb(entry);
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(entry.uri, { mimeType: entry.mimeType || "image/jpeg", dialogTitle: "Share my progress photo" });
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") toast.show("The photo was not shared", "info");
    }
  };

  const byDay = useMemo(() => new Map(entries.map((entry) => [entry.dayNumber, entry])), [entries]);
  const selectedEntry = byDay.get(selectedDay);
  const pageCount = Math.ceil(timelineDays / DAYS_PER_PAGE);
  const pageStart = page * DAYS_PER_PAGE + 1;
  const pageEnd = Math.min(timelineDays, pageStart + DAYS_PER_PAGE - 1);
  const visibleDays = useMemo(
    () => Array.from({ length: pageEnd - pageStart + 1 }, (_, index) => pageStart + index),
    [pageEnd, pageStart],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceSecondary }]} testID="selfies-screen">
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm, backgroundColor: colors.surfaceSecondary, borderBottomColor: colors.border }]}>
        <IconButton icon="arrow-back" label="Go back" variant="subtle" onPress={() => router.back()} />
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Progress selfies</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeading eyebrow="Your private visual journey" title="Every day, one honest moment at a time." subtitle="Capture or upload one private selfie for every day of your journey. Photos stay on this device." />
        {!access.isPremium && access.day === 3 && !access.loading ? <Text style={[styles.safetyCopy, { color: colors.onSurface }]}>Day 3 of your free week. Private selfies remain available through day 7.</Text> : null}
        {!access.isPremium && access.day === 6 && !access.loading ? <Text style={[styles.safetyCopy, { color: colors.onSurface }]}>Day 6 of your free week. After day 7, new selfies need Premium; saved photos remain yours.</Text> : null}

        <View style={styles.metricRow}>
          <Card style={styles.metricCard}>
            <Ionicons name="calendar" size={20} color={colors.brand} />
            <Text style={[styles.metricValue, { color: colors.onSurface }]}>{actualDay}</Text>
            <Text style={[styles.metricLabel, { color: colors.muted }]}>Journey day</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Ionicons name="images" size={20} color={colors.brandSecondary} />
            <Text style={[styles.metricValue, { color: colors.onSurface }]}>{entries.length}</Text>
            <Text style={[styles.metricLabel, { color: colors.muted }]}>Photos saved</Text>
          </Card>
        </View>

        <View style={[styles.safetyNote, { backgroundColor: colors.surfaceTertiary, borderColor: colors.border }]}>
          <Ionicons name="shield-checkmark" size={22} color={colors.brand} />
          <View style={styles.flex}>
            <Text style={[styles.safetyTitle, { color: colors.onSurface }]}>Private and owner-only</Text>
            <Text style={[styles.safetyCopy, { color: colors.muted }]}>Photos are saved on this device only. They are never posted to the community.</Text>
            <Text style={[styles.syncCopy, { color: colors.brand }]}>Stored privately on this device</Text>
          </View>
        </View>

        <Card style={styles.captureCard}>
          <View style={styles.captureTop}>
            <View style={[styles.captureIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name={selectedEntry ? "checkmark" : "camera-outline"} size={28} color={colors.brand} /></View>
            <View style={styles.flex}>
              <Text style={[styles.captureTitle, { color: colors.onSurface }]}>Day {selectedDay}</Text>
              <Text style={[styles.captureCopy, { color: colors.muted }]}>{selectedDay > latestAvailableDay ? "This day is still ahead of you." : selectedEntry ? "Replace this private moment or open it below." : "Add a private photo for this day."}</Text>
            </View>
          </View>
          {canCaptureSelectedDay ? <>
            <TextInput value={pledge} onChangeText={setPledge} placeholder="Today I choose... (optional)" placeholderTextColor={colors.muted} maxLength={120} style={[styles.input, { color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]} testID="selfie-pledge-input" />
            <Button label={selectedEntry ? `Retake Day ${selectedDay}` : `Take Day ${selectedDay} selfie`} loading={busy} disabled={selectedDay > latestAvailableDay} onPress={() => addPhoto("camera")} testID="selfie-camera-btn" />
            <Button label="Choose from photos" variant="secondary" disabled={busy || selectedDay > latestAvailableDay} onPress={() => addPhoto("library")} testID="selfie-library-btn" />
          </> : <>
            <Text style={[styles.captureCopy, { color: colors.muted }]}>New progress selfies are included with Premium. Your existing photos are still available to view or delete.</Text>
            <Button label="See Premium" onPress={() => router.push("/premium")} testID="selfie-premium" />
          </>}
        </Card>

        {entries.length > 0 && (
          <View style={styles.savedSection}>
            <SectionHeading title="Saved on this device" caption="Your private photos remain visible even if your journey date changes." />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedRow}>
              {entries.map((entry) => (
                <Pressable key={entry.id} accessibilityRole="button" accessibilityLabel={`Open saved Day ${entry.dayNumber} photo`} onPress={() => setSelected(entry)} style={[styles.savedTile, { borderColor: colors.border }]}>
                  <Image source={{ uri: entry.uri }} style={styles.savedImage} resizeMode="cover" />
                  <View style={styles.savedLabel}><Text style={styles.savedLabelText}>Day {entry.dayNumber}</Text></View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.timelineHeading}>
          <View style={styles.flex}>
            <SectionHeading title={`Days ${pageStart} to ${pageEnd}`} caption="Tap any day reached in your journey to add or review its private selfie. More days appear automatically as your journey continues." />
          </View>
          <View style={styles.pageControls}>
            <IconButton icon="chevron-back" label="Previous selfie days" variant="subtle" disabled={page === 0} onPress={() => setPage((current) => Math.max(0, current - 1))} />
            <Text style={[styles.pageLabel, { color: colors.muted }]}>{page + 1}/{pageCount}</Text>
            <IconButton icon="chevron-forward" label="Next selfie days" variant="subtle" disabled={page >= pageCount - 1} onPress={() => setPage((current) => Math.min(pageCount - 1, current + 1))} />
          </View>
        </View>
        <View style={styles.grid}>
          {visibleDays.map((day) => {
            const entry = byDay.get(day);
            const locked = day > latestAvailableDay;
            return (
              <Pressable key={day} testID={`selfie-day-${day}`} accessibilityRole="button" accessibilityLabel={`Day ${day}${locked ? ", locked" : entry ? ", photo saved" : ", empty"}`} onPress={() => { setSelectedDay(day); if (entry) setSelected(entry); }} style={({ pressed }) => [styles.photoTile, { backgroundColor: colors.card, borderColor: selectedDay === day ? colors.brand : colors.border }, locked && styles.lockedTile, pressed && !locked && styles.pressed]}>
                {entry ? <Image key={entry.uri} source={{ uri: entry.uri }} style={styles.photo} resizeMode="cover" accessibilityLabel={`Day ${day} progress photo`} /> : <View style={[styles.emptyPhoto, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name={locked ? "lock-closed" : "add"} size={22} color={locked ? colors.muted : colors.brand} /></View>}
                {entry && <View style={styles.photoShade} />}
                <View style={styles.photoMeta}><Text style={[styles.photoDay, !entry && { color: colors.onSurface }]}>Day {day}</Text></View>
                {entry && <View style={styles.lockBadge}><Ionicons name="phone-portrait-outline" size={12} color="#fff" /></View>}
                {entry && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete Day ${day} private photo`}
                    testID={`selfie-delete-day-${day}`}
                    disabled={deleting}
                    hitSlop={8}
                    onPress={(event) => {
                      event.stopPropagation();
                      removePhoto(entry);
                    }}
                    style={({ pressed }) => [styles.tileDelete, { backgroundColor: colors.error }, pressed && styles.pressed, deleting && styles.disabledAction]}
                  >
                    {deleting ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="trash-outline" size={15} color="#fff" />}
                  </Pressable>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ScrollView bounces={false} showsVerticalScrollIndicator contentContainerStyle={styles.modalScroll}>
              {selected && <Image key={selected.uri} source={{ uri: selected.uri }} style={styles.modalImage} resizeMode="cover" accessibilityLabel={`Day ${selected.dayNumber} progress photo`} />}
              <View style={styles.modalBody}>
                <Text style={[styles.modalTitle, { color: colors.onSurface }]}>Day {selected?.dayNumber}</Text>
                <Text style={[styles.modalDate, { color: colors.muted }]}>{selected?.date}</Text>
                {!!selected?.pledge && <Text style={[styles.modalCopy, { color: colors.muted }]}>{selected.pledge}</Text>}
                <View style={[styles.privacyControl, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
                  <Ionicons name="lock-closed" size={18} color={colors.brand} />
                  <View style={styles.flex}>
                    <Text style={[styles.privacyTitle, { color: colors.onSurface }]}>Private progress photo</Text>
                    <Text style={[styles.privacyCopy, { color: colors.muted }]}>Only you can retrieve this photo inside Breaksy.</Text>
                  </View>
                </View>
                <Button label="Export private copy" variant="secondary" onPress={() => selected && exportPhoto(selected)} />
                <Button label="Share a copy" onPress={() => setShareConfirm(true)} />
                <View style={styles.modalActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Delete private photo" testID="selfie-delete-btn" disabled={deleting} hitSlop={8} onPress={() => selected && removePhoto(selected)} style={[styles.deleteAction, { borderColor: colors.error }, deleting && styles.disabledAction]}>
                    {deleting ? <ActivityIndicator size="small" color={colors.error} /> : <Ionicons name="trash-outline" size={17} color={colors.error} />}
                    <Text style={[styles.textAction, { color: colors.error }]}>{deleting ? "Deleting..." : "Delete"}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close photo" hitSlop={8} onPress={() => setSelected(null)}><Text style={[styles.textAction, { color: colors.brand }]}>Close</Text></Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={shareConfirm} transparent animationType="fade" onRequestClose={() => setShareConfirm(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.confirmCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.captureIcon, { backgroundColor: colors.surfaceTertiary }]}><Ionicons name="shield-checkmark" size={28} color={colors.brand} /></View>
            <Text style={[styles.confirmTitle, { color: colors.onSurface }]}>Share this private photo?</Text>
            <Text style={[styles.confirmCopy, { color: colors.muted }]}>This sends a copy outside Breaksy. The original remains private.</Text>
            <Button label="Choose where to share" onPress={() => selected && sharePhoto(selected)} />
            <Button label="Keep private" variant="ghost" onPress={() => setShareConfirm(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 }, flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: fonts.regular, fontSize: 18, fontWeight: "800" }, headerSpacer: { width: 46, height: 46 },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: spacing.lg, paddingBottom: 120, gap: spacing.lg },
  metricRow: { flexDirection: "row", gap: spacing.md }, metricCard: { flex: 1, gap: spacing.xs },
  metricValue: { fontFamily: fonts.regular, fontSize: 30, lineHeight: 35, fontWeight: "800" }, metricLabel: { fontFamily: fonts.regular, fontSize: 12, fontWeight: "700" },
  safetyNote: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1 },
  safetyTitle: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800" }, safetyCopy: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, marginTop: 2 },
  syncCopy: { fontFamily: fonts.regular, fontSize: 11, fontWeight: "800", marginTop: spacing.xs }, captureCard: { alignItems: "stretch", gap: spacing.md },
  captureTop: { flexDirection: "row", alignItems: "center", gap: spacing.md }, captureIcon: { width: 54, height: 54, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  captureTitle: { fontFamily: fonts.regular, fontSize: 19, fontWeight: "800" }, captureCopy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, marginTop: 2 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontFamily: fonts.regular, fontSize: 14 },
  timelineHeading: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm },
  pageControls: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  pageLabel: { minWidth: 40, textAlign: "center", fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, photoTile: { width: "31.4%", aspectRatio: 0.78, borderRadius: radius.md, borderWidth: 1.5, overflow: "hidden", elevation: 2 },
  savedSection: { gap: spacing.sm }, savedRow: { gap: spacing.sm, paddingRight: spacing.lg },
  savedTile: { width: 104, height: 136, borderRadius: radius.md, borderWidth: 1, overflow: "hidden" },
  savedImage: { width: "100%", height: "100%" },
  savedLabel: { position: "absolute", left: 0, right: 0, bottom: 0, padding: spacing.xs, backgroundColor: "rgba(7,28,28,0.64)" },
  savedLabelText: { color: "#fff", fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
  lockedTile: { opacity: 0.58 }, pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] }, photo: { ...StyleSheet.absoluteFillObject },
  emptyPhoto: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" }, photoShade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(7,28,28,0.16)" },
  photoMeta: { position: "absolute", left: spacing.sm, right: spacing.sm, bottom: spacing.sm }, photoDay: { color: "#fff", fontFamily: fonts.regular, fontSize: 12, fontWeight: "800" },
  lockBadge: { position: "absolute", top: spacing.xs, right: spacing.xs, width: 26, height: 26, borderRadius: radius.sm, backgroundColor: "rgba(7,28,28,0.7)", alignItems: "center", justifyContent: "center" },
  tileDelete: { position: "absolute", top: spacing.xs, left: spacing.xs, zIndex: 3, width: 30, height: 30, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", boxShadow: "0 3px 9px rgba(0,0,0,.24)", elevation: 4 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(4,16,14,0.72)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  modalCard: { width: "100%", maxWidth: 420, maxHeight: "88%", borderRadius: radius.md, borderWidth: 1, overflow: "hidden" }, modalScroll: { flexGrow: 1 },
  modalImage: { width: "100%", aspectRatio: 0.92 }, modalBody: { padding: spacing.lg, gap: spacing.md }, modalTitle: { fontFamily: fonts.regular, fontSize: 21, fontWeight: "800" },
  modalDate: { fontFamily: fonts.regular, fontSize: 12, marginTop: -spacing.sm }, modalCopy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  privacyControl: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md },
  privacyTitle: { fontFamily: fonts.regular, fontSize: 13, fontWeight: "800" }, privacyCopy: { fontFamily: fonts.regular, fontSize: 11, marginTop: 2 },
  modalActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: spacing.xs },
  deleteAction: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.sm },
  disabledAction: { opacity: 0.6 },
  textAction: { fontFamily: fonts.regular, fontSize: 14, fontWeight: "800", padding: spacing.sm },
  confirmCard: { width: "100%", maxWidth: 380, borderRadius: radius.md, borderWidth: 1, padding: spacing.xl, gap: spacing.md },
  confirmTitle: { fontFamily: fonts.regular, fontSize: 21, fontWeight: "800" }, confirmCopy: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
});
