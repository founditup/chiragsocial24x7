export type AdminData = {
  window_days: number;
  generated_at: string;
  totals: { dau: number; wau: number; mau: number; events_today: number; sessions?: number };
  daily: { day: string; active_users: number; events: number; sessions?: number }[];
  features: { feature: string; uses: number; users: number }[];
  routes?: { route: string; views: number; users: number }[];
  platforms?: { platform: string; events: number; users: number }[];
  heatmap?: { route: string; x: number; y: number; hits: number }[];
  retention?: { active_users: number; returning_users: number; retention_rate: number };
  content?: { total: number; drafts: number; in_review: number; published: number };
};
