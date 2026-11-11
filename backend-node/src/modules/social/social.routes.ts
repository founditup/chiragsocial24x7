import { randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { FastifyInstance } from 'fastify';
import type { ZodType } from 'zod';

import { createAuthGuard } from '../../auth.js';
import type { Config } from '../../config.js';
import { AppError } from '../../errors.js';
import { achievements } from '../recovery/domain.js';
import { failDatabase, userDatabase } from './social.db.js';
import { commentBody, commentParams, friendRequestBody, friendRespondBody, postBody, postParams, reportBody, searchQuery, userParams } from './social.schemas.js';
import { PROFILE_SELECT, blocked, canonical, card, friendIds, getProfile, getProfiles, privacy, relationships, saved, type Profile } from './social.service.js';

const COMMUNITY_BUCKET = 'qb-community';
const COMMUNITY_URL_TTL_SECONDS = 3600;
const MAX_COMMUNITY_IMAGE_BYTES = 700 * 1024;
const COMMUNITY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

function communityImage(value: string | undefined) {
  if (!value) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) throw new AppError(400, 'INVALID_MEDIA', 'Community photos must be JPEG, PNG, or WebP images');
  const mime = match[1]!.toLowerCase() as keyof typeof COMMUNITY_MIME;
  const bytes = Buffer.from(match[2]!, 'base64');
  if (!bytes.length || bytes.length > MAX_COMMUNITY_IMAGE_BYTES) throw new AppError(413, 'MEDIA_TOO_LARGE', 'Community photos must be 700 KiB or smaller');
  const valid = mime === 'image/jpeg'
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : mime === 'image/png'
      ? bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid) throw new AppError(400, 'INVALID_MEDIA', 'The uploaded file does not match its image type');
  return { bytes, mime, extension: COMMUNITY_MIME[mime] };
}

export async function registerSocialRoutes(app: FastifyInstance, config: Config): Promise<void> {
  const auth = { preHandler: createAuthGuard(config) };

  app.get('/api/users/search', auth, async (request) => {
    const { q } = parse(searchQuery, request.query);
    if (!q) return { items: [] };
    const db = userDatabase(config, request);
    const discovery = await db.rpc('qb_search_profiles', { search_term: q, result_limit: 20 });
    if (!discovery.error) {
      const profiles = (discovery.data ?? []) as Array<Record<string, unknown> & { id: string }>;
      const excluded = await blocked(db, request.authUser.id);
      const visible = profiles.filter((item) => !excluded.has(item.id));
      const status = await relationships(db, request.authUser.id, visible.map((item) => item.id));
      return { items: visible.map((item) => ({ ...item, online: null, last_seen: null, friendship: status.get(item.id) ?? 'none' })) };
    }
    if (discovery.error.code !== 'PGRST202' && discovery.error.code !== '42883') {
      failDatabase(discovery.error, 'Unable to search users');
    }

    // Compatibility path while older deployments receive the discovery migration.
    const pattern = `%${q.replace(/[\\%_]/g, (value) => `\\${value}`)}%`;
    const [byUsername, byName, excluded] = await Promise.all([
      db.from('qb_profiles').select(PROFILE_SELECT).ilike('username', pattern).neq('id', request.authUser.id).limit(20),
      db.from('qb_profiles').select(PROFILE_SELECT).ilike('display_name', pattern).neq('id', request.authUser.id).limit(20),
      blocked(db, request.authUser.id)
    ]);
    if (byUsername.error) failDatabase(byUsername.error, 'Unable to search users');
    if (byName.error) failDatabase(byName.error, 'Unable to search users');
    const profiles = [...new Map(([...(byUsername.data ?? []), ...(byName.data ?? [])] as Profile[]).map((item) => [item.id, item])).values()]
      .filter((item) => !excluded.has(item.id) && privacy(item).profile_visibility !== 'private').slice(0, 20);
    const status = await relationships(db, request.authUser.id, profiles.map((item) => item.id));
    return { items: profiles.map((item) => ({ ...card(item), friendship: status.get(item.id) ?? 'none' })) };
  });

  app.get('/api/users/suggested', auth, async (request) => {
    const db = userDatabase(config, request);
    const me = await getProfile(db, request.authUser.id);
    const [friends, excluded, result] = await Promise.all([
      friendIds(db, me.id), blocked(db, me.id),
      db.from('qb_profiles').select(PROFILE_SELECT).eq('onboarded', true).order('created_at', { ascending: false }).limit(40)
    ]);
    if (result.error) failDatabase(result.error, 'Unable to load suggested users');
    const hidden = new Set([me.id, ...friends, ...excluded]);
    const common = new Set(me.quit_types);
    const profiles = (result.data as Profile[]).filter((item) => !hidden.has(item.id) && privacy(item).profile_visibility !== 'private')
      .sort((a, b) => score(b.quit_types, common) - score(a.quit_types, common)).slice(0, 10);
    const status = await relationships(db, me.id, profiles.map((item) => item.id));
    return { items: profiles.map((item) => ({ ...card(item), friendship: status.get(item.id) ?? 'none' })) };
  });

  app.get('/api/users/:userId', auth, async (request) => {
    const { userId } = parse(userParams, request.params);
    const db = userDatabase(config, request);
    const [profile, excluded, statuses] = await Promise.all([
      getProfile(db, userId), blocked(db, request.authUser.id), relationships(db, request.authUser.id, [userId])
    ]);
    const friendship = statuses.get(userId) ?? 'none';
    const settings = privacy(profile);
    const self = userId === request.authUser.id;
    const limited = excluded.has(userId) || (!self && settings.profile_visibility === 'private') ||
      (!self && settings.profile_visibility === 'friends' && friendship !== 'friends');
    const badges = !limited && settings.show_badges ? achievements({
      id: profile.id, quit_types: profile.quit_types ?? [], daily_count: 0,
      cost_per_day: profile.cost_per_day, reasons: [], streak_start: profile.streak_start,
      xp: profile.xp, cravings_defeated: profile.cravings_defeated, relapse_count: 0, updated_at: ''
    }).filter((badge) => badge.unlocked) : null;
    return { ...card(profile, !limited),
      bio: limited ? '' : profile.bio, money_saved: !limited && settings.show_money ? saved(profile) : null,
      cravings_defeated: limited ? null : profile.cravings_defeated, badges,
      friendship, private: limited };
  });

  app.post('/api/friends/request', auth, async (request) => {
    const { user_id: target } = parse(friendRequestBody, request.body);
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    if (me === target) throw new AppError(400, 'INVALID_REQUEST', 'Cannot friend yourself');
    const rpc = await db.rpc('qb_send_friend_request', { target_user_id: target });
    if (!rpc.error) {
      const status = String(rpc.data);
      if (status === 'pending_sent') return { status };
      if (status === 'not_found') throw new AppError(404, 'NOT_FOUND', 'User not found');
      if (status === 'self') throw new AppError(400, 'INVALID_REQUEST', 'Cannot friend yourself');
      if (status === 'requests_disabled') throw new AppError(403, 'FORBIDDEN', "This user isn't accepting friend requests");
      if (status === 'blocked') throw new AppError(403, 'FORBIDDEN', 'Unable to send request');
      if (status === 'friends') throw new AppError(409, 'ALREADY_FRIENDS', 'Already friends');
      if (status === 'pending_received') throw new AppError(409, 'REQUEST_RECEIVED', 'Respond to the incoming request');
      throw new AppError(500, 'DATABASE_ERROR', 'Unable to send friend request');
    }
    if (rpc.error.code !== 'PGRST202' && rpc.error.code !== '42883') {
      failDatabase(rpc.error, 'Unable to send friend request');
    }

    // Compatibility path while older deployments receive the friend-request migration.
    const [profile, excluded, statuses] = await Promise.all([getProfile(db, target), blocked(db, me), relationships(db, me, [target])]);
    if (excluded.has(target)) throw new AppError(403, 'FORBIDDEN', 'Unable to send request');
    if (!privacy(profile).allow_requests) throw new AppError(403, 'FORBIDDEN', "This user isn't accepting friend requests");
    const current = statuses.get(target);
    if (current === 'friends') throw new AppError(409, 'ALREADY_FRIENDS', 'Already friends');
    if (current === 'pending_sent') throw new AppError(409, 'REQUEST_EXISTS', 'Request already sent');
    if (current === 'pending_received') throw new AppError(409, 'REQUEST_RECEIVED', 'Respond to the incoming request');
    const result = await db.from('qb_friend_requests').insert({ from_id: me, to_id: target });
    if (result.error) failDatabase(result.error, 'Unable to send friend request');
    return { status: 'pending_sent' };
  });

  app.post('/api/friends/respond', auth, async (request) => {
    const body = parse(friendRespondBody, request.body);
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    const found = await db.from('qb_friend_requests').select('id,from_id,to_id').eq('id', body.request_id).eq('to_id', me).eq('status', 'pending').maybeSingle();
    if (found.error) failDatabase(found.error, 'Unable to load friend request');
    if (!found.data) throw new AppError(404, 'NOT_FOUND', 'Request not found');
    if (body.accept) {
      const excluded = await blocked(db, me);
      if (excluded.has(found.data.from_id as string)) throw new AppError(403, 'FORBIDDEN', 'Unable to accept request');
    }
    const status = body.accept ? 'accepted' : 'declined';
    const updated = await db.from('qb_friend_requests').update({ status, responded_at: new Date().toISOString() }).eq('id', body.request_id).eq('to_id', me).eq('status', 'pending');
    if (updated.error) failDatabase(updated.error, 'Unable to respond to friend request');
    if (body.accept) {
      const friendship = await db.from('qb_friendships').upsert(canonical(found.data.from_id as string, me), { onConflict: 'user_id,friend_id', ignoreDuplicates: true });
      if (friendship.error) failDatabase(friendship.error, 'Unable to create friendship');
    }
    return { status };
  });

  app.get('/api/friends/requests', auth, async (request) => {
    const db = userDatabase(config, request);
    const inbox = await db.rpc('qb_friend_request_inbox');
    if (!inbox.error) return { items: inbox.data ?? [] };
    if (inbox.error.code !== 'PGRST202' && inbox.error.code !== '42883') {
      failDatabase(inbox.error, 'Unable to load friend requests');
    }

    // Compatibility path while older deployments receive the friend-request migration.
    const [result, excluded] = await Promise.all([
      db.from('qb_friend_requests').select('id,from_id,created_at').eq('to_id', request.authUser.id).eq('status', 'pending').order('created_at', { ascending: false }).limit(50),
      blocked(db, request.authUser.id)
    ]);
    if (result.error) failDatabase(result.error, 'Unable to load friend requests');
    const profiles = await getProfiles(db, (result.data ?? []).map((item) => item.from_id as string));
    return { items: (result.data ?? []).filter((item) => !excluded.has(item.from_id as string)).flatMap((item) => {
      const profile = profiles.get(item.from_id as string);
      return profile ? [{ request_id: item.id, created_at: item.created_at, ...card(profile) }] : [];
    }) };
  });

  app.get('/api/friends', auth, async (request) => {
    const db = userDatabase(config, request);
    const [friends, excluded] = await Promise.all([friendIds(db, request.authUser.id), blocked(db, request.authUser.id)]);
    const ids = [...friends].filter((id) => !excluded.has(id));
    const profiles = await getProfiles(db, ids);
    return { items: ids.flatMap((id) => {
      const profile = profiles.get(id);
      return profile ? [{ ...card(profile, true), money_saved: privacy(profile).show_money ? saved(profile) : null }] : [];
    }) };
  });

  app.delete('/api/friends/:userId', auth, async (request) => {
    const { userId } = parse(userParams, request.params);
    const me = request.authUser.id;
    if (userId === me) throw new AppError(400, 'INVALID_REQUEST', 'Cannot remove yourself');
    const pair = canonical(me, userId);
    const result = await userDatabase(config, request).from('qb_friendships')
      .delete().eq('user_id', pair.user_id).eq('friend_id', pair.friend_id);
    if (result.error) failDatabase(result.error, 'Unable to remove friend');
    return { ok: true };
  });

  app.post('/api/feed', auth, async (request, reply) => {
    const { text, image, visibility } = parse(postBody, request.body);
    const db = userDatabase(config, request);
    const media = communityImage(image);
    const mediaPath = media ? `${request.authUser.id}/image/${randomUUID()}.${media.extension}` : null;
    if (media && mediaPath) {
      const upload = await db.storage.from(COMMUNITY_BUCKET).upload(mediaPath, media.bytes, { contentType: media.mime, upsert: false });
      if (upload.error) throw new AppError(500, 'STORAGE_ERROR', 'Unable to upload community photo');
    }
    const result = await db.from('qb_posts').insert({ author_id: request.authUser.id, body: text, media_path: mediaPath, media_mime: media?.mime ?? null, visibility }).select('id,author_id,body,media_path,visibility,created_at').single();
    if (result.error) {
      if (mediaPath) await db.storage.from(COMMUNITY_BUCKET).remove([mediaPath]);
      failDatabase(result.error, 'Unable to create post');
    }
    let imageUrl: string | null = null;
    if (mediaPath) {
      const signed = await db.storage.from(COMMUNITY_BUCKET).createSignedUrl(mediaPath, COMMUNITY_URL_TTL_SECONDS);
      imageUrl = signed.data?.signedUrl ?? null;
    }
    const author = await getProfile(db, request.authUser.id);
    return reply.status(201).send({ id: result.data.id, user_id: result.data.author_id, text: result.data.body, image_url: imageUrl,
      visibility: result.data.visibility, author: card(author), like_count: 0, liked_by_me: false, comment_count: 0, is_mine: true, created_at: result.data.created_at });
  });

  app.get('/api/feed', auth, async (request) => {
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    const result = await db.from('qb_posts').select('id,author_id,body,media_path,visibility,created_at').order('created_at', { ascending: false }).limit(100);
    if (result.error) failDatabase(result.error, 'Unable to load feed');
    const allPosts = result.data ?? [];
    const profiles = await getProfiles(db, allPosts.map((post) => post.author_id as string));
    const posts = allPosts.filter((post) => profiles.has(post.author_id as string));
    const ids = posts.map((post) => post.id as string);
    const [likes, comments] = await Promise.all([
      ids.length ? db.from('qb_post_likes').select('post_id,user_id').in('post_id', ids) : emptyResult(),
      ids.length ? db.from('qb_post_comments').select('post_id').in('post_id', ids) : emptyResult()
    ]);
    if (likes.error) failDatabase(likes.error, 'Unable to load reactions');
    if (comments.error) failDatabase(comments.error, 'Unable to load comments');
    const likeCounts = counts(likes.data ?? [], 'post_id');
    const commentCounts = counts(comments.data ?? [], 'post_id');
    const mine = new Set((likes.data ?? []).filter((item) => item.user_id === me).map((item) => item.post_id as string));
    const mediaPaths = posts.flatMap((post) => typeof post.media_path === 'string' ? [post.media_path] : []);
    const signed = mediaPaths.length ? await db.storage.from(COMMUNITY_BUCKET).createSignedUrls(mediaPaths, COMMUNITY_URL_TTL_SECONDS) : { data: [], error: null };
    if (signed.error) throw new AppError(500, 'STORAGE_ERROR', 'Unable to prepare community photos');
    const mediaUrls = new Map((signed.data ?? []).flatMap((item) => item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : []));
    return { items: posts.flatMap((post) => {
      const author = profiles.get(post.author_id as string);
      return author ? [{ id: post.id, text: post.body, created_at: post.created_at, author: card(author), like_count: likeCounts.get(post.id as string) ?? 0,
        image_url: typeof post.media_path === 'string' ? mediaUrls.get(post.media_path) ?? null : null,
        visibility: post.visibility, liked_by_me: mine.has(post.id as string),
        comment_count: commentCounts.get(post.id as string) ?? 0, is_mine: post.author_id === me }] : [];
    }) };
  });

  app.delete('/api/feed/:postId', auth, async (request) => {
    const { postId } = parse(postParams, request.params);
    const db = userDatabase(config, request);
    const found = await db.from('qb_posts').select('id,author_id,media_path').eq('id', postId).maybeSingle();
    if (found.error) failDatabase(found.error, 'Unable to load post');
    if (!found.data) throw new AppError(404, 'NOT_FOUND', 'Post not found');
    if (found.data.author_id !== request.authUser.id) throw new AppError(403, 'FORBIDDEN', 'You can only delete your own posts');
    const removed = await db.from('qb_posts').delete().eq('id', postId).eq('author_id', request.authUser.id);
    if (removed.error) failDatabase(removed.error, 'Unable to delete post');
    if (typeof found.data.media_path === 'string') await db.storage.from(COMMUNITY_BUCKET).remove([found.data.media_path]);
    return { ok: true };
  });

  app.post('/api/feed/:postId/like', auth, async (request) => {
    const { postId } = parse(postParams, request.params);
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    await requireVisiblePost(db, postId, me);
    const current = await db.from('qb_post_likes').select('post_id').eq('post_id', postId).eq('user_id', me).maybeSingle();
    if (current.error) failDatabase(current.error, 'Unable to load reaction');
    const mutation = current.data ? await db.from('qb_post_likes').delete().eq('post_id', postId).eq('user_id', me)
      : await db.from('qb_post_likes').insert({ post_id: postId, user_id: me });
    if (mutation.error) failDatabase(mutation.error, 'Unable to update reaction');
    const total = await db.from('qb_post_likes').select('*', { count: 'exact', head: true }).eq('post_id', postId);
    if (total.error) failDatabase(total.error, 'Unable to count reactions');
    return { liked: !current.data, like_count: total.count ?? 0 };
  });

  app.post('/api/feed/:postId/comments', auth, async (request, reply) => {
    const { postId } = parse(postParams, request.params);
    const { text } = parse(commentBody, request.body);
    const db = userDatabase(config, request);
    await requireVisiblePost(db, postId, request.authUser.id);
    const result = await db.from('qb_post_comments').insert({ post_id: postId, author_id: request.authUser.id, body: text }).select('id,post_id,author_id,body,created_at').single();
    if (result.error) failDatabase(result.error, 'Unable to add comment');
    const author = await getProfile(db, request.authUser.id);
    return reply.status(201).send({ id: result.data.id, post_id: postId, user_id: result.data.author_id, text: result.data.body, created_at: result.data.created_at, author: card(author) });
  });

  app.get('/api/feed/:postId/comments', auth, async (request) => {
    const { postId } = parse(postParams, request.params);
    const db = userDatabase(config, request);
    await requireVisiblePost(db, postId, request.authUser.id);
    const result = await db.from('qb_post_comments').select('id,post_id,author_id,body,created_at').eq('post_id', postId).order('created_at').limit(100);
    if (result.error) failDatabase(result.error, 'Unable to load comments');
    const profiles = await getProfiles(db, (result.data ?? []).map((item) => item.author_id as string));
    return { items: (result.data ?? []).map((item) => ({ id: item.id, post_id: item.post_id, user_id: item.author_id, text: item.body,
      created_at: item.created_at, author: profiles.has(item.author_id as string) ? card(profiles.get(item.author_id as string)!) : null })) };
  });

  app.delete('/api/feed/:postId/comments/:commentId', auth, async (request) => {
    const { postId, commentId } = parse(commentParams, request.params);
    const db = userDatabase(config, request);
    await requireVisiblePost(db, postId, request.authUser.id);
    const post = await db.from('qb_posts').select('author_id').eq('id', postId).maybeSingle();
    if (post.error) failDatabase(post.error, 'Unable to load post owner');
    if (!post.data) throw new AppError(404, 'NOT_FOUND', 'Post not found');
    const found = await db.from('qb_post_comments').select('id,author_id')
      .eq('id', commentId).eq('post_id', postId).maybeSingle();
    if (found.error) failDatabase(found.error, 'Unable to load comment');
    if (!found.data) throw new AppError(404, 'NOT_FOUND', 'Comment not found');
    const ownsComment = found.data.author_id === request.authUser.id;
    const ownsPost = post.data.author_id === request.authUser.id;
    if (!ownsComment && !ownsPost) {
      throw new AppError(403, 'FORBIDDEN', 'Only the comment author or post owner can delete this comment');
    }
    const removed = await db.from('qb_post_comments').delete()
      .eq('id', commentId).eq('post_id', postId);
    if (removed.error) failDatabase(removed.error, 'Unable to delete comment');
    return { ok: true };
  });

  app.post('/api/users/:userId/block', auth, async (request) => {
    const { userId } = parse(userParams, request.params);
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    if (userId === me) throw new AppError(400, 'INVALID_REQUEST', 'Cannot block yourself');
    await getProfile(db, userId);
    const result = await db.from('qb_blocks').upsert({ blocker_id: me, blocked_id: userId }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true });
    if (result.error) failDatabase(result.error, 'Unable to block user');
    const pending = await db.from('qb_friend_requests').delete().eq('status', 'pending').or(`and(from_id.eq.${me},to_id.eq.${userId}),and(from_id.eq.${userId},to_id.eq.${me})`);
    if (pending.error) failDatabase(pending.error, 'Unable to clear pending requests');
    const pair = canonical(me, userId);
    const friendship = await db.from('qb_friendships').delete().eq('user_id', pair.user_id).eq('friend_id', pair.friend_id);
    if (friendship.error) failDatabase(friendship.error, 'Unable to remove friendship');
    return { ok: true };
  });

  app.post('/api/users/:userId/unblock', auth, async (request) => {
    const { userId } = parse(userParams, request.params);
    const db = userDatabase(config, request);
    const result = await db.from('qb_blocks').delete().eq('blocker_id', request.authUser.id).eq('blocked_id', userId);
    if (result.error) failDatabase(result.error, 'Unable to unblock user');
    return { ok: true };
  });

  app.get('/api/blocks', auth, async (request) => {
    const db = userDatabase(config, request);
    const result = await db.from('qb_blocks').select('blocked_id,created_at').eq('blocker_id', request.authUser.id).order('created_at', { ascending: false }).limit(200);
    if (result.error) failDatabase(result.error, 'Unable to load blocked users');
    const profiles = await getProfiles(db, (result.data ?? []).map((item) => item.blocked_id as string));
    return { items: (result.data ?? []).flatMap((item) => {
      const profile = profiles.get(item.blocked_id as string);
      return profile ? [card(profile)] : [];
    }) };
  });

  app.post('/api/reports', auth, async (request, reply) => {
    const body = parse(reportBody, request.body);
    const db = userDatabase(config, request);
    if (body.user_id === request.authUser.id) throw new AppError(400, 'INVALID_REQUEST', 'Cannot report yourself');
    await getProfile(db, body.user_id);
    const result = await db.from('qb_reports').insert({ reporter_id: request.authUser.id, reported_id: body.user_id, reason: body.reason, details: body.details });
    if (result.error) failDatabase(result.error, 'Unable to submit report');
    return reply.status(201).send({ ok: true, message: "Thanks for keeping the community safe. We'll review this report." });
  });

  app.get('/api/notifications', auth, async (request) => {
    const db = userDatabase(config, request);
    const me = request.authUser.id;
    const milestones = await db.rpc('qb_refresh_streak_milestones');
    if (milestones.error) failDatabase(milestones.error, 'Unable to refresh milestones');
    const [items, unread] = await Promise.all([
      db.from('qb_notifications').select('id,user_id,actor_id,type,body,reference_id,target_type,target_id,milestone_key,read_at,created_at').eq('user_id', me).order('created_at', { ascending: false }).limit(50),
      db.from('qb_notifications').select('*', { count: 'exact', head: true }).eq('user_id', me).is('read_at', null)
    ]);
    if (items.error) failDatabase(items.error, 'Unable to load notifications');
    if (unread.error) failDatabase(unread.error, 'Unable to count notifications');
    return { items: (items.data ?? []).map(notificationItem), unread: unread.count ?? 0 };
  });

  app.post('/api/notifications/read', auth, async (request) => {
    const db = userDatabase(config, request);
    const result = await db.from('qb_notifications').update({ read_at: new Date().toISOString() }).eq('user_id', request.authUser.id).is('read_at', null);
    if (result.error) failDatabase(result.error, 'Unable to mark notifications as read');
    return { ok: true, unread: 0 };
  });

  app.delete('/api/notifications', auth, async (request) => {
    const db = userDatabase(config, request);
    const result = await db.from('qb_notifications').delete().eq('user_id', request.authUser.id);
    if (result.error) failDatabase(result.error, 'Unable to clear notifications');
    return { ok: true, unread: 0 };
  });
}

export function notificationItem(item: {
  id: string; user_id: string; actor_id: string | null; type: string; body: string;
  reference_id: string | null; target_type: string | null; target_id: string | null;
  milestone_key: string | null; read_at: string | null; created_at: string;
}) {
  return { id: item.id, user_id: item.user_id, actor_id: item.actor_id, type: item.type,
    text: item.body, ref_id: item.reference_id, target_type: item.target_type, target_id: item.target_id,
    milestone_key: item.milestone_key, read: item.read_at !== null, created_at: item.created_at };
}

async function requireVisiblePost(db: SupabaseClient, id: string, viewerId: string): Promise<void> {
  const result = await db.from('qb_posts').select('id').eq('id', id).maybeSingle();
  if (result.error) failDatabase(result.error, 'Unable to load post');
  if (!result.data) throw new AppError(404, 'NOT_FOUND', 'Post not found');
  void viewerId;
}

function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request');
  return result.data;
}

function score(values: readonly string[], expected: Set<string>): number {
  return values.reduce((total, value) => total + Number(expected.has(value)), 0);
}

function counts(rows: Record<string, unknown>[], key: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const row of rows) {
    const value = row[key];
    if (typeof value === 'string') result.set(value, (result.get(value) ?? 0) + 1);
  }
  return result;
}

function emptyResult(): Promise<{ data: Record<string, unknown>[]; error: null }> {
  return Promise.resolve({ data: [], error: null });
}
