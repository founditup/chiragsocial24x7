import { usePathname } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { featureFromRoute, trackEvent } from "@/src/analytics";

export function AnalyticsObserver() {
  const pathname = usePathname();
  useEffect(() => { void trackEvent("screen_view", featureFromRoute(pathname), pathname); }, [pathname]);
  useEffect(() => {
    if (Platform.OS !== "web" || pathname.startsWith("/admin") || pathname.startsWith("/auth")) return;
    let remaining = 30;
    const capture = (event: PointerEvent) => {
      if (remaining <= 0 || !event.isTrusted) return;
      const target = event.target instanceof Element ? event.target.closest("a,button,[role='button'],[data-analytics]") : null;
      if (!target) return;
      remaining -= 1;
      const role = target.tagName.toLowerCase() === "a" ? "link" : "button";
      void trackEvent("screen_press", featureFromRoute(pathname), pathname, {
        x: Math.round((event.clientX / Math.max(window.innerWidth, 1)) * 1000),
        y: Math.round((event.clientY / Math.max(window.innerHeight, 1)) * 1000),
        role,
      });
    };
    document.addEventListener("pointerdown", capture, { passive: true });
    return () => document.removeEventListener("pointerdown", capture);
  }, [pathname]);
  return null;
}
