"""End-to-end backend API tests for QuitBuddy (single file, ordered)."""
import os
import time
import uuid
import json
import requests
import pytest
from datetime import datetime, timedelta, timezone

# ---------------- helpers ----------------

def _iso_days_ago(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


# ============================================================
# Auth
# ============================================================
class TestAuth:
    def test_root_health(self, api):
        r = requests.get(f"{api}/", timeout=10)
        assert r.status_code == 200
        assert r.json().get("status") == "ok"

    def test_register_duplicate_rejected(self, api, primary_user):
        r = requests.post(f"{api}/auth/register", json={
            "email": "tester@quitbuddy.com", "password": "Test123!",
            "username": "tester1", "display_name": "Test Buddy",
        }, timeout=15)
        assert r.status_code == 400
        assert "already" in r.text.lower()

    def test_login_bad_password(self, api):
        r = requests.post(f"{api}/auth/login", json={
            "email": "tester@quitbuddy.com", "password": "WrongPass!",
        }, timeout=15)
        assert r.status_code == 401

    def test_guest_returns_token(self, api):
        r = requests.post(f"{api}/auth/guest", timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert "token" in data and data["user"]["is_guest"] is True

    def test_me_requires_bearer(self, api):
        r = requests.get(f"{api}/auth/me", timeout=10)
        assert r.status_code in (401, 403)

    def test_me_returns_current_user(self, api, primary_user):
        r = requests.get(f"{api}/auth/me", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == "tester@quitbuddy.com"


# ============================================================
# Onboarding + dashboard + health timeline
# ============================================================
class TestOnboardingAndDashboard:
    def test_onboarding_sets_streak_and_xp(self, api, guest_user):
        payload = {
            "quit_types": ["smoking"], "age": 30, "gender": "male", "country": "IN",
            "daily_count": 10, "cost_per_day": 150, "years_addicted": 5,
            "reasons": ["Family"], "quit_date": _iso_days_ago(7),
        }
        r = requests.post(f"{api}/onboarding", json=payload, headers=guest_user["headers"], timeout=15)
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["onboarded"] is True
        assert u["xp"] >= 50
        assert u["streak_start"] is not None

    def test_dashboard_all_fields(self, api, primary_user):
        r = requests.get(f"{api}/dashboard", headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200
        d = r.json()
        for k in ["streak_seconds", "streak_days", "money_saved", "cravings_defeated",
                  "quote", "next_milestone", "current_health", "level"]:
            assert k in d, f"missing {k}"
        assert isinstance(d["streak_seconds"], (int, float))
        assert isinstance(d["quote"], str) and d["quote"]

    def test_health_timeline_default(self, api, primary_user):
        r = requests.get(f"{api}/health-timeline", headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert "items" in data and len(data["items"]) > 0
        item = data["items"][0]
        for k in ("achieved", "progress", "minutes", "title"):
            assert k in item

    def test_health_timeline_alcohol_variant(self, api, primary_user):
        r = requests.get(f"{api}/health-timeline", params={"quit_type": "alcohol"},
                         headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200
        assert r.json()["quit_type"] == "alcohol"


# ============================================================
# Cravings + panic + relapse
# ============================================================
class TestCravingsPanicRelapse:
    def test_create_craving_and_stats(self, api, primary_user):
        # baseline
        base = requests.get(f"{api}/auth/me", headers=primary_user["headers"], timeout=10).json()
        base_def = base.get("cravings_defeated", 0)
        base_xp = base.get("xp", 0)

        payload = {"intensity": 3, "emotion": "stress", "trigger": "work", "resisted": True}
        r = requests.post(f"{api}/cravings", json=payload, headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200, r.text
        assert "_id" not in r.json()  # top-level key check (avoid false positives with user_id)

        after = requests.get(f"{api}/auth/me", headers=primary_user["headers"], timeout=10).json()
        assert after["cravings_defeated"] == base_def + 1
        assert after["xp"] == base_xp + 15

        r2 = requests.get(f"{api}/cravings", headers=primary_user["headers"], timeout=15)
        assert r2.status_code == 200
        body = r2.json()
        assert body["stats"]["total"] >= 1
        assert body["stats"]["resisted"] >= 1

    def test_panic_complete_increments(self, api, primary_user):
        before = requests.get(f"{api}/auth/me", headers=primary_user["headers"], timeout=10).json()
        r = requests.post(f"{api}/panic/complete", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["cravings_defeated"] == before["cravings_defeated"] + 1
        assert d["xp"] == before["xp"] + 25

    def test_panic_context(self, api, primary_user):
        r = requests.get(f"{api}/panic/context", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        for k in ("money_saved", "cravings_defeated", "reasons", "streak_days"):
            assert k in r.json()

    def test_relapse_resets_streak(self, api, guest_user):
        # onboard first with 5-day streak
        requests.post(f"{api}/onboarding", json={
            "quit_types": ["smoking"], "quit_date": _iso_days_ago(5), "cost_per_day": 100,
            "daily_count": 10, "reasons": ["Health"],
        }, headers=guest_user["headers"], timeout=15)
        pre = requests.get(f"{api}/dashboard", headers=guest_user["headers"], timeout=10).json()
        assert pre["streak_days"] >= 4

        r = requests.post(f"{api}/relapse", json={"note": "slip"}, headers=guest_user["headers"], timeout=10)
        assert r.status_code == 200
        post = requests.get(f"{api}/dashboard", headers=guest_user["headers"], timeout=10).json()
        assert post["streak_days"] == 0


# ============================================================
# Journal
# ============================================================
class TestJournal:
    def test_create_and_list_journal(self, api, primary_user):
        payload = {"mood": 4, "stress": 2, "energy": 4, "sleep_hours": 7.5, "notes": "TEST_entry"}
        r = requests.post(f"{api}/journal", json=payload, headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        assert r.json()["mood"] == 4

        r2 = requests.get(f"{api}/journal", headers=primary_user["headers"], timeout=10)
        assert r2.status_code == 200
        items = r2.json()["items"]
        assert any(i.get("notes") == "TEST_entry" for i in items)


# ============================================================
# Goals + achievements
# ============================================================
class TestGoalsAchievements:
    def test_goals_crud(self, api, primary_user):
        r = requests.post(f"{api}/goals", json={"title": "TEST_Book", "cost": 500, "icon": "book"},
                          headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        gid = r.json()["id"]

        rlist = requests.get(f"{api}/goals", headers=primary_user["headers"], timeout=10)
        assert rlist.status_code == 200
        body = rlist.json()
        assert "money_saved" in body and "items" in body
        assert any(g["id"] == gid and "progress" in g for g in body["items"])

        rdel = requests.delete(f"{api}/goals/{gid}", headers=primary_user["headers"], timeout=10)
        assert rdel.status_code == 200

        after = requests.get(f"{api}/goals", headers=primary_user["headers"], timeout=10).json()
        assert not any(g["id"] == gid for g in after["items"])

    def test_achievements(self, api, primary_user):
        r = requests.get(f"{api}/achievements", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert "items" in d and "level" in d


# ============================================================
# AI Coach (SSE streaming)
# ============================================================
class TestCoach:
    def test_coach_streaming_yields_deltas(self, api, primary_user):
        with requests.post(
            f"{api}/coach/chat",
            json={"message": "Motivate me in one sentence."},
            headers={**primary_user["headers"], "Accept": "text/event-stream"},
            stream=True, timeout=60,
        ) as r:
            assert r.status_code == 200
            assert "text/event-stream" in r.headers.get("content-type", "")
            got_delta = False
            got_done = False
            full = ""
            start = time.time()
            for line in r.iter_lines(decode_unicode=True):
                if not line:
                    continue
                if line.startswith("data:"):
                    payload = json.loads(line[5:].strip())
                    if "delta" in payload:
                        got_delta = True
                        full += payload["delta"]
                    if payload.get("done"):
                        got_done = True
                        break
                if time.time() - start > 55:
                    break
            assert got_delta, "no delta events received"
            assert got_done, "no done event received"
            assert len(full) > 0

    def test_coach_history_persisted(self, api, primary_user):
        r = requests.get(f"{api}/coach/history", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        items = r.json()["items"]
        assert len(items) >= 2  # user + assistant from prior test
        roles = {m["role"] for m in items}
        assert "user" in roles and "assistant" in roles


# ============================================================
# Social: search, friend request, chat, feed
# ============================================================
class TestSocial:
    def test_search_friend_by_username(self, api, primary_user, friend_user):
        r = requests.get(f"{api}/users/search", params={"q": "friend2"},
                         headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200
        items = r.json()["items"]
        assert any(u["id"] == friend_user["user"]["id"] for u in items)

    def test_friend_request_send_and_accept(self, api, primary_user, friend_user):
        # ensure not already friends: try requesting; if already friends server returns 400
        r = requests.post(f"{api}/friends/request", json={"user_id": friend_user["user"]["id"]},
                          headers=primary_user["headers"], timeout=10)
        if r.status_code == 400 and "Already friends" in r.text:
            pytest.skip("Already friends from prior run — accept path skipped")
        assert r.status_code == 200, r.text
        st = r.json()["status"]

        if st == "pending_sent":
            # friend sees request and accepts
            rl = requests.get(f"{api}/friends/requests", headers=friend_user["headers"], timeout=10)
            assert rl.status_code == 200
            reqs = rl.json()["items"]
            req = next((x for x in reqs if x["id"] == primary_user["user"]["id"]), None)
            assert req is not None
            resp = requests.post(f"{api}/friends/respond",
                                 json={"request_id": req["request_id"], "accept": True},
                                 headers=friend_user["headers"], timeout=10)
            assert resp.status_code == 200
            assert resp.json()["status"] == "accepted"

        # verify friends list
        friends = requests.get(f"{api}/friends", headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(f["id"] == friend_user["user"]["id"] for f in friends)

    def test_chat_send_and_receive(self, api, primary_user, friend_user):
        text = f"TEST_hello_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{api}/chats/{friend_user['user']['id']}/messages",
                          json={"text": text}, headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text

        # from friend's perspective, path uses primary's id
        r2 = requests.get(f"{api}/chats/{primary_user['user']['id']}/messages",
                          headers=friend_user["headers"], timeout=10)
        assert r2.status_code == 200
        msgs = r2.json()["items"]
        assert any(m["text"] == text for m in msgs)

        # /chats overview shows conversation
        r3 = requests.get(f"{api}/chats", headers=friend_user["headers"], timeout=10)
        assert r3.status_code == 200
        assert any(c["id"] == primary_user["user"]["id"] for c in r3.json()["items"])

    def test_feed_post_like_comment(self, api, primary_user, friend_user):
        # create post as friend
        r = requests.post(f"{api}/feed", json={"text": "TEST_post_from_friend2"},
                          headers=friend_user["headers"], timeout=10)
        assert r.status_code == 200
        post_id = r.json()["id"]

        # primary sees it in feed
        feed = requests.get(f"{api}/feed", headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(p["id"] == post_id for p in feed)

        # like toggle
        r1 = requests.post(f"{api}/feed/{post_id}/like", headers=primary_user["headers"], timeout=10)
        assert r1.status_code == 200 and r1.json()["liked"] is True
        assert r1.json()["like_count"] >= 1

        r2 = requests.post(f"{api}/feed/{post_id}/like", headers=primary_user["headers"], timeout=10)
        assert r2.status_code == 200 and r2.json()["liked"] is False

        # comment
        c = requests.post(f"{api}/feed/{post_id}/comments", json={"text": "TEST_comment"},
                         headers=primary_user["headers"], timeout=10)
        assert c.status_code == 200
        cl = requests.get(f"{api}/feed/{post_id}/comments",
                         headers=primary_user["headers"], timeout=10).json()["items"]
        assert any(x["text"] == "TEST_comment" for x in cl)
        # ensure raw mongo _id is not leaked in comment docs
        assert all("_id" not in c for c in cl)
