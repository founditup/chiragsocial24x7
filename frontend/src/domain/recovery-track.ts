export const RECOVERY_TRACKS = ["smoking", "vaping", "alcohol"] as const;
export type RecoveryTrack = (typeof RECOVERY_TRACKS)[number];

export type RecoveryTrackContent = {
  key: RecoveryTrack;
  label: string;
  habitLabel: string;
  freedomLabel: string;
  unit: string;
  urgeAction: string;
  onboardingSubtitle: string;
  triggers: string[];
  coachPrompts: string[];
  journalPrompt: string;
  panicTitle: string;
  panicBody: string;
  safetyNote?: string;
};

export const RECOVERY_CONTENT: Record<RecoveryTrack, RecoveryTrackContent> = {
  smoking: {
    key: "smoking",
    label: "Smoking",
    habitLabel: "cigarette",
    freedomLabel: "smoke-free",
    unit: "cigarettes",
    urgeAction: "I WANT TO SMOKE",
    onboardingSubtitle: "Build a smoke-free plan around cigarettes and nicotine cues",
    triggers: ["Coffee", "After meals", "Work stress", "Driving", "Friends smoking", "Alcohol", "Boredom", "Morning routine"],
    coachPrompts: ["I want a cigarette", "Help me handle a smoking trigger", "Motivate my smoke-free goal", "I had a smoking slip"],
    journalPrompt: "What made smoking feel tempting today, and what helped you create distance from it?",
    panicTitle: "Let the cigarette urge peak and pass",
    panicBody: "Change your setting, slow your breathing, and give the nicotine urge one minute without acting on it.",
  },
  vaping: {
    key: "vaping",
    label: "Vaping",
    habitLabel: "vape",
    freedomLabel: "vape-free",
    unit: "vape sessions",
    urgeAction: "I WANT TO VAPE",
    onboardingSubtitle: "Build a vape-free plan around devices, nicotine urges and routines",
    triggers: ["Phone use", "Gaming", "Driving", "Boredom", "Seeing others vape", "After meals", "Device nearby", "Nicotine urge"],
    coachPrompts: ["I want to vape", "Help me put distance from my device", "Motivate my vape-free goal", "I had a vaping slip"],
    journalPrompt: "When did you reach for your vape automatically today, and what could replace that motion next time?",
    panicTitle: "Put space between you and the vape",
    panicBody: "Move the device out of reach, take a slow breath, and let the automatic hand-to-mouth loop loosen.",
  },
  alcohol: {
    key: "alcohol",
    label: "Alcohol",
    habitLabel: "drink",
    freedomLabel: "alcohol-free",
    unit: "drinks",
    urgeAction: "I WANT TO DRINK",
    onboardingSubtitle: "Build an alcohol-free plan around social, emotional and routine cues",
    triggers: ["After work", "Social events", "Being offered a drink", "Stress", "Celebrations", "Loneliness", "Evening routine", "Alcohol at home"],
    coachPrompts: ["I want a drink", "Help me plan for an alcohol trigger", "Motivate my alcohol-free goal", "I had a drinking slip"],
    journalPrompt: "What situation made alcohol feel appealing today, and what support or exit plan would protect you next time?",
    panicTitle: "Protect the next sober choice",
    panicBody: "Step away from alcohol, contact someone you trust, and focus only on the safest next ten minutes.",
    safetyNote: "If you drink heavily or may be physically dependent, sudden withdrawal can be dangerous. Seek medical guidance before stopping, and use emergency care for severe symptoms.",
  },
};

export function recoveryTrack(value?: string[] | string | null): RecoveryTrack {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === "vaping" || candidate === "alcohol" ? candidate : "smoking";
}

export function recoveryContent(value?: string[] | string | null) {
  return RECOVERY_CONTENT[recoveryTrack(value)];
}
