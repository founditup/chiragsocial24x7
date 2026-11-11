import os
import uuid
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    raise RuntimeError("EXPO_PUBLIC_BACKEND_URL not set in frontend/.env")

API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def api():
    return API


@pytest.fixture(scope="session")
def primary_user(api):
    """Existing seeded tester user; login (or register if missing)."""
    creds = {"email": "tester@quitbuddy.com", "password": "Test123!"}
    r = requests.post(f"{api}/auth/login", json=creds, timeout=15)
    if r.status_code != 200:
        reg = {
            "email": "tester@quitbuddy.com",
            "password": "Test123!",
            "username": "tester1",
            "display_name": "Test Buddy",
        }
        r = requests.post(f"{api}/auth/register", json=reg, timeout=15)
    assert r.status_code == 200, f"primary auth failed: {r.status_code} {r.text}"
    data = r.json()
    return {"token": data["token"], "user": data["user"], "headers": {"Authorization": f"Bearer {data['token']}"}}


@pytest.fixture(scope="session")
def friend_user(api):
    """Register or login a second user for social flow tests."""
    creds = {"email": "friend2@quitbuddy.com", "password": "Test123!"}
    r = requests.post(f"{api}/auth/login", json=creds, timeout=15)
    if r.status_code != 200:
        reg = {
            "email": "friend2@quitbuddy.com",
            "password": "Test123!",
            "username": "friend2",
            "display_name": "Friend Two",
        }
        r = requests.post(f"{api}/auth/register", json=reg, timeout=15)
        assert r.status_code == 200, f"friend register failed: {r.status_code} {r.text}"
    else:
        assert r.status_code == 200
    data = r.json()
    return {"token": data["token"], "user": data["user"], "headers": {"Authorization": f"Bearer {data['token']}"}}


@pytest.fixture
def guest_user(api):
    r = requests.post(f"{api}/auth/guest", timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    return {"token": data["token"], "user": data["user"], "headers": {"Authorization": f"Bearer {data['token']}"}}
