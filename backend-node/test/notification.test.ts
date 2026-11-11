import { describe, expect, it } from 'vitest';

import { notificationItem } from '../src/modules/social/social.routes.js';

describe('notification response', () => {
  it('returns typed targets while preserving the legacy reference', () => {
    expect(notificationItem({
      id: 'notification-id', user_id: 'recipient-id', actor_id: 'actor-id',
      type: 'comment', body: 'Someone commented on your post', reference_id: 'post-id',
      target_type: 'post', target_id: 'post-id', milestone_key: null,
      read_at: null, created_at: '2026-10-29T00:00:00Z'
    })).toEqual({
      id: 'notification-id', user_id: 'recipient-id', actor_id: 'actor-id',
      type: 'comment', text: 'Someone commented on your post', ref_id: 'post-id',
      target_type: 'post', target_id: 'post-id', milestone_key: null,
      read: false, created_at: '2026-10-29T00:00:00Z'
    });
  });

  it('keeps legacy rows and read state intact', () => {
    const item = notificationItem({
      id: 'old-id', user_id: 'recipient-id', actor_id: null,
      type: 'system', body: 'Welcome', reference_id: null,
      target_type: null, target_id: null, milestone_key: null,
      read_at: '2026-10-29T01:00:00Z', created_at: '2026-10-29T00:00:00Z'
    });
    expect(item).toMatchObject({ text: 'Welcome', ref_id: null, target_type: null, target_id: null, read: true });
  });
});
