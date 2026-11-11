import { z } from 'zod';

export const challengeTypeSchema = z.enum(['streak', 'cravings', 'money']);

export const createChallengeBody = z.strictObject({
  title: z.string().trim().min(1).max(60),
  type: z.string().trim().default('streak'),
  duration_days: z.number().int().min(1).max(90).default(7)
});

export const challengeParams = z.strictObject({
  challengeId: z.uuid()
});

export type ChallengeType = z.infer<typeof challengeTypeSchema>;
