// Breaksy design tokens.

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 6, md: 8, lg: 8, pill: 999 };

export const elevation = {
  low: { boxShadow: "0 2px 8px rgba(19,35,31,0.05)", elevation: 1 },
  medium: { boxShadow: "0 8px 24px rgba(19,35,31,0.08)", elevation: 3 },
  high: { boxShadow: "0 18px 44px rgba(19,35,31,0.13)", elevation: 7 },
};

export const fonts = {
  regular: "Jakarta",
};

export type ThemeColors = {
  surface: string;
  surfaceSecondary: string;
  surfaceTertiary: string;
  onSurface: string;
  onSurfaceSecondary: string;
  muted: string;
  brand: string;
  onBrand: string;
  brandSecondary: string;
  streak: string;
  success: string;
  warning: string;
  error: string;
  border: string;
  card: string;
  tabBar: string;
};

export const lightColors: ThemeColors = {
  surface: "#FFFFFF",
  surfaceSecondary: "#F5F7F6",
  surfaceTertiary: "#EAF5F1",
  onSurface: "#15201D",
  onSurfaceSecondary: "#45534F",
  muted: "#74807C",
  brand: "#167C68",
  onBrand: "#FFFFFF",
  brandSecondary: "#4B70B5",
  streak: "#F07A5A",
  success: "#29996B",
  warning: "#CF8A27",
  error: "#D64D55",
  border: "rgba(26,48,42,0.10)",
  card: "#FFFFFF",
  tabBar: "rgba(255,255,255,0.96)",
};

export const darkColors: ThemeColors = {
  surface: "#101719",
  surfaceSecondary: "#151E21",
  surfaceTertiary: "#203532",
  onSurface: "#F8FAFC",
  onSurfaceSecondary: "#CBD5E1",
  muted: "#94A3B8",
  brand: "#40C7A5",
  onBrand: "#FFFFFF",
  brandSecondary: "#65B9E8",
  streak: "#FF8B70",
  success: "#34D399",
  warning: "#FBBF24",
  error: "#F87171",
  border: "rgba(255,255,255,0.11)",
  card: "#1A2427",
  tabBar: "rgba(20,29,32,0.96)",
};

export const QUIT_TYPES = [
  { key: "smoking", label: "Smoking", emoji: "🚭", unit: "cigarettes" },
  { key: "alcohol", label: "Alcohol", emoji: "🍺", unit: "drinks" },
  { key: "vaping", label: "Vaping", emoji: "💨", unit: "sessions" },
];

export const QUIT_REASONS = [
  "For my family",
  "To save money",
  "For better health",
  "For my children",
  "To improve fitness",
  "To live longer",
  "Stress reduction",
];

export const EMOTIONS = ["Stressed", "Anxious", "Bored", "Sad", "Angry", "Happy", "Tired", "Social pressure"];
export const TRIGGERS = ["After meal", "Coffee", "Work stress", "Party", "Driving", "Alone at home", "Friends smoking", "Alcohol"];
export const MOOD_EMOJIS = ["😞", "😕", "😐", "🙂", "😄"];
