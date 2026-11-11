export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  readMinutes: number;
  sections: { heading: string; body: string }[];
};

export const blogPosts: BlogPost[] = [
  {
    slug: "what-to-do-when-a-craving-hits",
    title: "What to do in the first five minutes of a craving",
    excerpt: "A private, practical sequence for creating distance between an urge and an action.",
    readMinutes: 5,
    sections: [
      { heading: "Name the moment", body: "An urge is a temporary body signal, not an instruction. Name what you notice and rate its intensity without judging yourself." },
      { heading: "Change the scene", body: "Stand up, move rooms, drink water, or step outside. A small environment change interrupts the automatic path that keeps a craving moving." },
      { heading: "Ask for company", body: "Use a trusted friend, a peer space, or your Breaksy panic plan. Connection makes the next few minutes easier to carry." },
    ],
  },
  {
    slug: "build-a-quit-plan-that-fits-real-life",
    title: "Build a quit plan that fits real life",
    excerpt: "Turn triggers, routines, and support into a plan you can actually use on a difficult day.",
    readMinutes: 7,
    sections: [
      { heading: "Start with patterns", body: "Write down when, where, and with whom the behavior usually happens. Specific patterns are easier to prepare for than vague promises." },
      { heading: "Choose replacements", body: "Match each common trigger with one small alternative that is available in that exact context." },
      { heading: "Keep the plan editable", body: "A useful plan changes as you learn. Review it after hard moments and keep what worked." },
    ],
  },
  {
    slug: "how-to-recover-after-a-slip",
    title: "A slip is information, not the end",
    excerpt: "How to respond with honesty, safety, and a useful next step after a difficult moment.",
    readMinutes: 6,
    sections: [
      { heading: "Stabilize first", body: "Take care of immediate safety, hydration, rest, and medical support when needed. Reflection can wait until you are steady." },
      { heading: "Review without blame", body: "Look for the trigger, the unmet need, and the point where another option could fit next time." },
      { heading: "Restart small", body: "Choose one action for today. Consistency grows from the next decision, not from punishing the previous one." },
    ],
  },
  {
    slug: "why-private-progress-tracking-helps",
    title: "Why private progress tracking helps",
    excerpt: "A calmer way to notice change without turning recovery into a public performance.",
    readMinutes: 4,
    sections: [
      { heading: "See the trend", body: "A daily check-in reveals patterns that memory misses, especially around mood, sleep, people, and places." },
      { heading: "Protect your pace", body: "Privacy controls let you decide which achievements, streaks, and updates belong only to you." },
      { heading: "Celebrate evidence", body: "Badges and milestones can mark effort without defining your worth or comparing your journey with someone else's." },
    ],
  },
  {
    slug: "support-someone-who-is-quitting",
    title: "How to support someone who is quitting",
    excerpt: "Listen well, reduce shame, and offer help that respects the person's own decisions.",
    readMinutes: 6,
    sections: [
      { heading: "Ask, do not assume", body: "Different moments call for listening, distraction, practical help, or space. Ask what would be useful right now." },
      { heading: "Notice effort", body: "Recognize honest check-ins and small choices, not only streak length." },
      { heading: "Know your limits", body: "Peer support is valuable, but urgent medical or mental-health risk needs qualified professional care." },
    ],
  },
  {
    slug: "design-a-calmer-phone-routine",
    title: "Design a calmer relationship with your phone",
    excerpt: "Reduce automatic checking through environment, friction, and routines that make attention easier to protect.",
    readMinutes: 5,
    sections: [
      { heading: "Remove the first cue", body: "Move high-trigger apps away from the home screen and keep the phone out of reach during one protected routine." },
      { heading: "Create a landing place", body: "Choose a consistent place for your phone during meals, sleep, focused work, and conversations." },
      { heading: "Replace the reach", body: "Prepare a short alternative for idle moments: breathe, stretch, write one line, or message a friend intentionally." },
    ],
  },
];

const topics = [
  ["quit-smoking", "quitting smoking", "smoking"],
  ["quit-vaping", "quitting vaping", "vaping"],
  ["reduce-alcohol", "reducing alcohol", "alcohol"],
  ["phone-balance", "building phone balance", "phone use"],
  ["craving-support", "handling cravings", "cravings"],
  ["relapse-support", "recovering after a slip", "a setback"],
  ["sober-curiosity", "exploring sobriety", "drinking"],
  ["nicotine-free", "living nicotine-free", "nicotine"],
  ["digital-wellbeing", "improving digital wellbeing", "screen time"],
  ["habit-change", "changing a difficult habit", "habit loops"],
  ["recovery-community", "finding recovery community", "isolation"],
  ["support-a-friend", "supporting a friend", "a loved one's recovery"],
] as const;

const contexts = [
  ["first-day", "on the first day", "Make the next choice smaller than the whole journey."],
  ["first-week", "during the first week", "Expect changing energy and keep support close."],
  ["at-work", "at work", "Prepare a private reset that fits into a short break."],
  ["after-work", "after work", "Replace the transition ritual before the old cue arrives."],
  ["weekends", "on weekends", "Give open time a little structure and something to look forward to."],
  ["social-events", "at social events", "Choose your boundary and exit plan before you arrive."],
  ["stress", "during stress", "Lower the body's alarm before asking yourself for a big decision."],
  ["boredom", "during boredom", "Prepare a two-minute action that changes your state."],
  ["travel", "while traveling", "Carry your support plan across changes in routine."],
  ["evenings", "in the evening", "Protect the hour when automatic habits usually begin."],
  ["mornings", "in the morning", "Start with one cue that belongs to your new routine."],
  ["with-friends", "with friends", "Tell one trusted person what support looks like."],
  ["alone", "when alone", "Reduce isolation without forcing yourself to perform."],
  ["after-a-slip", "after a slip", "Use the moment as data and return to safety first."],
  ["strong-urges", "during a strong urge", "Delay action, change location, and let intensity fall."],
  ["poor-sleep", "after poor sleep", "Lower expectations and increase protection around triggers."],
  ["celebrations", "during celebrations", "Plan a reward that supports the life you are building."],
  ["relationships", "in relationships", "Use clear requests instead of expecting others to guess."],
  ["long-term", "for the long term", "Build identity from repeated evidence, not perfection."],
  ["privately", "while keeping it private", "Choose what stays personal and what you share for support."],
] as const;

export const guidePages = topics.flatMap(([topicSlug, topicTitle, subject]) =>
  contexts.map(([contextSlug, contextTitle, lead], index) => ({
    slug: `${topicSlug}-${contextSlug}`,
    title: `${topicTitle[0].toUpperCase()}${topicTitle.slice(1)} ${contextTitle}`,
    description: `Practical, private guidance for ${topicTitle} ${contextTitle}, with a small plan for triggers, support, and reflection.`,
    topicTitle,
    subject,
    contextTitle,
    lead,
    steps: [
      `Notice the specific cue connected with ${subject} ${contextTitle}.`,
      `Choose one action that adds ten minutes between the cue and the old response.`,
      `Record what helped, then adjust your Breaksy plan without judging the result.`,
    ],
    index,
  })),
);

export const guideBySlug = (slug: string) => guidePages.find((item) => item.slug === slug);
