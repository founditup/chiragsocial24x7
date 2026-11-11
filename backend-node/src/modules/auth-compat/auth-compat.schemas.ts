import { z } from 'zod';

const email = z.email().trim().toLowerCase().max(254);

export const registerBody = z.strictObject({
  email,
  password: z.string()
    .min(8, 'Password must contain at least 8 characters')
    .max(72, 'Password must contain at most 72 characters')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain a special character')
    .refine((value) => !/\s/.test(value), 'Password must not contain whitespace'),
  username: z.string()
    .transform((value) => value.trim().toLowerCase().replace(/\s+/g, ''))
    .pipe(z.string().min(3).max(20).regex(/^[a-z0-9_]+$/, 'Username may contain only letters, numbers, and underscores')),
  display_name: z.string().trim().min(1).max(40)
});

export const loginBody = z.strictObject({
  email,
  password: z.string().min(1).max(1_024)
});

export type RegisterBody = z.infer<typeof registerBody>;
export type LoginBody = z.infer<typeof loginBody>;
