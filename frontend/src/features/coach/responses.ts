import { CoachMessage, CoachProfile, CoachTopic } from "./types";

type Reply = { content: string; responseKey: string; topic: CoachTopic };
type ReplyBuilder = (habit: string, reason: string) => string;

const TOPIC_PATTERNS: [CoachTopic, RegExp][] = [
  ["safety", /suicid|kill myself|hurt myself|overdose|can't go on|cannot go on/i],
  ["relapse", /relaps|slipped|used again|smoked again|drank again|vaped again|messed up|failed/i],
  ["craving", /crav|urge|smok|cigarette|nicotine|vape|drink|alcohol|tempt/i],
  ["stress", /stress|anxi|panic|overwhelm|angry|upset|sad|rough|hard day/i],
  ["motivation", /motivat|why bother|give up|keep going|inspire/i],
  ["routine", /coffee|meal|morning|after work|habit|routine|drive|break/i],
  ["social", /friend|party|social|cowork|partner|family|everyone else/i],
  ["sleep", /sleep|tired|awake|insomnia|night/i],
];

const RESPONSES: Record<CoachTopic, ReplyBuilder[]> = {
  craving: [
    (habit) => `That ${habit} urge is real, but it is a wave, not an instruction. Change rooms, drink something cold, and set a five-minute timer. How strong is the urge from 1 to 10?`,
    () => "Let’s shrink this to the next 90 seconds. Breathe out longer than you breathe in, unclench your hands, and name five things you can see. What happened just before the urge started?",
    (habit) => `Put distance between you and ${habit}: move it out of reach, step outside or into another room, and text one safe person. Can you delay the decision for ten minutes?`,
    () => "You do not have to win the whole day right now. Sip water slowly, take ten steady steps, and notice whether this is hunger, stress, boredom, or a cue. Which one fits best?",
  ],
  relapse: [
    () => "Thank you for telling me. A lapse is information, not a verdict. Make the area safe, discard what is left, drink water, and write down the trigger in one sentence. Are you safe right now?",
    () => "This does not erase the work you have done. Pause the shame loop and look only at the chain: where you were, what you felt, and what made access easy. Which link can we change for next time?",
    (habit) => `Restarting can begin with one practical move: remove access to ${habit}, contact someone supportive, and plan the next hour. What support can you reach in the next five minutes?`,
  ],
  stress: [
    () => "Your system sounds overloaded. Put both feet down, breathe out slowly three times, then choose one task that can wait. What is the smallest pressure we can remove right now?",
    () => "Let’s create a little space before any decision. Step away from the trigger, loosen your jaw and shoulders, and take a two-minute walk or stretch. Do you need calming, a plan, or simply to be heard?",
    () => "Stress can make an old habit feel urgent. Write the problem in one sentence, circle what you control today, and do only the first tiny action. What part is actually within your control?",
  ],
  motivation: [
    (_habit, reason) => `You chose this because ${reason}. Make that reason visible, then complete one small proof of progress: water, a short walk, or messaging support. Which proof feels doable now?`,
    () => "Motivation rises and falls; a prepared next step is more reliable. Make today’s goal simply reaching bedtime without the next use. What moment today needs a specific plan?",
    () => "You have already interrupted the automatic pattern by opening this conversation. Choose one action your future self will notice in ten minutes. What will it be?",
  ],
  routine: [
    (habit) => `That routine has been paired with ${habit} for a long time, so change the sequence rather than relying on willpower. Use a different seat, drink, or route, then leave when you finish. Which part can you swap today?`,
    () => "Cues lose power when the script changes. Before the usual moment, prepare water or gum, set a five-minute task, and move to a different place afterward. What is the strongest cue in this routine?",
    () => "Plan the transition, not just the trigger: decide where your hands go, what you sip, and what you do for the next three minutes. Which replacement is already available?",
  ],
  social: [
    () => "Social pressure is easier with a prepared line: “No thanks, I’m taking a break.” Keep a drink in hand, stay near one supportive person, and give yourself permission to leave early. Who can be your ally?",
    () => "You do not owe anyone a long explanation. Decide your one-sentence answer, your exit time, and how you will get home before you arrive. Which part of the situation worries you most?",
    () => "Protecting your progress is not being difficult. Move away from where people are using, contact someone who knows your goal, and check in again in ten minutes. Can you create that distance now?",
  ],
  sleep: [
    () => "A tired brain asks for quick relief. Lower the lights, put the phone out of reach for ten minutes, and do slow breathing without trying to force sleep. Is the bigger problem restlessness or a craving?",
    () => "Keep tonight simple: water nearby, no decisions in bed, and one quiet activity until your eyes feel heavy. What usually wakes or unsettles you at this time?",
    () => "Exhaustion can magnify urges. Delay action until after a glass of water and ten minutes lying or sitting somewhere calm. What would make the room feel safer and quieter?",
  ],
  safety: [
    () => "I’m really glad you said this. Please move away from anything you could use to hurt yourself and contact local emergency services or a crisis line now. If you can, call or sit with someone you trust and tell them plainly that you need immediate support. Are you in immediate danger?",
    () => "Your immediate safety matters more than handling this alone. Call local emergency services or a crisis line, unlock the door if help is coming, and ask a trusted person to stay with you. Can you make that call now?",
  ],
  general: [
    () => "I’m here with you, without judgment. Tell me what happened in the last ten minutes, then we can choose one small next step together.",
    () => "We can take this one piece at a time. Would it help most to calm the feeling, make a practical plan, or talk through what happened?",
    (_habit, reason) => `Let’s reconnect with what matters: ${reason}. What is one choice in the next five minutes that would support that reason?`,
    () => "You do not need the perfect words. Name the feeling, the trigger, and what you need next; even one of those is enough to begin.",
  ],
};

function topicFor(text: string): CoachTopic {
  return TOPIC_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? "general";
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function labelHabit(profile?: CoachProfile) {
  const first = profile?.quitTypes?.[0]?.toLowerCase();
  if (first === "smoking") return "smoking";
  if (first === "alcohol") return "drinking";
  if (first === "vaping") return "vaping";
  return first || "old habit";
}

export function buildCoachReply(text: string, history: CoachMessage[], profile: CoachProfile | undefined, dayKey: string): Reply {
  const topic = topicFor(text);
  const builders = RESPONSES[topic];
  const recentKeys = new Set(history.filter((message) => message.role === "assistant").slice(-5).map((message) => message.responseKey));
  const start = stableHash(`${dayKey}:${topic}:${text.trim().toLowerCase()}`) % builders.length;
  let index = start;
  for (let offset = 0; offset < builders.length; offset += 1) {
    const candidate = (start + offset) % builders.length;
    if (!recentKeys.has(`${topic}-${candidate}`)) {
      index = candidate;
      break;
    }
  }

  const habit = labelHabit(profile);
  const reason = profile?.reasons?.find((value) => value.trim())?.trim().toLowerCase() || "your health and freedom matter";
  let content = builders[index](habit, reason);
  if ((topic === "craving" || topic === "relapse" || topic === "routine") && !content.toLowerCase().includes(habit)) {
    const name = profile?.displayName?.trim();
    const prefix = name ? `${name}, for your ${habit} goal: ` : `For your ${habit} goal: `;
    content = `${prefix}${content.charAt(0).toLowerCase()}${content.slice(1)}`;
  }
  return { content, responseKey: `${topic}-${index}`, topic };
}
