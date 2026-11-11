export type Milestone = Readonly<{ days: number; title: string; icon: string }>;
export type HealthMilestone = Readonly<{ minutes: number; label: string; title: string; desc: string }>;

export const QUOTES = [
  "Every day you don't quit yourself, you quit the addiction.",
  "You didn't come this far to only come this far.",
  'Cravings are waves. You are the ocean.',
  'One day at a time. One breath at a time.',
  'Your future self is already thanking you.',
  'Progress, not perfection.',
  'The urge lasts minutes. The pride lasts forever.',
  'Healing is happening inside you right now.',
  'You are stronger than your strongest craving.',
  'Small steps every day build unstoppable momentum.',
  'Freedom tastes better than any habit.',
  'Every craving you beat rewires your brain for good.',
  "You're not giving something up. You're getting your life back.",
  'Be proud of every hour. They add up to a new you.',
  'Your lungs, heart, and wallet are cheering for you.'
] as const;

export const MILESTONES: readonly Milestone[] = [
  { days: 1, title: 'First Light', icon: 'sunny' },
  { days: 3, title: 'Steady Spark', icon: 'flash' },
  { days: 7, title: 'Week One', icon: 'flame' },
  { days: 14, title: 'Two Week Trail', icon: 'trail-sign' },
  { days: 21, title: 'New Rhythm', icon: 'musical-notes' },
  { days: 30, title: 'Month Maker', icon: 'trophy' },
  { days: 60, title: 'Momentum', icon: 'rocket' },
  { days: 90, title: 'Quarter Year', icon: 'ribbon' },
  { days: 180, title: 'Half Year', icon: 'star' },
  { days: 365, title: 'Year of You', icon: 'diamond' }
];

export const CRAVING_BADGES = [
  { count: 1, title: 'First Wave', icon: 'water' },
  { count: 5, title: 'Calm Five', icon: 'leaf' },
  { count: 10, title: 'Ten Strong', icon: 'fitness' },
  { count: 25, title: 'Pattern Breaker', icon: 'shield-checkmark' },
  { count: 50, title: 'Iron Will', icon: 'medal' },
  { count: 100, title: 'Century Calm', icon: 'infinite' }
] as const;

export const XP_BADGES = [
  { count: 100, title: 'Getting Started', icon: 'sparkles' },
  { count: 250, title: 'Explorer', icon: 'compass' },
  { count: 500, title: 'Builder', icon: 'construct' },
  { count: 1000, title: 'Pathfinder', icon: 'map' },
  { count: 2500, title: 'Beacon', icon: 'bulb' },
  { count: 5000, title: 'Breaksy Legend', icon: 'planet' }
] as const;

export const HEALTH_TIMELINES: Readonly<Record<string, readonly HealthMilestone[]>> = {
  smoking: [
    { minutes: 20, label: '20 Minutes', title: 'Heart rate returns to normal', desc: 'Your pulse and blood pressure begin to drop back to healthy levels.' },
    { minutes: 480, label: '8 Hours', title: 'Carbon monoxide decreases', desc: 'Oxygen levels in your blood rise back to normal.' },
    { minutes: 1440, label: '24 Hours', title: 'Nicotine leaves body', desc: 'Your body has cleared most nicotine. The hardest part is starting now - and you did.' },
    { minutes: 2880, label: '48 Hours', title: 'Taste improves', desc: 'Nerve endings regrow. Food starts tasting amazing again.' },
    { minutes: 4320, label: '72 Hours', title: 'Breathing improves', desc: 'Bronchial tubes relax, breathing feels easier and energy rises.' },
    { minutes: 20160, label: '2 Weeks', title: 'Blood circulation improves', desc: 'Walking and exercise feel noticeably easier.' },
    { minutes: 43200, label: '1 Month', title: 'Lung function improves', desc: 'Lung capacity increases up to 30%. Coughing decreases.' },
    { minutes: 129600, label: '3 Months', title: 'Cravings reduce', desc: 'Your brain chemistry is rebalancing. Urges get weaker and rarer.' },
    { minutes: 259200, label: '6 Months', title: 'Cough decreases', desc: 'Airways are healing. Stress handling without smoking feels natural.' },
    { minutes: 525600, label: '1 Year', title: 'Heart disease risk halves', desc: 'Your risk of coronary heart disease is half that of a smoker.' },
    { minutes: 2628000, label: '5 Years', title: 'Stroke risk decreases', desc: 'Stroke risk falls to that of a non-smoker.' },
    { minutes: 5256000, label: '10 Years', title: 'Lung cancer risk greatly reduced', desc: 'Lung cancer death risk is about half that of a smoker.' },
    { minutes: 7884000, label: '15 Years', title: 'Risk similar to non-smoker', desc: 'Your heart disease risk matches someone who never smoked. Full circle.' }
  ],
  vaping: [
    { minutes: 20, label: '20 Minutes', title: 'Heart rate normalizes', desc: 'Your heart rate and blood pressure start dropping.' },
    { minutes: 1440, label: '24 Hours', title: 'Nicotine leaves body', desc: 'Most nicotine has been cleared from your system.' },
    { minutes: 2880, label: '48 Hours', title: 'Taste & smell sharpen', desc: 'Your senses begin recovering from vapor exposure.' },
    { minutes: 4320, label: '72 Hours', title: 'Breathing eases', desc: 'Airway inflammation reduces, breathing feels lighter.' },
    { minutes: 10080, label: '1 Week', title: 'Circulation improves', desc: 'Blood flow and oxygen delivery improve throughout your body.' },
    { minutes: 43200, label: '1 Month', title: 'Lung irritation reduces', desc: 'Coughing and throat irritation drop significantly.' },
    { minutes: 129600, label: '3 Months', title: 'Lung function improves', desc: 'Lung capacity noticeably increases.' },
    { minutes: 259200, label: '6 Months', title: 'Cravings fade', desc: 'Nicotine urges become rare and easy to dismiss.' },
    { minutes: 525600, label: '1 Year', title: 'Heart risk drops', desc: 'Cardiovascular risk is dramatically lower than a year ago.' }
  ],
  alcohol: [
    { minutes: 720, label: '12 Hours', title: 'Blood sugar stabilizes', desc: 'Your body begins rebalancing blood sugar levels.' },
    { minutes: 1440, label: '24 Hours', title: 'Body detoxifies', desc: 'Your liver is actively clearing alcohol byproducts.' },
    { minutes: 4320, label: '72 Hours', title: 'Sleep quality improves', desc: 'Deep sleep cycles start returning to normal.' },
    { minutes: 10080, label: '1 Week', title: 'Skin hydration improves', desc: 'Better hydration shows - skin looks fresher.' },
    { minutes: 20160, label: '2 Weeks', title: 'Liver fat reduces', desc: 'Liver fat can drop up to 15% - healing has begun.' },
    { minutes: 43200, label: '1 Month', title: 'Blood pressure improves', desc: 'Blood pressure and heart health measurably improve.' },
    { minutes: 129600, label: '3 Months', title: 'Energy & focus improve', desc: 'Mental clarity, mood and energy are noticeably better.' },
    { minutes: 259200, label: '6 Months', title: 'Liver function recovers', desc: 'Your liver has significantly regenerated.' },
    { minutes: 525600, label: '1 Year', title: 'Cancer risk reduces', desc: 'Risk of alcohol-related cancers and heart disease drops.' },
    { minutes: 2628000, label: '5 Years', title: 'Heart risk drops greatly', desc: 'Long-term disease risk approaches that of a non-drinker.' }
  ]
};
