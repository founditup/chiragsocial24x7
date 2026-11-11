"""Backend tests for QuitBuddy new feature batch (iteration 2):
Stats, Privacy (extended), Blocking, Reports, Notifications, Groups, Challenges, Milestone.
"""
import uuid
import requests
import pytest


# ============================================================
# Helpers: cleanup / reset shared state
# ============================================================

def _reset_privacy(api, headers):
    """Reset to fully-open defaults so other tests are not affected."""
    requests.patch(f"{api}/privacy", json={
        "profile_visibility": "public",
        "show_streak": True, "show_money": True, "show_badges": True,
        "allow_requests": True, "show_online": True, "show_last_seen": True,
        "allow_chat": True,
    }, headers=headers, timeout=10)


def _ensure_unblocked(api, headers, target_id):
    requests.post(f"{api}/users/{target_id}/unblock", headers=headers, timeout=10)


def _ensure_friends(api, primary_user, friend_user):
    """Best-effort: ensure the two users are friends."""
    r = requests.post(f"{api}/friends/request",
                      json={"user_id": friend_user["user"]["id"]},
                      headers=primary_user["headers"], timeout=10)
    if r.status_code == 200 and r.json().get("status") == "pending_sent":
        rl = requests.get(f"{api}/friends/requests",
                          headers=friend_user["headers"], timeout=10).json()["items"]
        req = next((x for x in rl if x["id"] == primary_user["user"]["id"]), None)
        if req:
            requests.post(f"{api}/friends/respond",
                          json={"request_id": req["request_id"], "accept": True},
                          headers=friend_user["headers"], timeout=10)


# ============================================================
# Stats
# ============================================================
class TestStats:
    def test_stats_shape(self, api, primary_user):
        # Ensure at least one craving exists
        requests.post(f"{api}/cravings",
                      json={"intensity": 2, "emotion": "stress", "trigger": "work", "resisted": True},
                      headers=primary_user["headers"], timeout=10)
        r = requests.get(f"{api}/stats", headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        for k in ("streak_days", "money_saved", "success_rate", "cravings", "journal", "week"):
            assert k in data, f"missing top-level {k}"
        cr = data["cravings"]
        for k in ("total", "resisted", "by_hour", "top_triggers", "top_emotions"):
            assert k in cr, f"missing cravings.{k}"
        assert isinstance(cr["by_hour"], list) and len(cr["by_hour"]) == 24
        assert isinstance(cr["top_triggers"], list)
        assert isinstance(cr["top_emotions"], list)
        for k in ("avg_mood", "avg_stress", "avg_energy", "avg_sleep", "entries"):
            assert k in data["journal"]
        for k in ("cravings", "resisted", "money", "journal_entries"):
            assert k in data["week"]
        # success_rate percentage 0..100
        assert 0 <= data["success_rate"] <= 100


# ============================================================
# Privacy — including extended keys
# ============================================================
class TestPrivacy:
    def test_get_privacy_returns_all_keys(self, api, primary_user):
        _reset_privacy(api, primary_user["headers"])
        r = requests.get(f"{api}/privacy", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        p = r.json()
        expected = {"profile_visibility", "show_streak", "show_money", "show_badges",
                    "allow_requests", "show_online", "show_last_seen", "allow_chat"}
        missing = expected - set(p.keys())
        assert not missing, f"privacy missing keys: {missing}"

    def test_patch_all_eight_keys_persist(self, api, primary_user):
        payload = {
            "profile_visibility": "friends",
            "show_streak": False, "show_money": False, "show_badges": False,
            "allow_requests": False, "show_online": False, "show_last_seen": False,
            "allow_chat": False,
        }
        r = requests.patch(f"{api}/privacy", json=payload,
                           headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text
        got = r.json()
        for k, v in payload.items():
            assert got.get(k) == v, f"privacy key {k} not persisted: got {got.get(k)}"

        # verify via GET
        rg = requests.get(f"{api}/privacy", headers=primary_user["headers"], timeout=10).json()
        for k, v in payload.items():
            assert rg.get(k) == v, f"GET privacy {k} mismatch: got {rg.get(k)}"

        # cleanup
        _reset_privacy(api, primary_user["headers"])

    def test_private_profile_excluded_from_search(self, api, primary_user, friend_user):
        # friend goes private
        requests.patch(f"{api}/privacy", json={"profile_visibility": "private"},
                       headers=friend_user["headers"], timeout=10)
        r = requests.get(f"{api}/users/search", params={"q": "friend2"},
                         headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        items = r.json()["items"]
        assert not any(u["id"] == friend_user["user"]["id"] for u in items), \
            "private user should not appear in search results"
        _reset_privacy(api, friend_user["headers"])

    def test_show_streak_false_returns_null_streak_in_search(self, api, primary_user, friend_user):
        requests.patch(f"{api}/privacy", json={"show_streak": False, "profile_visibility": "public"},
                       headers=friend_user["headers"], timeout=10)
        r = requests.get(f"{api}/users/search", params={"q": "friend2"},
                         headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        item = next((u for u in r.json()["items"] if u["id"] == friend_user["user"]["id"]), None)
        assert item is not None
        assert item.get("streak_days") is None, "streak_days should be null when show_streak=False"
        _reset_privacy(api, friend_user["headers"])

    def test_allow_requests_false_returns_403(self, api, primary_user, friend_user):
        # Make sure they are NOT already friends (unfriend via block+unblock trick would work,
        # but blocks sever friendship; simpler: just check current state and skip if friends)
        friends = requests.get(f"{api}/friends", headers=primary_user["headers"], timeout=10).json()["items"]
        if any(f["id"] == friend_user["user"]["id"] for f in friends):
            # Sever friendship via block-then-unblock (removes friendship + pending req)
            requests.post(f"{api}/users/{friend_user['user']['id']}/block",
                          headers=primary_user["headers"], timeout=10)
            requests.post(f"{api}/users/{friend_user['user']['id']}/unblock",
                          headers=primary_user["headers"], timeout=10)
        requests.patch(f"{api}/privacy", json={"allow_requests": False},
                       headers=friend_user["headers"], timeout=10)
        r = requests.post(f"{api}/friends/request", json={"user_id": friend_user["user"]["id"]},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 403, f"expected 403 when allow_requests=false, got {r.status_code}: {r.text}"
        _reset_privacy(api, friend_user["headers"])
        _ensure_friends(api, primary_user, friend_user)

    def test_allow_chat_false_returns_403(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        requests.patch(f"{api}/privacy", json={"allow_chat": False},
                       headers=friend_user["headers"], timeout=10)
        r = requests.post(f"{api}/chats/{friend_user['user']['id']}/messages",
                          json={"text": "TEST_should_be_blocked"},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 403, f"expected 403 when allow_chat=false, got {r.status_code}: {r.text}"
        _reset_privacy(api, friend_user["headers"])


# ============================================================
# Block / Unblock / Report
# ============================================================
class TestBlockingAndReports:
    def test_block_severs_friendship_and_blocks_actions(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        fid = friend_user["user"]["id"]

        r = requests.post(f"{api}/users/{fid}/block",
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text

        # friendship gone
        friends = requests.get(f"{api}/friends", headers=primary_user["headers"], timeout=10).json()["items"]
        assert not any(f["id"] == fid for f in friends)

        # search excludes blocked user
        s = requests.get(f"{api}/users/search", params={"q": "friend2"},
                         headers=primary_user["headers"], timeout=10).json()["items"]
        assert not any(u["id"] == fid for u in s), "blocked user must not appear in search"

        # suggested excludes blocked
        sug = requests.get(f"{api}/users/suggested", headers=primary_user["headers"], timeout=10).json()["items"]
        assert not any(u["id"] == fid for u in sug), "blocked user must not appear in suggested"

        # message send is 403
        m = requests.post(f"{api}/chats/{fid}/messages", json={"text": "TEST_blocked_msg"},
                          headers=primary_user["headers"], timeout=10)
        assert m.status_code == 403

        # GET /api/blocks lists them
        bl = requests.get(f"{api}/blocks", headers=primary_user["headers"], timeout=10)
        assert bl.status_code == 200
        assert any(u["id"] == fid for u in bl.json()["items"])

    def test_unblock_restores_search_and_chat(self, api, primary_user, friend_user):
        fid = friend_user["user"]["id"]
        # ensure blocked first (from previous test) — idempotent
        requests.post(f"{api}/users/{fid}/block",
                      headers=primary_user["headers"], timeout=10)
        r = requests.post(f"{api}/users/{fid}/unblock",
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200

        s = requests.get(f"{api}/users/search", params={"q": "friend2"},
                         headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(u["id"] == fid for u in s), "unblocked user should reappear in search"

        # can send message again
        m = requests.post(f"{api}/chats/{fid}/messages",
                          json={"text": f"TEST_after_unblock_{uuid.uuid4().hex[:6]}"},
                          headers=primary_user["headers"], timeout=10)
        assert m.status_code == 200

        # restore friendship for downstream tests
        _ensure_friends(api, primary_user, friend_user)

    def test_report_user(self, api, primary_user, friend_user):
        r = requests.post(f"{api}/reports",
                          json={"user_id": friend_user["user"]["id"], "reason": "spam", "details": "TEST_report"},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        assert r.json().get("ok") is True


# ============================================================
# Notifications
# ============================================================
class TestNotifications:
    def test_notifications_shape_and_mark_read(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        # generate a chat message → notification for friend
        requests.post(f"{api}/chats/{friend_user['user']['id']}/messages",
                      json={"text": f"TEST_notify_{uuid.uuid4().hex[:6]}"},
                      headers=primary_user["headers"], timeout=10)

        r = requests.get(f"{api}/notifications", headers=friend_user["headers"], timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert "items" in data and "unread" in data
        assert isinstance(data["items"], list)
        assert isinstance(data["unread"], int)

        # mark read
        mr = requests.post(f"{api}/notifications/read",
                          headers=friend_user["headers"], timeout=10)
        assert mr.status_code == 200

        after = requests.get(f"{api}/notifications", headers=friend_user["headers"], timeout=10).json()
        assert after["unread"] == 0

    def test_dashboard_current_milestone_field(self, api, primary_user):
        r = requests.get(f"{api}/dashboard", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        assert "current_milestone" in r.json()


# ============================================================
# Groups
# ============================================================
class TestGroups:
    def test_group_create_join_message_leave(self, api, primary_user, friend_user):
        name = f"TEST_group_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{api}/groups", json={"name": name, "emoji": "🚭", "description": "TEST group"},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text
        gid = r.json()["id"]

        # /groups mine
        mine = requests.get(f"{api}/groups", headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(g["id"] == gid for g in mine)

        # detail with members
        det = requests.get(f"{api}/groups/{gid}", headers=primary_user["headers"], timeout=10)
        assert det.status_code == 200
        d = det.json()
        assert d["member_count"] == 1
        assert "members" in d and len(d["members"]) == 1
        assert d["members"][0]["id"] == primary_user["user"]["id"]

        # non-member cannot list messages -> 403
        forbid = requests.get(f"{api}/groups/{gid}/messages", headers=friend_user["headers"], timeout=10)
        assert forbid.status_code == 403

        # friend discovers and joins
        disc = requests.get(f"{api}/groups/discover", headers=friend_user["headers"], timeout=10).json()["items"]
        assert any(g["id"] == gid for g in disc)

        j = requests.post(f"{api}/groups/{gid}/join", headers=friend_user["headers"], timeout=10)
        assert j.status_code == 200

        # send message from friend (now member)
        sm = requests.post(f"{api}/groups/{gid}/messages", json={"text": "TEST_hello_group"},
                           headers=friend_user["headers"], timeout=10)
        assert sm.status_code == 200

        gm = requests.get(f"{api}/groups/{gid}/messages", headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(m["text"] == "TEST_hello_group" for m in gm)
        # sender enriched
        assert any(m.get("sender") for m in gm)

        # friend leaves
        lv = requests.post(f"{api}/groups/{gid}/leave", headers=friend_user["headers"], timeout=10)
        assert lv.status_code == 200

        det2 = requests.get(f"{api}/groups/{gid}", headers=primary_user["headers"], timeout=10).json()
        assert det2["member_count"] == 1


# ============================================================
# Challenges
# ============================================================
class TestChallenges:
    def test_challenge_create_join_leaderboard(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        title = f"TEST_ch_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{api}/challenges",
                          json={"title": title, "type": "streak", "duration_days": 7},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text
        cid = r.json()["id"]

        # friend sees it (creator is a friend)
        lst = requests.get(f"{api}/challenges", headers=friend_user["headers"], timeout=10)
        assert lst.status_code == 200
        items = lst.json()["items"]
        my = next((c for c in items if c["id"] == cid), None)
        assert my is not None, "friend should see friend-created challenge"
        assert my["type_label"] == "Longest Streak"
        assert my["joined"] is False
        # creator is in the leaderboard
        assert any(lb["user_id"] == primary_user["user"]["id"] for lb in my["leaderboard"])

        # friend joins
        j = requests.post(f"{api}/challenges/{cid}/join", headers=friend_user["headers"], timeout=10)
        assert j.status_code == 200

        # double-join returns 400
        j2 = requests.post(f"{api}/challenges/{cid}/join", headers=friend_user["headers"], timeout=10)
        assert j2.status_code == 400

        # leaderboard now has both
        lst2 = requests.get(f"{api}/challenges", headers=friend_user["headers"], timeout=10).json()["items"]
        my2 = next((c for c in lst2 if c["id"] == cid), None)
        ids = {lb["user_id"] for lb in my2["leaderboard"]}
        assert primary_user["user"]["id"] in ids and friend_user["user"]["id"] in ids
        assert my2["joined"] is True

    def test_challenge_invalid_type(self, api, primary_user):
        r = requests.post(f"{api}/challenges",
                          json={"title": "TEST_bad", "type": "invalid_type", "duration_days": 7},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 400

    def test_challenge_duration_bounds(self, api, primary_user):
        r = requests.post(f"{api}/challenges",
                          json={"title": "TEST_too_long", "type": "streak", "duration_days": 200},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 422  # pydantic validation
