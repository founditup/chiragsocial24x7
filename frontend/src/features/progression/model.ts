export const DAY_MS = 86_400_000;
export const XP_PER_LEVEL = 250;

export const FOXY_LEVELS = [
  { level: 1, stage: "newbie", label: "Newbie", minXp: 0, unlock: "A clean start" },
  { level: 2, stage: "rookie", label: "Rookie", minXp: 100, unlock: "Blue star cap" },
  { level: 3, stage: "fighter", label: "Fighter", minXp: 500, unlock: "Teal hoodie" },
  { level: 4, stage: "champ", label: "Champ", minXp: 1500, unlock: "Gold chain and shades" },
  { level: 5, stage: "legendary", label: "Legendary", minXp: 5000, unlock: "Golden cape and aura" },
] as const;

export type FoxyLevel = (typeof FOXY_LEVELS)[number]["level"];
export type FoxyStage = (typeof FOXY_LEVELS)[number]["stage"];

export function getFoxyEvolution(xp: number) {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const index = FOXY_LEVELS.findLastIndex((item) => safeXp >= item.minXp);
  const current = FOXY_LEVELS[Math.max(0, index)];
  const next = FOXY_LEVELS[index + 1] ?? null;
  const span = next ? next.minXp - current.minXp : 1;
  const earned = safeXp - current.minXp;
  return {
    ...current,
    xp: safeXp,
    next,
    progress: next ? Math.min(1, earned / span) : 1,
    xpIntoLevel: earned,
    xpForNextLevel: next ? span : 0,
    xpRemaining: next ? Math.max(0, next.minXp - safeXp) : 0,
  };
}

export type MilestoneState = "completed" | "current" | "upcoming";

export type ProgressMilestone = {
  day: number;
  label: string;
  title: string;
  description: string;
  state: MilestoneState;
  progress: number;
  daysRemaining: number;
  xpReward: number;
  coinReward: number;
};

const BASE_MILESTONES = [
  [1, "Day 1", "First brave day", "You began making space for a different routine."],
  [3, "3 days", "Early reset", "The first intense physical adjustment period is behind you."],
  [7, "1 week", "A full week", "Seven days of learning your patterns and choosing your goal."],
  [14, "2 weeks", "New rhythm", "Your coping tools are becoming easier to reach for."],
  [30, "1 month", "Month maker", "A month of evidence that change can become a routine."],
  [60, "2 months", "Steady ground", "Your new routines have had time to take root."],
  [90, "3 months", "Quarter-year", "Three months of choices now form a meaningful chapter."],
  [120, "4 months", "Four-month foundation", "You are building on practiced skills, not willpower alone."],
  [180, "6 months", "Half-year horizon", "Six months marks a powerful long-term recovery milestone."],
  [365, "1 year", "Year of you", "A full year of progress deserves real recognition."],
] as const;

export function getQuitDays(quitDate?: string | null, now = new Date()): number {
  if (!quitDate) return 0;
  const start = new Date(quitDate);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / DAY_MS));
}

export function buildProgressMilestones(days: number): ProgressMilestone[] {
  const fullYears = Math.floor(days / 365);
  const finalYear = Math.max(2, fullYears + 1);
  const subsequent = Array.from({ length: finalYear - 1 }, (_, index) => {
    const year = index + 2;
    return [year * 365, `${year} years`, `${year}-year legacy`, `Your journey keeps growing beyond the first year.`] as const;
  });
  const source = [...BASE_MILESTONES, ...subsequent];
  const nextIndex = source.findIndex(([day]) => day > days);

  return source.map(([day, label, title, description], index) => {
    const previousDay = index === 0 ? 0 : source[index - 1][0];
    const completed = days >= day;
    const current = !completed && index === nextIndex;
    const reward = day <= 7 ? { xp: 20, coins: 5 } : day <= 30 ? { xp: 50, coins: 15 } : day <= 120 ? { xp: 100, coins: 25 } : day <= 365 ? { xp: 200, coins: 60 } : { xp: 300, coins: 100 };
    return {
      day,
      label,
      title,
      description,
      state: completed ? "completed" : current ? "current" : "upcoming",
      progress: completed ? 1 : current ? Math.max(0, Math.min(1, (days - previousDay) / Math.max(1, day - previousDay))) : 0,
      daysRemaining: Math.max(0, day - days),
      xpReward: reward.xp,
      coinReward: reward.coins,
    };
  });
}

export type SevenDayStep = {
  day: number;
  title: string;
  focus: string;
  action: string;
  fallback: string;
};

const triggerStrategies: Record<string, { action: string; fallback: string }> = {
  coffee: { action: "Change the drink or the place you have it, and pair it with water.", fallback: "Delay for five minutes and walk away from the usual cue." },
  "after meal": { action: "Stand up after eating, brush your teeth, and take a short walk.", fallback: "Move to another room and take ten slow breaths." },
  "work stress": { action: "Schedule a two-minute breathing reset before your busiest period.", fallback: "Name the stress, drink water, and message a support person." },
  stress: { action: "Use a two-minute breathing reset before the pressure peaks.", fallback: "Change location and focus only on getting through the next five minutes." },
  party: { action: "Tell one trusted person your plan and keep an alcohol-free drink in hand.", fallback: "Step outside, text your support person, or leave early without guilt." },
  alcohol: { action: "Choose an alcohol-free option and decide your exit time before you arrive.", fallback: "Leave the setting and protect tomorrow's goal." },
  driving: { action: "Prepare water, gum, and a different route or playlist before driving.", fallback: "Pull over safely and complete a one-minute grounding exercise." },
  "alone at home": { action: "Plan a specific activity for the quiet period and keep cues out of reach.", fallback: "Call someone or move to a shared/public space for ten minutes." },
  "friends smoking": { action: "Tell friends what support looks like and keep physical distance from the cue.", fallback: "Step away briefly and return only when the urge has eased." },
};

function strategyFor(trigger: string) {
  return triggerStrategies[trigger.toLowerCase()] ?? {
    action: `Plan a small change in routine when ${trigger.toLowerCase()} appears.`,
    fallback: "Delay for five minutes, drink water, breathe slowly, and change location.",
  };
}

export function buildSevenDayPlan(input: {
  triggers: string[];
  highRiskTimes: string[];
  reasons: string[];
  copingActions: string[];
}): SevenDayStep[] {
  const triggers = input.triggers.length ? input.triggers : ["your usual trigger"];
  const reason = input.reasons[0] || "the life you want to build";
  const risk = input.highRiskTimes[0] || "your highest-risk time";
  const coping = input.copingActions[0] || "take ten slow breaths and change location";
  const primary = strategyFor(triggers[0]);
  const secondary = strategyFor(triggers[1] || triggers[0]);

  return [
    { day: 1, title: "Clear the path", focus: `Protect ${reason.toLowerCase()}.`, action: `Remove easy access to cues and write down why ${reason.toLowerCase()} matters today.`, fallback: primary.fallback },
    { day: 2, title: `Rehearse for ${triggers[0]}`, focus: "Practice before the urge arrives.", action: primary.action, fallback: primary.fallback },
    { day: 3, title: "Protect the difficult window", focus: risk, action: `Block ten minutes around ${risk} and use this action: ${coping}.`, fallback: "Reduce the plan to one safe next step and ask someone for support." },
    { day: 4, title: `Change the ${triggers[1] || triggers[0]} pattern`, focus: "Replace, do not simply remove.", action: secondary.action, fallback: secondary.fallback },
    { day: 5, title: "Build a support bridge", focus: "Make help easy to reach.", action: "Tell one person exactly what to say or do when you message during a craving.", fallback: "Use an anonymous support space or write the message in your journal first." },
    { day: 6, title: "Repeat what worked", focus: "Turn evidence into a routine.", action: `Repeat your most useful coping action: ${coping}. Note what made it effective.`, fallback: "Choose the easiest strategy from the week and make it smaller." },
    { day: 7, title: "Review without judgment", focus: "Keep learning, whatever the week looked like.", action: `Review ${triggers.join(", ")} and choose one adjustment for next week. Celebrate showing up.`, fallback: "A setback is information. Update the plan and begin the next choice." },
  ];
}

export const ECONOMY_ACTIONS = [
  { title: "Daily check-in", xp: 25, coins: 10, icon: "checkmark-circle-outline" as const },
  { title: "Progress selfie", xp: 20, coins: 5, icon: "camera-outline" as const },
  { title: "Daily game reward", xp: 30, coins: 10, icon: "game-controller-outline" as const },
  { title: "Daily reset challenge", xp: 100, coins: 25, icon: "leaf-outline" as const },
];
