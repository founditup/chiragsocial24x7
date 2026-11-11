"""Iteration 3 tests: Razorpay premium, coach quota gating, richer chat (voice/image/type validation)."""
import base64
import time
import uuid
import requests
import pytest


# ---------------- Helpers ----------------

def _ensure_friends(api, primary_user, friend_user):
    """Make sure primary and friend are friends. Idempotent."""
    r = requests.get(f"{api}/friends", headers=primary_user["headers"], timeout=10)
    if r.status_code == 200:
        for f in r.json().get("items", []):
            if f.get("id") == friend_user["user"]["id"]:
                return
    # send + accept
    requests.post(f"{api}/friends/request", json={"user_id": friend_user["user"]["id"]}, headers=primary_user["headers"], timeout=10)
    reqs = requests.get(f"{api}/friends/requests", headers=friend_user["headers"], timeout=10)
    if reqs.status_code == 200:
        for rq in reqs.json().get("items", []):
            if rq.get("from_user_id") == primary_user["user"]["id"]:
                requests.post(f"{api}/friends/accept", json={"request_id": rq["id"]}, headers=friend_user["headers"], timeout=10)
                return


# ---------------- Premium status / order / verify ----------------

class TestPremiumStatus:
    def test_status_shape(self, api, primary_user):
        r = requests.get(f"{api}/premium/status", headers=primary_user["headers"], timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["premium"] is False
        assert d["configured"] is False, "keys are placeholders; should report unconfigured"
        assert isinstance(d["plans"], list) and len(d["plans"]) == 2
        by_key = {p["key"]: p for p in d["plans"]}
        assert by_key["monthly"]["price"] == 499
        assert by_key["lifetime"]["price"] == 2999

    def test_order_503_when_keys_placeholder(self, api, primary_user):
        r = requests.post(f"{api}/premium/order", json={"plan": "monthly"}, headers=primary_user["headers"], timeout=15)
        assert r.status_code == 503, f"expected 503, got {r.status_code}: {r.text}"
        assert "configured" in r.text.lower() or "razorpay" in r.text.lower()

    def test_order_invalid_plan_400(self, api, primary_user):
        r = requests.post(f"{api}/premium/order", json={"plan": "yearly"}, headers=primary_user["headers"], timeout=10)
        assert r.status_code == 400

    def test_verify_unknown_order_404(self, api):
        body = {
            "razorpay_order_id": f"order_TEST_{uuid.uuid4().hex[:10]}",
            "razorpay_payment_id": f"pay_TEST_{uuid.uuid4().hex[:10]}",
            "razorpay_signature": "sig_deadbeef",
        }
        r = requests.post(f"{api}/premium/verify", json=body, timeout=10)
        assert r.status_code == 404

    def test_checkout_bogus_order_404(self, api):
        r = requests.get(f"{api}/premium/checkout", params={"order_id": "bogus_xyz"}, timeout=10)
        assert r.status_code == 404


# ---------------- Coach quota gating ----------------

class TestCoachQuota:
    def test_quota_shape_free_user(self, api, guest_user):
        r = requests.get(f"{api}/coach/quota", headers=guest_user["headers"], timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["premium"] is False
        assert d["limit"] == 5
        assert d["remaining"] == 5
        assert d["used"] == 0

    def test_402_after_5_messages_fresh_guest(self, api, guest_user):
        """Send 5 short coach messages, then the 6th must 402."""
        headers = guest_user["headers"]
        for i in range(5):
            r = requests.post(
                f"{api}/coach/chat",
                json={"message": "hi"},
                headers=headers,
                stream=True,
                timeout=45,
            )
            assert r.status_code == 200, f"message #{i + 1} failed: {r.status_code} {r.text[:200]}"
            # Drain minimal SSE to complete the write, then close
            for _ in r.iter_content(chunk_size=256):
                break
            r.close()
            time.sleep(0.3)

        # 6th should be blocked
        r6 = requests.post(f"{api}/coach/chat", json={"message": "hi"}, headers=headers, timeout=15)
        assert r6.status_code == 402, f"expected 402 after 5 messages, got {r6.status_code}: {r6.text[:200]}"

        # And quota now reflects used>=5, remaining=0
        q = requests.get(f"{api}/coach/quota", headers=headers, timeout=10).json()
        assert q["used"] >= 5
        assert q["remaining"] == 0


# ---------------- Chat: voice / image / type validation ----------------

# 1s of silence encoded as tiny valid MP4-ish bytes (we just need something base64 that decodes)
DUMMY_AUDIO_BYTES = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 32
DUMMY_AUDIO_B64 = base64.b64encode(DUMMY_AUDIO_BYTES).decode("ascii")
DUMMY_AUDIO_DATA_URI = f"data:audio/mp4;base64,{DUMMY_AUDIO_B64}"

# 1x1 red PNG
DUMMY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="
)
DUMMY_IMAGE_DATA_URI = f"data:image/png;base64,{DUMMY_PNG_B64}"


class TestChatMessages:
    def test_send_voice_and_fetch_audio(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        payload = {
            "type": "voice",
            "audio": DUMMY_AUDIO_DATA_URI,
            "audio_mime": "audio/mp4",
            "duration": 3.0,
            "text": "",
        }
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json=payload, headers=primary_user["headers"], timeout=15,
        )
        assert r.status_code == 200, r.text
        doc = r.json()
        assert doc["type"] == "voice"
        assert doc.get("duration") == 3.0
        assert "audio" not in doc or doc.get("audio") is None, "audio blob must not be echoed in POST response"
        assert doc.get("id")

        # media endpoint returns raw audio bytes with correct content-type
        m = requests.get(f"{api}/media/audio/{doc['id']}", timeout=15)
        assert m.status_code == 200, m.text
        assert m.headers.get("content-type", "").startswith("audio/")
        assert len(m.content) > 0

    def test_send_image_message(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "image", "image": DUMMY_IMAGE_DATA_URI, "text": ""},
            headers=primary_user["headers"], timeout=15,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["type"] == "image"
        assert d.get("image"), "image URI should be preserved on send response"

    def test_empty_text_400(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "text", "text": "   "},
            headers=primary_user["headers"], timeout=10,
        )
        assert r.status_code == 400

    def test_invalid_type_400(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "sticker", "text": "hi"},
            headers=primary_user["headers"], timeout=10,
        )
        assert r.status_code == 400

    def test_voice_missing_audio_400(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "voice", "text": "", "duration": 1.0},
            headers=primary_user["headers"], timeout=10,
        )
        assert r.status_code == 400

    def test_image_missing_400(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        r = requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "image", "text": ""},
            headers=primary_user["headers"], timeout=10,
        )
        assert r.status_code == 400

    def test_messages_list_omits_audio_blob(self, api, primary_user, friend_user):
        _ensure_friends(api, primary_user, friend_user)
        # Send a voice + image to ensure at least one of each exists
        requests.post(
            f"{api}/chats/{friend_user['user']['id']}/messages",
            json={"type": "voice", "audio": DUMMY_AUDIO_DATA_URI, "duration": 2.5, "text": ""},
            headers=primary_user["headers"], timeout=15,
        )
        r = requests.get(f"{api}/chats/{friend_user['user']['id']}/messages",
                         headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200
        items = r.json()["items"]
        voice_items = [m for m in items if m.get("type") == "voice"]
        assert voice_items, "expected at least one voice message"
        for v in voice_items:
            assert "audio" not in v or v.get("audio") is None, "list must not include raw audio blob"
            assert "duration" in v
            assert v.get("type") == "voice"

    def test_chats_list_last_message_no_blobs(self, api, primary_user):
        r = requests.get(f"{api}/chats", headers=primary_user["headers"], timeout=15)
        assert r.status_code == 200
        for item in r.json().get("items", []):
            lm = item.get("last_message") or {}
            assert "audio" not in lm or lm.get("audio") is None
            assert "image" not in lm or lm.get("image") is None


class TestGroupMessages:
    def test_group_empty_text_400(self, api, primary_user):
        # find or create a group owned by primary
        r = requests.get(f"{api}/groups", headers=primary_user["headers"], timeout=10)
        gid = None
        if r.status_code == 200:
            for g in r.json().get("items", []):
                gid = g["id"]; break
        if not gid:
            cr = requests.post(f"{api}/groups", json={"name": f"TEST_grp_{uuid.uuid4().hex[:6]}", "description": "t", "privacy": "public"},
                               headers=primary_user["headers"], timeout=10)
            if cr.status_code == 200:
                gid = cr.json().get("id")
        if not gid:
            pytest.skip("Could not obtain a group id for this test")

        r = requests.post(f"{api}/groups/{gid}/messages",
                          json={"text": "   "}, headers=primary_user["headers"], timeout=10)
        assert r.status_code == 400
