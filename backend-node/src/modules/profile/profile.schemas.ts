import { z } from 'zod';

const trimmed = (maximum: number) => z.string().trim().max(maximum);

export const onboardingBody = z.strictObject({
  quit_types: z.array(z.enum(['smoking', 'alcohol', 'vaping'])).min(1).max(3)
    .refine((values) => new Set(values).size === values.length, 'Quit types must be unique'),
  age: z.number().int().min(13).max(120).nullable().default(null),
  gender: trimmed(40).default(''),
  country: trimmed(100).default(''),
  daily_count: z.number().int().min(0).max(10_000).default(0),
  cost_per_day: z.number().finite().min(0).max(9_999_999_999.99).default(0),
  years_addicted: z.number().int().min(0).max(120).default(0),
  reasons: z.array(trimmed(100).pipe(z.string().min(1))).max(20).default([])
    .refine((values) => new Set(values).size === values.length, 'Reasons must be unique'),
  triggers: z.array(trimmed(100).pipe(z.string().min(1))).max(20).default([])
    .refine((values) => new Set(values).size === values.length, 'Triggers must be unique'),
  high_risk_time: trimmed(40).default(''),
  previous_attempt: trimmed(2000).default(''),
  quit_date: z.iso.datetime({ offset: true })
}).superRefine((body, context) => {
  const timestamp = Date.parse(body.quit_date);
  if (timestamp > Date.now() + 5 * 60_000) {
    context.addIssue({ code: 'custom', path: ['quit_date'], message: 'Quit date cannot be in the future' });
  }
});

const avatar = z.union([
  z.url({ protocol: /^https?$/ }).max(2_048),
  z.string().max(900_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
]);

export const profileUpdateBody = z.strictObject({
  display_name: trimmed(40).pipe(z.string().min(1)).optional(),
  bio: trimmed(500).optional(),
  avatar: avatar.nullable().optional(),
  country: trimmed(100).optional()
}).refine((body) => Object.keys(body).length > 0, 'At least one profile field is required');

export const privacyUpdateBody = z.strictObject({
  profile_visibility: z.enum(['public', 'friends', 'private']).optional(),
  post_visibility: z.enum(['public', 'friends', 'private']).optional(),
  show_streak: z.boolean().optional(),
  show_money: z.boolean().optional(),
  show_badges: z.boolean().optional(),
  allow_requests: z.boolean().optional(),
  show_online: z.boolean().optional(),
  show_last_seen: z.boolean().optional(),
  allow_chat: z.boolean().optional()
}).refine((body) => Object.keys(body).length > 0, 'At least one privacy field is required');

export type OnboardingBody = z.infer<typeof onboardingBody>;
export type ProfileUpdateBody = z.infer<typeof profileUpdateBody>;
export type PrivacyUpdateBody = z.infer<typeof privacyUpdateBody>;
