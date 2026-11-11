import AsyncStorage from "@react-native-async-storage/async-storage";

type GuideContext = {
  userId: string;
  prompt: string;
  streakDays: number;
  level: number;
  runBest: number;
  crushBest: number;
};

type GuideTurn = { prompt: string; response: string; createdAt: string };

const key = (userId: string) => `breaksy.play-guide.v1:${userId}`;

export async function loadPlayGuideHistory(userId: string): Promise<GuideTurn[]> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function askPlayGuide(context: GuideContext) {
  const prompt = context.prompt.trim();
  if (!prompt) throw new Error("Tell the guide what kind of reset you need.");
  const history = await loadPlayGuideHistory(context.userId);
  await new Promise((resolve) => setTimeout(resolve, 320));
  const lower = prompt.toLowerCase();
  const game = /focus|think|slow|calm|match/.test(lower) ? "Craving Crush" : "Breaksy Run";
  const duration = /strong|intense|restless|urge|craving/.test(lower) ? "five" : "three";
  const progress = context.streakDays > 0
    ? `You already have ${context.streakDays} day${context.streakDays === 1 ? "" : "s"} of evidence that urges pass.`
    : "Starting small is enough for this moment.";
  const previous = history.at(-1)?.response ?? "";
  const closers = [
    "When the round ends, drink some water and name the next safe action out loud.",
    "After the round, move to a different room before deciding what to do next.",
    "Use the finish screen as a pause: breathe out slowly, then choose one useful next step.",
  ];
  const closer = closers.find((item) => !previous.includes(item)) ?? closers[history.length % closers.length];
  const response = `${game} fits this moment. Play for ${duration} minutes with one goal: notice the urge without acting on it. ${progress} ${closer}`;
  const next = [...history.slice(-9), { prompt, response, createdAt: new Date().toISOString() }];
  await AsyncStorage.setItem(key(context.userId), JSON.stringify(next));
  return response;
}

