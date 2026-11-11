import { z } from 'zod';

export const userParams = z.object({ userId: z.uuid() });
export const postParams = z.object({ postId: z.uuid() });
export const commentParams = z.object({ postId: z.uuid(), commentId: z.uuid() });
export const searchQuery = z.object({ q: z.string().trim().max(40).default('') });
export const friendRequestBody = z.object({ user_id: z.uuid() });
export const friendRespondBody = z.object({ request_id: z.uuid(), accept: z.boolean() });
const MAX_COMMUNITY_IMAGE_LENGTH = Math.ceil((700 * 1024) / 3) * 4 + 128;
export const postBody = z.object({
  text: z.string().trim().max(2000).default(''),
  image: z.string().max(MAX_COMMUNITY_IMAGE_LENGTH).optional(),
  visibility: z.enum(['public', 'friends', 'private']).default('public')
}).refine((body) => body.text.length > 0 || Boolean(body.image), 'A story or photo is required');
export const commentBody = z.object({ text: z.string().trim().min(1).max(500) });
export const reportBody = z.object({
  user_id: z.uuid(),
  reason: z.string().trim().min(1).max(60),
  details: z.string().trim().max(500).default('')
});
