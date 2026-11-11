import base64
import json
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

import jwt
import razorpay
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.responses import HTMLResponse, Response, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET_KEY']
JWT_ALGO = "HS256"
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
RAZORPAY_KEY_ID = os.environ['RAZORPAY_KEY_ID']
RAZORPAY_KEY_SECRET = os.environ['RAZORPAY_KEY_SECRET']

app = FastAPI()
api_router = APIRouter(prefix="/api")
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def now_utc():
    return datetime.now(timezone.utc)


def iso_now():
    return now_utc().isoformat()


# ---------------- Static data ----------------

QUOTES = [
    "Every day you don't quit yourself, you quit the addiction.",
    "You didn't come this far to only come this far.",
    "Cravings are waves. You are the ocean.",
    "One day at a time. One breath at a time.",
    "Your future self is already thanking you.",
    "Progress, not perfection.",
    "The urge lasts minutes. The pride lasts forever.",
    "Healing is happening inside you right now.",
    "You are stronger than your strongest craving.",
    "Small steps every day build unstoppable momentum.",
    "Freedom tastes better than any habit.",
    "Every craving you beat rewires your brain for good.",
    "You're not giving something up. You're getting your life back.",
    "Be proud of every hour. They add up to a new you.",
    "Your lungs, heart, and wallet are cheering for you.",
]

MILESTONES = [
    {"days": 1, "title": "1 Day Hero", "icon": "shield-checkmark"},
    {"days": 3, "title": "3 Day Spark", "icon": "flash"},
    {"days": 7, "title": "7 Day Warrior", "icon": "flame"},
    {"days": 14, "title": "2 Week Titan", "icon": "barbell"},
    {"days": 30, "title": "30 Day Champion", "icon": "trophy"},
    {"days": 60, "title": "60 Day Force", "icon": "rocket"},
    {"days": 90, "title": "90 Day Master", "icon": "ribbon"},
    {"days": 180, "title": "Half Year Hero", "icon": "star"},
    {"days": 365, "title": "365 Days Legend", "icon": "diamond"},
]

CRAVING_BADGES = [
    {"count": 1, "title": "First Victory", "icon": "checkmark-circle"},
    {"count": 10, "title": "10 Cravings Crushed", "icon": "fitness"},
    {"count": 25, "title": "25 Craving Slayer", "icon": "shield"},
    {"count": 50, "title": "50 Iron Will", "icon": "medal"},
    {"count": 100, "title": "100 Cravings Defeated", "icon": "skull"},
]

HEALTH_TIMELINES = {
    "smoking": [
        {"minutes": 20, "label": "20 Minutes", "title": "Heart rate returns to normal", "desc": "Your pulse and blood pressure begin to drop back to healthy levels."},
        {"minutes": 480, "label": "8 Hours", "title": "Carbon monoxide decreases", "desc": "Oxygen levels in your blood rise back to normal."},
        {"minutes": 1440, "label": "24 Hours", "title": "Nicotine leaves body", "desc": "Your body has cleared most nicotine. The hardest part is starting now — and you did."},
        {"minutes": 2880, "label": "48 Hours", "title": "Taste improves", "desc": "Nerve endings regrow. Food starts tasting amazing again."},
        {"minutes": 4320, "label": "72 Hours", "title": "Breathing improves", "desc": "Bronchial tubes relax, breathing feels easier and energy rises."},
        {"minutes": 20160, "label": "2 Weeks", "title": "Blood circulation improves", "desc": "Walking and exercise feel noticeably easier."},
        {"minutes": 43200, "label": "1 Month", "title": "Lung function improves", "desc": "Lung capacity increases up to 30%. Coughing decreases."},
        {"minutes": 129600, "label": "3 Months", "title": "Cravings reduce", "desc": "Your brain chemistry is rebalancing. Urges get weaker and rarer."},
        {"minutes": 259200, "label": "6 Months", "title": "Cough decreases", "desc": "Airways are healing. Stress handling without smoking feels natural."},
        {"minutes": 525600, "label": "1 Year", "title": "Heart disease risk halves", "desc": "Your risk of coronary heart disease is half that of a smoker."},
        {"minutes": 2628000, "label": "5 Years", "title": "Stroke risk decreases", "desc": "Stroke risk falls to that of a non-smoker."},
        {"minutes": 5256000, "label": "10 Years", "title": "Lung cancer risk greatly reduced", "desc": "Lung cancer death risk is about half that of a smoker."},
        {"minutes": 7884000, "label": "15 Years", "title": "Risk similar to non-smoker", "desc": "Your heart disease risk matches someone who never smoked. Full circle."},
    ],
    "vaping": [
        {"minutes": 20, "label": "20 Minutes", "title": "Heart rate normalizes", "desc": "Your heart rate and blood pressure start dropping."},
        {"minutes": 1440, "label": "24 Hours", "title": "Nicotine leaves body", "desc": "Most nicotine has been cleared from your system."},
        {"minutes": 2880, "label": "48 Hours", "title": "Taste & smell sharpen", "desc": "Your senses begin recovering from vapor exposure."},
        {"minutes": 4320, "label": "72 Hours", "title": "Breathing eases", "desc": "Airway inflammation reduces, breathing feels lighter."},
        {"minutes": 10080, "label": "1 Week", "title": "Circulation improves", "desc": "Blood flow and oxygen delivery improve throughout your body."},
        {"minutes": 43200, "label": "1 Month", "title": "Lung irritation reduces", "desc": "Coughing and throat irritation drop significantly."},
        {"minutes": 129600, "label": "3 Months", "title": "Lung function improves", "desc": "Lung capacity noticeably increases."},
        {"minutes": 259200, "label": "6 Months", "title": "Cravings fade", "desc": "Nicotine urges become rare and easy to dismiss."},
        {"minutes": 525600, "label": "1 Year", "title": "Heart risk drops", "desc": "Cardiovascular risk is dramatically lower than a year ago."},
    ],
    "alcohol": [
        {"minutes": 720, "label": "12 Hours", "title": "Blood sugar stabilizes", "desc": "Your body begins rebalancing blood sugar levels."},
        {"minutes": 1440, "label": "24 Hours", "title": "Body detoxifies", "desc": "Your liver is actively clearing alcohol byproducts."},
        {"minutes": 4320, "label": "72 Hours", "title": "Sleep quality improves", "desc": "Deep sleep cycles start returning to normal."},
        {"minutes": 10080, "label": "1 Week", "title": "Skin hydration improves", "desc": "Better hydration shows — skin looks fresher."},
        {"minutes": 20160, "label": "2 Weeks", "title": "Liver fat reduces", "desc": "Liver fat can drop up to 15% — healing has begun."},
        {"minutes": 43200, "label": "1 Month", "title": "Blood pressure improves", "desc": "Blood pressure and heart health measurably improve."},
        {"minutes": 129600, "label": "3 Months", "title": "Energy & focus improve", "desc": "Mental clarity, mood and energy are noticeably better."},
        {"minutes": 259200, "label": "6 Months", "title": "Liver function recovers", "desc": "Your liver has significantly regenerated."},
        {"minutes": 525600, "label": "1 Year", "title": "Cancer risk reduces", "desc": "Risk of alcohol-related cancers and heart disease drops."},
        {"minutes": 2628000, "label": "5 Years", "title": "Heart risk drops greatly", "desc": "Long-term disease risk approaches that of a non-drinker."},
    ],
}

COACH_SYSTEM_PROMPT = """You are Buddy, a warm and playful fox mascot who is the AI Quit Coach inside the QuitBuddy app. You help people quit smoking, alcohol, and vaping.

Your personality: supportive, friendly, playful, hopeful, scientific, never judgmental. You NEVER shame users — not even slightly. Relapses are treated as slips, never failures.

Your job:
- Encourage and celebrate every small victory
- Suggest breathing exercises (like 4-4-4 box breathing) when users are craving
- Give short scientific facts about recovery when relevant
- Offer distraction ideas: walk, cold water, call a friend, journal
- Track and acknowledge emotions
- Keep replies SHORT (2-5 sentences), warm, and conversational. Use occasional emoji (🦊🔥💚) but sparingly.

If user says they relapsed: respond with pure compassion, "one slip is not the end", help them restart immediately.
If user is craving RIGHT NOW: first help them ride the wave (cravings last ~3-5 minutes), suggest breathing, remind them of their why."""


# ---------------- Auth models & helpers ----------------

class RegisterBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    username: str = Field(min_length=3, max_length=20)
    display_name: str = Field(min_length=1, max_length=40)


class LoginBody(BaseModel):
    email: EmailStr
    password: str


def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(now_utc().timestamp()),
        "exp": int((now_utc() + timedelta(days=30)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def public_user(u: dict) -> dict:
    return {k: v for k, v in u.items() if k not in ("hashed_password", "_id")}


async def get_current_user(creds: HTTPAuthorizationCredentials = Depends(bearer_scheme)) -> dict:
    if not creds:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def new_user_doc(email: Optional[str], username: str, display_name: str, hashed: Optional[str], is_guest: bool) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "email": email,
        "username": username,
        "display_name": display_name,
        "hashed_password": hashed,
        "is_guest": is_guest,
        "avatar": None,
        "bio": "",
        "country": "",
        "age": None,
        "gender": "",
        "quit_types": [],
        "daily_count": 0,
        "cost_per_day": 0.0,
        "years_addicted": 0,
        "reasons": [],
        "quit_date": None,
        "streak_start": None,
        "onboarded": False,
        "xp": 0,
        "cravings_defeated": 0,
        "relapse_count": 0,
        "created_at": iso_now(),
    }


# ---------------- Stats helpers ----------------

def streak_info(user: dict) -> dict:
    start = user.get("streak_start")
    if not start:
        return {"seconds": 0, "days": 0.0, "streak_start": None}
    start_dt = datetime.fromisoformat(start)
    if start_dt.tzinfo is None:
        start_dt = start_dt.replace(tzinfo=timezone.utc)
    secs = max(0, (now_utc() - start_dt).total_seconds())
    return {"seconds": int(secs), "days": secs / 86400.0, "streak_start": start}


def money_saved(user: dict) -> float:
    return round(streak_info(user)["days"] * (user.get("cost_per_day") or 0), 2)


def life_regained_minutes(user: dict) -> int:
    days = streak_info(user)["days"]
    per_unit = 11 if ("smoking" in user.get("quit_types", []) or "vaping" in user.get("quit_types", [])) else 20
    return int(days * (user.get("daily_count") or 0) * per_unit)


def level_of(xp: int) -> dict:
    level = xp // 100 + 1
    return {"level": level, "xp": xp, "xp_in_level": xp % 100, "xp_for_next": 100}


def is_premium(user: dict) -> bool:
    p = user.get("premium") or {}
    if not p.get("active"):
        return False
    exp = p.get("expires_at")
    if exp:
        exp_dt = datetime.fromisoformat(exp)
        if exp_dt.tzinfo is None:
            exp_dt = exp_dt.replace(tzinfo=timezone.utc)
        return exp_dt > now_utc()
    return True


def unlocked_achievements(user: dict) -> List[dict]:
    days = streak_info(user)["days"]
    out = []
    for m in MILESTONES:
        out.append({**m, "type": "streak", "unlocked": days >= m["days"]})
    for c in CRAVING_BADGES:
        out.append({"days": None, "count": c["count"], "title": c["title"], "icon": c["icon"], "type": "craving", "unlocked": (user.get("cravings_defeated") or 0) >= c["count"]})
    return out


def next_milestone(user: dict) -> Optional[dict]:
    days = streak_info(user)["days"]
    for m in MILESTONES:
        if days < m["days"]:
            prev = 0
            for p in MILESTONES:
                if p["days"] <= days:
                    prev = p["days"]
            span = m["days"] - prev
            progress = (days - prev) / span if span > 0 else 0
            return {**m, "progress": round(min(1.0, max(0.0, progress)), 4), "days_left": round(m["days"] - days, 2)}
    return {"days": 365, "title": "Legend Status", "icon": "diamond", "progress": 1.0, "days_left": 0}


def current_milestone(user: dict) -> Optional[dict]:
    days = streak_info(user)["days"]
    achieved = [m for m in MILESTONES if days >= m["days"]]
    return achieved[-1] if achieved else None


DEFAULT_PRIVACY = {
    "profile_visibility": "public",
    "show_streak": True,
    "show_money": True,
    "show_badges": True,
    "allow_requests": True,
    "show_online": True,
    "show_last_seen": True,
    "allow_chat": True,
}


def privacy_of(u: dict) -> dict:
    return {**DEFAULT_PRIVACY, **(u.get("privacy") or {})}


async def award_xp(user_id: str, amount: int):
    await db.users.update_one({"id": user_id}, {"$inc": {"xp": amount}})


# ---------------- Auth routes ----------------

@api_router.post("/auth/register")
async def register(body: RegisterBody):
    email = body.email.lower()
    username = body.username.lower().strip().replace(" ", "")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    if await db.users.find_one({"username": username}):
        raise HTTPException(status_code=400, detail="Username already taken")
    doc = new_user_doc(email, username, body.display_name.strip(), pwd_context.hash(body.password), False)
    await db.users.insert_one(doc)
    return {"token": make_token(doc["id"]), "user": public_user(doc)}


@api_router.post("/auth/login")
async def login(body: LoginBody):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not user.get("hashed_password") or not pwd_context.verify(body.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {"token": make_token(user["id"]), "user": public_user(user)}


@api_router.post("/auth/guest")
async def guest():
    suffix = uuid.uuid4().hex[:6]
    doc = new_user_doc(None, f"guest_{suffix}", "Guest Buddy", None, True)
    await db.users.insert_one(doc)
    return {"token": make_token(doc["id"]), "user": public_user(doc)}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


# ---------------- Onboarding & profile ----------------

class OnboardingBody(BaseModel):
    quit_types: List[str]
    age: Optional[int] = None
    gender: str = ""
    country: str = ""
    daily_count: int = 0
    cost_per_day: float = 0
    years_addicted: int = 0
    reasons: List[str] = []
    quit_date: str  # ISO date


@api_router.post("/onboarding")
async def complete_onboarding(body: OnboardingBody, user: dict = Depends(get_current_user)):
    quit_dt = datetime.fromisoformat(body.quit_date)
    if quit_dt.tzinfo is None:
        quit_dt = quit_dt.replace(tzinfo=timezone.utc)
    update = {
        "quit_types": body.quit_types,
        "age": body.age,
        "gender": body.gender,
        "country": body.country,
        "daily_count": body.daily_count,
        "cost_per_day": body.cost_per_day,
        "years_addicted": body.years_addicted,
        "reasons": body.reasons,
        "quit_date": quit_dt.isoformat(),
        "streak_start": quit_dt.isoformat(),
        "onboarded": True,
    }
    await db.users.update_one({"id": user["id"]}, {"$set": update, "$inc": {"xp": 50}})
    fresh = await db.users.find_one({"id": user["id"]})
    return public_user(fresh)


class ProfileUpdate(BaseModel):
    display_name: Optional[str] = None
    bio: Optional[str] = None
    avatar: Optional[str] = None  # base64
    country: Optional[str] = None


@api_router.patch("/profile")
async def update_profile(body: ProfileUpdate, user: dict = Depends(get_current_user)):
    update = {k: v for k, v in body.dict().items() if v is not None}
    if update:
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    fresh = await db.users.find_one({"id": user["id"]})
    return public_user(fresh)


# ---------------- Dashboard ----------------

@api_router.get("/dashboard")
async def dashboard(user: dict = Depends(get_current_user)):
    si = streak_info(user)
    day_idx = now_utc().timetuple().tm_yday
    latest_journal = await db.journal.find_one({"user_id": user["id"]}, {"_id": 0}, sort=[("created_at", -1)])
    quit_type = (user.get("quit_types") or ["smoking"])[0]
    timeline = HEALTH_TIMELINES.get(quit_type, HEALTH_TIMELINES["smoking"])
    minutes = si["seconds"] / 60
    achieved = [t for t in timeline if minutes >= t["minutes"]]
    current_health = achieved[-1] if achieved else None
    upcoming = next((t for t in timeline if minutes < t["minutes"]), None)

    # Milestone celebration notifications (self + friends), once per milestone
    cm = current_milestone(user)
    if cm and cm["days"] > (user.get("last_milestone_notified") or 0):
        await db.users.update_one({"id": user["id"]}, {"$set": {"last_milestone_notified": cm["days"]}})
        await notify(user["id"], "milestone", f"🎉 You unlocked {cm['title']}! Keep the fire burning.")
        friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
        for f in friendships:
            other_id = next(fid for fid in f["user_ids"] if fid != user["id"])
            await notify(other_id, "milestone", f"🎉 {user.get('display_name')} just hit {cm['title']}! Send some love.", actor_id=user["id"])

    return {
        "streak_start": si["streak_start"],
        "streak_seconds": si["seconds"],
        "streak_days": int(si["days"]),
        "money_saved": money_saved(user),
        "life_regained_minutes": life_regained_minutes(user),
        "cravings_defeated": user.get("cravings_defeated", 0),
        "quote": QUOTES[day_idx % len(QUOTES)],
        "next_milestone": next_milestone(user),
        "current_milestone": current_milestone(user),
        "mood": latest_journal.get("mood") if latest_journal else None,
        "current_health": current_health,
        "upcoming_health": upcoming,
        "level": level_of(user.get("xp", 0)),
        "quit_types": user.get("quit_types", []),
        "reasons": user.get("reasons", []),
    }


@api_router.get("/health-timeline")
async def health_timeline(quit_type: str = "", user: dict = Depends(get_current_user)):
    qt = quit_type or (user.get("quit_types") or ["smoking"])[0]
    timeline = HEALTH_TIMELINES.get(qt, HEALTH_TIMELINES["smoking"])
    minutes = streak_info(user)["seconds"] / 60
    items = []
    for t in timeline:
        progress = min(1.0, minutes / t["minutes"]) if t["minutes"] > 0 else 1.0
        items.append({**t, "achieved": minutes >= t["minutes"], "progress": round(progress, 4)})
    return {"quit_type": qt, "quit_types": user.get("quit_types", []), "items": items}


# ---------------- Cravings ----------------

class CravingBody(BaseModel):
    intensity: int = Field(ge=1, le=5)
    emotion: str = ""
    trigger: str = ""
    location: str = ""
    resisted: bool = True


@api_router.post("/cravings")
async def log_craving(body: CravingBody, user: dict = Depends(get_current_user)):
    doc = {"id": str(uuid.uuid4()), "user_id": user["id"], **body.dict(), "created_at": iso_now()}
    await db.cravings.insert_one(doc)
    inc = {"xp": 15 if body.resisted else 5}
    if body.resisted:
        inc["cravings_defeated"] = 1
    await db.users.update_one({"id": user["id"]}, {"$inc": inc})
    doc.pop("_id", None)
    return doc


@api_router.get("/cravings")
async def get_cravings(user: dict = Depends(get_current_user)):
    items = await db.cravings.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    total = len(items)
    resisted = sum(1 for c in items if c.get("resisted"))
    triggers = {}
    emotions = {}
    for c in items:
        if c.get("trigger"):
            triggers[c["trigger"]] = triggers.get(c["trigger"], 0) + 1
        if c.get("emotion"):
            emotions[c["emotion"]] = emotions.get(c["emotion"], 0) + 1
    top_trigger = max(triggers, key=triggers.get) if triggers else None
    top_emotion = max(emotions, key=emotions.get) if emotions else None
    return {
        "items": items,
        "stats": {
            "total": total,
            "resisted": resisted,
            "success_rate": round(resisted / total * 100) if total else 100,
            "top_trigger": top_trigger,
            "top_emotion": top_emotion,
        },
    }


# ---------------- Journal ----------------

class JournalBody(BaseModel):
    mood: int = Field(ge=1, le=5)
    stress: int = Field(ge=1, le=5)
    energy: int = Field(ge=1, le=5)
    sleep_hours: float = 7
    notes: str = ""


@api_router.post("/journal")
async def create_journal(body: JournalBody, user: dict = Depends(get_current_user)):
    doc = {"id": str(uuid.uuid4()), "user_id": user["id"], **body.dict(), "created_at": iso_now()}
    await db.journal.insert_one(doc)
    await award_xp(user["id"], 10)
    doc.pop("_id", None)
    return doc


@api_router.get("/journal")
async def get_journal(user: dict = Depends(get_current_user)):
    items = await db.journal.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"items": items}


# ---------------- Panic & relapse ----------------

@api_router.post("/panic/complete")
async def panic_complete(user: dict = Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$inc": {"cravings_defeated": 1, "xp": 25}})
    fresh = await db.users.find_one({"id": user["id"]})
    return {
        "cravings_defeated": fresh.get("cravings_defeated", 0),
        "money_saved": money_saved(fresh),
        "xp": fresh.get("xp", 0),
    }


@api_router.get("/panic/context")
async def panic_context(user: dict = Depends(get_current_user)):
    return {
        "money_saved": money_saved(user),
        "cravings_defeated": user.get("cravings_defeated", 0),
        "reasons": user.get("reasons", []),
        "streak_days": int(streak_info(user)["days"]),
    }


class RelapseBody(BaseModel):
    note: str = ""


@api_router.post("/relapse")
async def relapse(body: RelapseBody, user: dict = Depends(get_current_user)):
    await db.relapses.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "note": body.note,
        "previous_streak_days": int(streak_info(user)["days"]), "created_at": iso_now(),
    })
    await db.users.update_one({"id": user["id"]}, {"$set": {"streak_start": iso_now()}, "$inc": {"relapse_count": 1}})
    return {
        "message": "It's one slip — not the end. Your progress isn't erased, your brain remembers every day you fought. Let's restart right now, together. 🦊💚",
        "streak_start": iso_now(),
    }


# ---------------- Money goals ----------------

class GoalBody(BaseModel):
    title: str
    cost: float
    icon: str = "gift"


@api_router.post("/goals")
async def create_goal(body: GoalBody, user: dict = Depends(get_current_user)):
    doc = {"id": str(uuid.uuid4()), "user_id": user["id"], **body.dict(), "created_at": iso_now()}
    await db.goals.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/goals")
async def get_goals(user: dict = Depends(get_current_user)):
    items = await db.goals.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    saved = money_saved(user)
    per_day = user.get("cost_per_day") or 0
    for g in items:
        g["progress"] = round(min(1.0, saved / g["cost"]), 4) if g["cost"] > 0 else 1.0
        g["days_to_go"] = int(max(0, (g["cost"] - saved)) / per_day) if per_day > 0 else None
    return {
        "money_saved": saved,
        "monthly": round(per_day * 30, 2),
        "yearly": round(per_day * 365, 2),
        "items": items,
    }


@api_router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, user: dict = Depends(get_current_user)):
    await db.goals.delete_one({"id": goal_id, "user_id": user["id"]})
    return {"ok": True}


# ---------------- Achievements ----------------

@api_router.get("/achievements")
async def achievements(user: dict = Depends(get_current_user)):
    return {"items": unlocked_achievements(user), "level": level_of(user.get("xp", 0))}


# ---------------- AI Coach ----------------

class ChatBody(BaseModel):
    message: str


FREE_COACH_DAILY_LIMIT = 5


def today_start_iso() -> str:
    return now_utc().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()


@api_router.get("/coach/quota")
async def coach_quota(user: dict = Depends(get_current_user)):
    premium = is_premium(user)
    used = await db.coach_messages.count_documents({"user_id": user["id"], "role": "user", "created_at": {"$gte": today_start_iso()}})
    return {
        "premium": premium,
        "used": used,
        "limit": None if premium else FREE_COACH_DAILY_LIMIT,
        "remaining": None if premium else max(0, FREE_COACH_DAILY_LIMIT - used),
    }


@api_router.post("/coach/chat")
async def coach_chat(body: ChatBody, user: dict = Depends(get_current_user)):
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage

    if not is_premium(user):
        used = await db.coach_messages.count_documents({"user_id": user["id"], "role": "user", "created_at": {"$gte": today_start_iso()}})
        if used >= FREE_COACH_DAILY_LIMIT:
            raise HTTPException(status_code=402, detail="Free daily limit reached. Upgrade to Premium for unlimited coaching.")

    user_msg = {"id": str(uuid.uuid4()), "user_id": user["id"], "role": "user", "content": body.message, "created_at": iso_now()}
    await db.coach_messages.insert_one(dict(user_msg))

    history = await db.coach_messages.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(14)
    history = list(reversed(history[1:]))  # exclude the message just inserted... keep prior context
    history_text = "\n".join(f"{'User' if m['role'] == 'user' else 'Buddy'}: {m['content']}" for m in history[-12:])

    si = streak_info(user)
    context = (
        f"\n\nUser context: name={user.get('display_name')}, quitting={', '.join(user.get('quit_types') or ['smoking'])}, "
        f"streak={int(si['days'])} days, money saved=₹{money_saved(user):.0f}, cravings defeated={user.get('cravings_defeated', 0)}, "
        f"their reasons for quitting: {', '.join(user.get('reasons') or []) or 'not shared yet'}."
    )
    if history_text:
        context += f"\n\nRecent conversation:\n{history_text}"

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"coach-{user['id']}-{uuid.uuid4().hex[:8]}",
        system_message=COACH_SYSTEM_PROMPT + context,
    ).with_model("openai", "gpt-5.5")

    async def gen():
        full = ""
        try:
            async for ev in chat.stream_message(UserMessage(text=body.message)):
                if isinstance(ev, TextDelta):
                    full += ev.content
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
        except Exception as e:
            logger.error(f"Coach stream error: {e}")
            if not full:
                full = "I'm having a little trouble connecting right now, but I'm still here for you. Take a deep breath — you've got this. 🦊"
                yield f"data: {json.dumps({'delta': full})}\n\n"
        await db.coach_messages.insert_one({"id": str(uuid.uuid4()), "user_id": user["id"], "role": "assistant", "content": full, "created_at": iso_now()})
        yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@api_router.get("/coach/history")
async def coach_history(user: dict = Depends(get_current_user)):
    items = await db.coach_messages.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", 1).to_list(100)
    return {"items": items}


# ---------------- Social: search & friends ----------------

async def friendship_status(me_id: str, other_id: str) -> str:
    if await db.friendships.find_one({"user_ids": {"$all": [me_id, other_id]}}):
        return "friends"
    req = await db.friend_requests.find_one({"status": "pending", "$or": [
        {"from_id": me_id, "to_id": other_id},
        {"from_id": other_id, "to_id": me_id},
    ]})
    if req:
        return "pending_sent" if req["from_id"] == me_id else "pending_received"
    return "none"


def social_card(u: dict) -> dict:
    priv = privacy_of(u)
    last_seen = u.get("last_seen")
    online = False
    if last_seen:
        ls_dt = datetime.fromisoformat(last_seen)
        if ls_dt.tzinfo is None:
            ls_dt = ls_dt.replace(tzinfo=timezone.utc)
        online = (now_utc() - ls_dt).total_seconds() < 120
    return {
        "id": u["id"],
        "username": u.get("username"),
        "display_name": u.get("display_name"),
        "avatar": u.get("avatar"),
        "country": u.get("country", ""),
        "quit_types": u.get("quit_types", []),
        "streak_days": int(streak_info(u)["days"]) if priv["show_streak"] else None,
        "level": level_of(u.get("xp", 0))["level"],
        "online": online if priv["show_online"] else None,
        "last_seen": last_seen if priv["show_last_seen"] else None,
    }


async def notify(user_id: str, ntype: str, text: str, actor_id: Optional[str] = None, ref_id: Optional[str] = None):
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "type": ntype, "text": text,
        "actor_id": actor_id, "ref_id": ref_id, "read": False, "created_at": iso_now(),
    })


async def blocked_between(a: str, b: str) -> bool:
    return bool(await db.blocks.find_one({"$or": [
        {"blocker_id": a, "blocked_id": b},
        {"blocker_id": b, "blocked_id": a},
    ]}))


async def blocked_ids_for(user_id: str) -> set:
    blocks = await db.blocks.find({"$or": [{"blocker_id": user_id}, {"blocked_id": user_id}]}).to_list(500)
    return {b["blocked_id"] if b["blocker_id"] == user_id else b["blocker_id"] for b in blocks}


@api_router.get("/users/search")
async def search_users(q: str, user: dict = Depends(get_current_user)):
    if not q.strip():
        return {"items": []}
    blocked = await blocked_ids_for(user["id"])
    regex = {"$regex": q.strip(), "$options": "i"}
    users = await db.users.find({
        "id": {"$ne": user["id"], "$nin": list(blocked)},
        "privacy.profile_visibility": {"$ne": "private"},
        "$or": [{"username": regex}, {"display_name": regex}],
    }).to_list(20)
    items = []
    for u in users:
        card = social_card(u)
        card["friendship"] = await friendship_status(user["id"], u["id"])
        items.append(card)
    return {"items": items}


@api_router.get("/users/suggested")
async def suggested_users(user: dict = Depends(get_current_user)):
    friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
    friend_ids = {fid for f in friendships for fid in f["user_ids"] if fid != user["id"]}
    blocked = await blocked_ids_for(user["id"])
    excluded = friend_ids | blocked
    query = {"id": {"$ne": user["id"], "$nin": list(excluded)}, "onboarded": True}
    if user.get("quit_types"):
        query["quit_types"] = {"$in": user["quit_types"]}
    users = await db.users.find(query).sort("created_at", -1).to_list(10)
    if len(users) < 5:
        extra = await db.users.find({"id": {"$ne": user["id"], "$nin": list(excluded) + [u["id"] for u in users]}}).sort("created_at", -1).to_list(10 - len(users))
        users += extra
    items = []
    for u in users:
        card = social_card(u)
        card["friendship"] = await friendship_status(user["id"], u["id"])
        items.append(card)
    return {"items": items}


@api_router.get("/users/{user_id}")
async def get_user_profile(user_id: str, user: dict = Depends(get_current_user)):
    u = await db.users.find_one({"id": user_id})
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    fs = await friendship_status(user["id"], user_id)
    priv = privacy_of(u)
    is_self = user_id == user["id"]
    blocked = await blocked_between(user["id"], user_id)
    limited = (priv["profile_visibility"] in ("private", "friends") and fs != "friends" and not is_self) or blocked
    card = social_card(u)
    card.update({
        "bio": u.get("bio", "") if not limited else "",
        "money_saved": money_saved(u) if not limited and priv["show_money"] else None,
        "cravings_defeated": u.get("cravings_defeated", 0) if not limited else None,
        "badges": [a for a in unlocked_achievements(u) if a["unlocked"]] if not limited and priv["show_badges"] else [],
        "friendship": fs,
        "private": limited,
    })
    return card


class FriendRequestBody(BaseModel):
    user_id: str


@api_router.post("/friends/request")
async def send_friend_request(body: FriendRequestBody, user: dict = Depends(get_current_user)):
    if body.user_id == user["id"]:
        raise HTTPException(status_code=400, detail="Cannot friend yourself")
    target = await db.users.find_one({"id": body.user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if not privacy_of(target)["allow_requests"]:
        raise HTTPException(status_code=403, detail="This user isn't accepting friend requests")
    if await blocked_between(user["id"], body.user_id):
        raise HTTPException(status_code=403, detail="Unable to send request")
    status_now = await friendship_status(user["id"], body.user_id)
    if status_now == "friends":
        raise HTTPException(status_code=400, detail="Already friends")
    if status_now == "pending_sent":
        raise HTTPException(status_code=400, detail="Request already sent")
    if status_now == "pending_received":
        # auto-accept mutual interest
        req = await db.friend_requests.find_one({"from_id": body.user_id, "to_id": user["id"], "status": "pending"})
        await db.friend_requests.update_one({"id": req["id"]}, {"$set": {"status": "accepted"}})
        await db.friendships.insert_one({"id": str(uuid.uuid4()), "user_ids": [user["id"], body.user_id], "created_at": iso_now()})
        await notify(body.user_id, "friend_accept", f"{user.get('display_name')} accepted your friend request 💚", actor_id=user["id"])
        return {"status": "friends"}
    doc = {"id": str(uuid.uuid4()), "from_id": user["id"], "to_id": body.user_id, "status": "pending", "created_at": iso_now()}
    await db.friend_requests.insert_one(doc)
    await notify(body.user_id, "friend_request", f"{user.get('display_name')} sent you a friend request", actor_id=user["id"])
    return {"status": "pending_sent"}


class RespondBody(BaseModel):
    request_id: str
    accept: bool


@api_router.post("/friends/respond")
async def respond_friend_request(body: RespondBody, user: dict = Depends(get_current_user)):
    req = await db.friend_requests.find_one({"id": body.request_id, "to_id": user["id"], "status": "pending"})
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    new_status = "accepted" if body.accept else "declined"
    await db.friend_requests.update_one({"id": req["id"]}, {"$set": {"status": new_status}})
    if body.accept:
        await db.friendships.insert_one({"id": str(uuid.uuid4()), "user_ids": [req["from_id"], req["to_id"]], "created_at": iso_now()})
        await notify(req["from_id"], "friend_accept", f"{user.get('display_name')} accepted your friend request 💚", actor_id=user["id"])
    return {"status": new_status}


@api_router.get("/friends/requests")
async def friend_requests(user: dict = Depends(get_current_user)):
    reqs = await db.friend_requests.find({"to_id": user["id"], "status": "pending"}, {"_id": 0}).sort("created_at", -1).to_list(50)
    items = []
    for r in reqs:
        sender = await db.users.find_one({"id": r["from_id"]})
        if sender:
            items.append({"request_id": r["id"], "created_at": r["created_at"], **social_card(sender)})
    return {"items": items}


@api_router.get("/friends")
async def get_friends(user: dict = Depends(get_current_user)):
    friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
    items = []
    for f in friendships:
        other_id = next(fid for fid in f["user_ids"] if fid != user["id"])
        u = await db.users.find_one({"id": other_id})
        if u:
            card = social_card(u)
            card["money_saved"] = money_saved(u) if privacy_of(u)["show_money"] else None
            items.append(card)
    return {"items": items}


# ---------------- Chat (1:1) ----------------

class MessageBody(BaseModel):
    text: str = Field(default="", max_length=2000)
    type: str = "text"  # text | image | voice
    image: Optional[str] = None  # base64 data uri
    audio: Optional[str] = None  # base64 (raw or data uri)
    audio_mime: str = "audio/mp4"
    duration: Optional[float] = None


@api_router.post("/chats/{friend_id}/messages")
async def send_message(friend_id: str, body: MessageBody, user: dict = Depends(get_current_user)):
    if await friendship_status(user["id"], friend_id) != "friends":
        raise HTTPException(status_code=403, detail="You can only chat with friends")
    if await blocked_between(user["id"], friend_id):
        raise HTTPException(status_code=403, detail="Unable to send message")
    recipient = await db.users.find_one({"id": friend_id})
    if recipient and not privacy_of(recipient)["allow_chat"]:
        raise HTTPException(status_code=403, detail="This user has chat disabled")
    if body.type not in ("text", "image", "voice"):
        raise HTTPException(status_code=400, detail="Invalid message type")
    if body.type == "text" and not body.text.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    if body.type == "image" and not body.image:
        raise HTTPException(status_code=400, detail="Image is missing")
    if body.type == "voice" and not body.audio:
        raise HTTPException(status_code=400, detail="Audio is missing")
    doc = {
        "id": str(uuid.uuid4()), "sender_id": user["id"], "recipient_id": friend_id,
        "text": body.text, "type": body.type,
        "image": body.image if body.type == "image" else None,
        "audio": body.audio if body.type == "voice" else None,
        "audio_mime": body.audio_mime if body.type == "voice" else None,
        "duration": body.duration if body.type == "voice" else None,
        "read": False, "created_at": iso_now(),
    }
    await db.messages.insert_one(dict(doc))
    existing = await db.notifications.find_one({"user_id": friend_id, "type": "message", "actor_id": user["id"], "read": False})
    if not existing:
        await notify(friend_id, "message", f"New message from {user.get('display_name')}", actor_id=user["id"])
    doc.pop("audio", None)
    return doc


@api_router.get("/media/audio/{message_id}")
async def get_message_audio(message_id: str):
    m = await db.messages.find_one({"id": message_id})
    if not m or not m.get("audio"):
        raise HTTPException(status_code=404, detail="Audio not found")
    b64 = m["audio"]
    if b64.startswith("data:") and "," in b64[:64]:
        b64 = b64.split(",", 1)[1]
    try:
        audio_bytes = base64.b64decode(b64)
    except Exception:
        raise HTTPException(status_code=500, detail="Corrupt audio data")
    return Response(content=audio_bytes, media_type=m.get("audio_mime") or "audio/mp4")


@api_router.get("/chats/{friend_id}/messages")
async def get_messages(friend_id: str, user: dict = Depends(get_current_user)):
    msgs = await db.messages.find({"$or": [
        {"sender_id": user["id"], "recipient_id": friend_id},
        {"sender_id": friend_id, "recipient_id": user["id"]},
    ]}, {"_id": 0, "audio": 0}).sort("created_at", 1).to_list(300)
    await db.messages.update_many({"sender_id": friend_id, "recipient_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"items": msgs}


@api_router.get("/chats")
async def get_chats(user: dict = Depends(get_current_user)):
    friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
    items = []
    for f in friendships:
        other_id = next(fid for fid in f["user_ids"] if fid != user["id"])
        u = await db.users.find_one({"id": other_id})
        if not u:
            continue
        last = await db.messages.find_one({"$or": [
            {"sender_id": user["id"], "recipient_id": other_id},
            {"sender_id": other_id, "recipient_id": user["id"]},
        ]}, {"_id": 0, "audio": 0, "image": 0}, sort=[("created_at", -1)])
        unread = await db.messages.count_documents({"sender_id": other_id, "recipient_id": user["id"], "read": False})
        items.append({**social_card(u), "last_message": last, "unread": unread})
    items.sort(key=lambda x: (x["last_message"] or {}).get("created_at", ""), reverse=True)
    return {"items": items}


# ---------------- Feed ----------------

class PostBody(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class CommentBody(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@api_router.post("/feed")
async def create_post(body: PostBody, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "text": body.text,
        "likes": [], "created_at": iso_now(),
    }
    await db.posts.insert_one(dict(doc))
    await award_xp(user["id"], 5)
    return doc


@api_router.get("/feed")
async def get_feed(user: dict = Depends(get_current_user)):
    friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
    friend_ids = [fid for f in friendships for fid in f["user_ids"] if fid != user["id"]]
    author_ids = friend_ids + [user["id"]]
    posts = await db.posts.find({"user_id": {"$in": author_ids}}, {"_id": 0}).sort("created_at", -1).to_list(100)
    if not posts:
        posts = await db.posts.find({}, {"_id": 0}).sort("created_at", -1).to_list(30)
    blocked = await blocked_ids_for(user["id"])
    authors = {}
    items = []
    for p in posts:
        if p["user_id"] in blocked:
            continue
        if p["user_id"] not in authors:
            a = await db.users.find_one({"id": p["user_id"]})
            authors[p["user_id"]] = social_card(a) if a else None
        author = authors[p["user_id"]]
        if not author:
            continue
        comment_count = await db.comments.count_documents({"post_id": p["id"]})
        items.append({
            "id": p["id"], "text": p["text"], "created_at": p["created_at"],
            "author": author,
            "like_count": len(p.get("likes", [])),
            "liked_by_me": user["id"] in p.get("likes", []),
            "comment_count": comment_count,
            "is_mine": p["user_id"] == user["id"],
        })
    return {"items": items}


@api_router.post("/feed/{post_id}/like")
async def toggle_like(post_id: str, user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    if user["id"] in post.get("likes", []):
        await db.posts.update_one({"id": post_id}, {"$pull": {"likes": user["id"]}})
        liked = False
    else:
        await db.posts.update_one({"id": post_id}, {"$addToSet": {"likes": user["id"]}})
        liked = True
        if post["user_id"] != user["id"]:
            await notify(post["user_id"], "reaction", f"{user.get('display_name')} cheered your post 🎉", actor_id=user["id"], ref_id=post_id)
    fresh = await db.posts.find_one({"id": post_id})
    return {"liked": liked, "like_count": len(fresh.get("likes", []))}


@api_router.post("/feed/{post_id}/comments")
async def add_comment(post_id: str, body: CommentBody, user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    doc = {"id": str(uuid.uuid4()), "post_id": post_id, "user_id": user["id"], "text": body.text, "created_at": iso_now()}
    await db.comments.insert_one(dict(doc))
    if post["user_id"] != user["id"]:
        await notify(post["user_id"], "comment", f"{user.get('display_name')} commented: {body.text[:60]}", actor_id=user["id"], ref_id=post_id)
    return {**doc, "author": social_card(user)}


@api_router.get("/feed/{post_id}/comments")
async def get_comments(post_id: str, user: dict = Depends(get_current_user)):
    comments = await db.comments.find({"post_id": post_id}, {"_id": 0}).sort("created_at", 1).to_list(100)
    items = []
    for c in comments:
        a = await db.users.find_one({"id": c["user_id"]})
        items.append({**c, "author": social_card(a) if a else None})
    return {"items": items}


# ---------------- Statistics ----------------

@api_router.get("/stats")
async def get_stats(user: dict = Depends(get_current_user)):
    cravings = await db.cravings.find({"user_id": user["id"]}, {"_id": 0}).to_list(1000)
    journal = await db.journal.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)

    by_hour = [0] * 24
    triggers: dict = {}
    emotions: dict = {}
    resisted = 0
    week_ago = now_utc() - timedelta(days=7)
    cravings_week = 0
    resisted_week = 0
    for c in cravings:
        dt = datetime.fromisoformat(c["created_at"])
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        by_hour[dt.hour] += 1
        if c.get("trigger"):
            triggers[c["trigger"]] = triggers.get(c["trigger"], 0) + 1
        if c.get("emotion"):
            emotions[c["emotion"]] = emotions.get(c["emotion"], 0) + 1
        if c.get("resisted"):
            resisted += 1
        if dt >= week_ago:
            cravings_week += 1
            if c.get("resisted"):
                resisted_week += 1

    total = len(cravings)
    top_triggers = sorted(({"name": k, "count": v} for k, v in triggers.items()), key=lambda x: -x["count"])[:5]
    top_emotions = sorted(({"name": k, "count": v} for k, v in emotions.items()), key=lambda x: -x["count"])[:5]

    def avg(key):
        vals = [e.get(key) for e in journal if e.get(key) is not None]
        return round(sum(vals) / len(vals), 1) if vals else None

    journal_week = sum(1 for e in journal if datetime.fromisoformat(e["created_at"]) >= week_ago)
    si = streak_info(user)
    per_day = user.get("cost_per_day") or 0

    return {
        "streak_days": int(si["days"]),
        "money_saved": money_saved(user),
        "success_rate": round(resisted / total * 100) if total else 100,
        "cravings": {
            "total": total,
            "resisted": resisted,
            "by_hour": by_hour,
            "top_triggers": top_triggers,
            "top_emotions": top_emotions,
        },
        "journal": {
            "entries": list(reversed(journal[:14])),
            "avg_mood": avg("mood"),
            "avg_stress": avg("stress"),
            "avg_energy": avg("energy"),
            "avg_sleep": avg("sleep_hours"),
        },
        "week": {
            "cravings": cravings_week,
            "resisted": resisted_week,
            "money": round(min(7, si["days"]) * per_day, 2),
            "journal_entries": journal_week,
        },
    }


# ---------------- Privacy ----------------

class PrivacyBody(BaseModel):
    profile_visibility: Optional[str] = None
    show_streak: Optional[bool] = None
    show_money: Optional[bool] = None
    show_badges: Optional[bool] = None
    allow_requests: Optional[bool] = None
    show_online: Optional[bool] = None
    show_last_seen: Optional[bool] = None
    allow_chat: Optional[bool] = None


@api_router.patch("/privacy")
async def update_privacy(body: PrivacyBody, user: dict = Depends(get_current_user)):
    current = privacy_of(user)
    for k, v in body.dict().items():
        if v is not None:
            current[k] = v
    if current["profile_visibility"] not in ("public", "friends", "private"):
        raise HTTPException(status_code=400, detail="Invalid visibility")
    await db.users.update_one({"id": user["id"]}, {"$set": {"privacy": current}})
    return current


@api_router.get("/privacy")
async def get_privacy(user: dict = Depends(get_current_user)):
    return privacy_of(user)


# ---------------- Groups ----------------

MAX_GROUP_MEMBERS = 250


class GroupBody(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    description: str = Field(default="", max_length=200)
    emoji: str = "🤝"


@api_router.post("/groups")
async def create_group(body: GroupBody, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()), "name": body.name.strip(), "description": body.description.strip(),
        "emoji": body.emoji, "creator_id": user["id"], "member_ids": [user["id"]], "created_at": iso_now(),
    }
    await db.groups.insert_one(dict(doc))
    return doc


async def group_summary(g: dict, user_id: str) -> dict:
    last = await db.group_messages.find_one({"group_id": g["id"]}, {"_id": 0}, sort=[("created_at", -1)])
    return {
        "id": g["id"], "name": g["name"], "description": g.get("description", ""), "emoji": g.get("emoji", "🤝"),
        "creator_id": g["creator_id"], "member_count": len(g.get("member_ids", [])),
        "is_member": user_id in g.get("member_ids", []),
        "last_message": last,
    }


@api_router.get("/groups")
async def my_groups(user: dict = Depends(get_current_user)):
    groups = await db.groups.find({"member_ids": user["id"]}).sort("created_at", -1).to_list(100)
    return {"items": [await group_summary(g, user["id"]) for g in groups]}


@api_router.get("/groups/discover")
async def discover_groups(user: dict = Depends(get_current_user)):
    groups = await db.groups.find({"member_ids": {"$ne": user["id"]}}).sort("created_at", -1).to_list(20)
    return {"items": [await group_summary(g, user["id"]) for g in groups]}


@api_router.get("/groups/{group_id}")
async def group_detail(group_id: str, user: dict = Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    members = []
    for mid in g.get("member_ids", [])[:50]:
        u = await db.users.find_one({"id": mid})
        if u:
            members.append(social_card(u))
    summary = await group_summary(g, user["id"])
    summary["members"] = members
    return summary


@api_router.post("/groups/{group_id}/join")
async def join_group(group_id: str, user: dict = Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id})
    if not g:
        raise HTTPException(status_code=404, detail="Group not found")
    if len(g.get("member_ids", [])) >= MAX_GROUP_MEMBERS:
        raise HTTPException(status_code=400, detail="Group is full")
    await db.groups.update_one({"id": group_id}, {"$addToSet": {"member_ids": user["id"]}})
    if g["creator_id"] != user["id"]:
        await notify(g["creator_id"], "group", f"{user.get('display_name')} joined your group {g['name']}", actor_id=user["id"], ref_id=group_id)
    return {"ok": True}


@api_router.post("/groups/{group_id}/leave")
async def leave_group(group_id: str, user: dict = Depends(get_current_user)):
    await db.groups.update_one({"id": group_id}, {"$pull": {"member_ids": user["id"]}})
    return {"ok": True}


@api_router.get("/groups/{group_id}/messages")
async def group_messages(group_id: str, user: dict = Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id})
    if not g or user["id"] not in g.get("member_ids", []):
        raise HTTPException(status_code=403, detail="Join the group to see messages")
    msgs = await db.group_messages.find({"group_id": group_id}, {"_id": 0}).sort("created_at", 1).to_list(200)
    senders: dict = {}
    for m in msgs:
        sid = m["sender_id"]
        if sid not in senders:
            su = await db.users.find_one({"id": sid})
            senders[sid] = {"display_name": su.get("display_name"), "avatar": su.get("avatar")} if su else {"display_name": "User", "avatar": None}
        m["sender"] = senders[sid]
    return {"items": msgs}


@api_router.post("/groups/{group_id}/messages")
async def send_group_message(group_id: str, body: MessageBody, user: dict = Depends(get_current_user)):
    g = await db.groups.find_one({"id": group_id})
    if not g or user["id"] not in g.get("member_ids", []):
        raise HTTPException(status_code=403, detail="Join the group to chat")
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    doc = {"id": str(uuid.uuid4()), "group_id": group_id, "sender_id": user["id"], "text": body.text, "created_at": iso_now()}
    await db.group_messages.insert_one(dict(doc))
    return doc


# ---------------- Challenges ----------------

CHALLENGE_TYPES = {"streak": "Longest Streak", "cravings": "Cravings Defeated", "money": "Money Saved"}


class ChallengeBody(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    type: str = "streak"
    duration_days: int = Field(default=7, ge=1, le=90)


def challenge_score(ch: dict, participant: dict, u: dict) -> float:
    days = streak_info(u)["days"]
    if ch["type"] == "cravings":
        return max(0, (u.get("cravings_defeated") or 0) - participant.get("baseline", 0))
    if ch["type"] == "money":
        start = datetime.fromisoformat(ch["start_at"])
        days_since = (now_utc() - start).total_seconds() / 86400
        return round(min(days_since, days) * (u.get("cost_per_day") or 0), 2)
    return int(days)


@api_router.post("/challenges")
async def create_challenge(body: ChallengeBody, user: dict = Depends(get_current_user)):
    if body.type not in CHALLENGE_TYPES:
        raise HTTPException(status_code=400, detail="Invalid challenge type")
    start = now_utc()
    doc = {
        "id": str(uuid.uuid4()), "title": body.title.strip(), "type": body.type,
        "duration_days": body.duration_days, "creator_id": user["id"],
        "participants": [{"user_id": user["id"], "joined_at": iso_now(), "baseline": user.get("cravings_defeated", 0)}],
        "start_at": start.isoformat(), "end_at": (start + timedelta(days=body.duration_days)).isoformat(),
        "created_at": iso_now(),
    }
    await db.challenges.insert_one(dict(doc))
    return doc


@api_router.get("/challenges")
async def list_challenges(user: dict = Depends(get_current_user)):
    friendships = await db.friendships.find({"user_ids": user["id"]}).to_list(500)
    friend_ids = [fid for f in friendships for fid in f["user_ids"] if fid != user["id"]]
    visible = await db.challenges.find({"$or": [
        {"creator_id": {"$in": friend_ids + [user["id"]]}},
        {"participants.user_id": user["id"]},
    ]}).sort("created_at", -1).to_list(50)
    items = []
    for ch in visible:
        leaderboard = []
        joined = False
        for p in ch.get("participants", []):
            u = await db.users.find_one({"id": p["user_id"]})
            if not u:
                continue
            if p["user_id"] == user["id"]:
                joined = True
            leaderboard.append({
                "user_id": p["user_id"],
                "display_name": u.get("display_name"),
                "username": u.get("username"),
                "avatar": u.get("avatar"),
                "score": challenge_score(ch, p, u),
            })
        leaderboard.sort(key=lambda x: -x["score"])
        end = datetime.fromisoformat(ch["end_at"])
        days_left = max(0, int((end - now_utc()).total_seconds() // 86400))
        items.append({
            "id": ch["id"], "title": ch["title"], "type": ch["type"], "type_label": CHALLENGE_TYPES[ch["type"]],
            "duration_days": ch["duration_days"], "creator_id": ch["creator_id"],
            "days_left": days_left, "active": now_utc() < end,
            "joined": joined, "participant_count": len(ch.get("participants", [])),
            "leaderboard": leaderboard[:10],
        })
    return {"items": items}


@api_router.post("/challenges/{challenge_id}/join")
async def join_challenge(challenge_id: str, user: dict = Depends(get_current_user)):
    ch = await db.challenges.find_one({"id": challenge_id})
    if not ch:
        raise HTTPException(status_code=404, detail="Challenge not found")
    if any(p["user_id"] == user["id"] for p in ch.get("participants", [])):
        raise HTTPException(status_code=400, detail="Already joined")
    if now_utc() >= datetime.fromisoformat(ch["end_at"]):
        raise HTTPException(status_code=400, detail="Challenge has ended")
    await db.challenges.update_one({"id": challenge_id}, {"$push": {"participants": {
        "user_id": user["id"], "joined_at": iso_now(), "baseline": user.get("cravings_defeated", 0),
    }}})
    if ch["creator_id"] != user["id"]:
        await notify(ch["creator_id"], "challenge", f"{user.get('display_name')} joined your challenge: {ch['title']} 🏆", actor_id=user["id"], ref_id=challenge_id)
    return {"ok": True}


# ---------------- Notifications ----------------

@api_router.get("/notifications")
async def get_notifications(user: dict = Depends(get_current_user)):
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    unread = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return {"items": items, "unread": unread}


@api_router.post("/notifications/read")
async def mark_notifications_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


# ---------------- Blocking & reporting ----------------

@api_router.post("/users/{user_id}/block")
async def block_user(user_id: str, user: dict = Depends(get_current_user)):
    if user_id == user["id"]:
        raise HTTPException(status_code=400, detail="Cannot block yourself")
    if not await db.users.find_one({"id": user_id}):
        raise HTTPException(status_code=404, detail="User not found")
    existing = await db.blocks.find_one({"blocker_id": user["id"], "blocked_id": user_id})
    if not existing:
        await db.blocks.insert_one({"id": str(uuid.uuid4()), "blocker_id": user["id"], "blocked_id": user_id, "created_at": iso_now()})
    # sever friendship and pending requests
    await db.friendships.delete_many({"user_ids": {"$all": [user["id"], user_id]}})
    await db.friend_requests.delete_many({"status": "pending", "$or": [
        {"from_id": user["id"], "to_id": user_id},
        {"from_id": user_id, "to_id": user["id"]},
    ]})
    return {"ok": True}


@api_router.post("/users/{user_id}/unblock")
async def unblock_user(user_id: str, user: dict = Depends(get_current_user)):
    await db.blocks.delete_many({"blocker_id": user["id"], "blocked_id": user_id})
    return {"ok": True}


@api_router.get("/blocks")
async def list_blocks(user: dict = Depends(get_current_user)):
    blocks = await db.blocks.find({"blocker_id": user["id"]}).to_list(200)
    items = []
    for b in blocks:
        u = await db.users.find_one({"id": b["blocked_id"]})
        if u:
            items.append(social_card(u))
    return {"items": items}


class ReportBody(BaseModel):
    user_id: str
    reason: str = Field(min_length=1, max_length=60)
    details: str = Field(default="", max_length=500)


@api_router.post("/reports")
async def report_user(body: ReportBody, user: dict = Depends(get_current_user)):
    if not await db.users.find_one({"id": body.user_id}):
        raise HTTPException(status_code=404, detail="User not found")
    await db.reports.insert_one({
        "id": str(uuid.uuid4()), "reporter_id": user["id"], "reported_id": body.user_id,
        "reason": body.reason, "details": body.details, "created_at": iso_now(),
    })
    return {"ok": True, "message": "Thanks for keeping the community safe. We'll review this report."}


# ---------------- Premium (Razorpay) ----------------

PREMIUM_PLANS = {
    "monthly": {"amount": 49900, "label": "QuitBuddy Premium — Monthly", "days": 30},
    "lifetime": {"amount": 299900, "label": "QuitBuddy Premium — Lifetime", "days": None},
}

CHECKOUT_HTML = """<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<style>
body { background: #0F172A; color: #F8FAFC; font-family: -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
#status { font-size: 16px; line-height: 1.6; padding: 24px; }
</style>
</head>
<body>
<div id="status">Opening secure checkout…</div>
<script>
var options = {
  key: "__KEY_ID__",
  amount: __AMOUNT__,
  currency: "INR",
  name: "QuitBuddy",
  description: "__LABEL__",
  order_id: "__ORDER_ID__",
  prefill: { name: "__NAME__", email: "__EMAIL__" },
  theme: { color: "#22C55E" },
  handler: function (response) {
    document.getElementById('status').innerText = "Verifying payment…";
    fetch('/api/premium/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(response)
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (res) {
      document.getElementById('status').innerText = res.ok
        ? "\\u2705 Payment successful! You are now Premium. Return to the QuitBuddy app."
        : "\\u274C " + (res.d.detail || "Verification failed. Contact support.");
    }).catch(function () {
      document.getElementById('status').innerText = "\\u274C Network error during verification.";
    });
  },
  modal: { ondismiss: function () { document.getElementById('status').innerText = "Payment cancelled. You can close this window and return to the app."; } }
};
new Razorpay(options).open();
</script>
</body>
</html>"""


def razorpay_configured() -> bool:
    return "placeholder" not in RAZORPAY_KEY_ID and "placeholder" not in RAZORPAY_KEY_SECRET


def razorpay_client() -> razorpay.Client:
    return razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))


class PremiumOrderBody(BaseModel):
    plan: str


@api_router.post("/premium/order")
async def create_premium_order(body: PremiumOrderBody, user: dict = Depends(get_current_user)):
    if body.plan not in PREMIUM_PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan")
    if is_premium(user) and (user.get("premium") or {}).get("plan") == "lifetime":
        raise HTTPException(status_code=400, detail="You already have lifetime Premium")
    if not razorpay_configured():
        raise HTTPException(status_code=503, detail="Payments aren't configured yet. Add your Razorpay Key ID & Secret in backend/.env")
    plan = PREMIUM_PLANS[body.plan]
    try:
        order = razorpay_client().order.create({
            "amount": plan["amount"], "currency": "INR", "payment_capture": 1,
            "receipt": f"qb-{uuid.uuid4().hex[:20]}",
        })
    except Exception as e:
        logger.error(f"Razorpay order failed: {e}")
        raise HTTPException(status_code=502, detail="Could not create payment order. Check your Razorpay keys.")
    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()), "user_id": user["id"], "plan": body.plan,
        "amount": plan["amount"], "order_id": order["id"], "status": "created", "created_at": iso_now(),
    })
    return {"order_id": order["id"], "amount": plan["amount"], "checkout_path": f"/api/premium/checkout?order_id={order['id']}"}


@api_router.get("/premium/checkout")
async def premium_checkout_page(order_id: str):
    txn = await db.payment_transactions.find_one({"order_id": order_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Order not found")
    u = await db.users.find_one({"id": txn["user_id"]})
    plan = PREMIUM_PLANS[txn["plan"]]
    html = (CHECKOUT_HTML
            .replace("__KEY_ID__", RAZORPAY_KEY_ID)
            .replace("__AMOUNT__", str(plan["amount"]))
            .replace("__LABEL__", plan["label"])
            .replace("__ORDER_ID__", order_id)
            .replace("__NAME__", (u.get("display_name") or "") if u else "")
            .replace("__EMAIL__", (u.get("email") or "") if u else ""))
    return HTMLResponse(html)


class PremiumVerifyBody(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


@api_router.post("/premium/verify")
async def verify_premium_payment(body: PremiumVerifyBody):
    # No auth required: HMAC signature (keyed by our secret) proves authenticity;
    # the transaction record maps the order back to the paying user.
    txn = await db.payment_transactions.find_one({"order_id": body.razorpay_order_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Order not found")
    if txn["status"] == "paid":
        return {"ok": True, "already_processed": True}
    try:
        razorpay_client().utility.verify_payment_signature({
            "razorpay_order_id": body.razorpay_order_id,
            "razorpay_payment_id": body.razorpay_payment_id,
            "razorpay_signature": body.razorpay_signature,
        })
    except Exception:
        await db.payment_transactions.update_one({"order_id": body.razorpay_order_id}, {"$set": {"status": "failed"}})
        raise HTTPException(status_code=400, detail="Payment signature verification failed")
    plan = PREMIUM_PLANS[txn["plan"]]
    premium = {
        "active": True, "plan": txn["plan"], "activated_at": iso_now(),
        "expires_at": (now_utc() + timedelta(days=plan["days"])).isoformat() if plan["days"] else None,
    }
    await db.users.update_one({"id": txn["user_id"]}, {"$set": {"premium": premium}})
    await db.payment_transactions.update_one({"order_id": body.razorpay_order_id}, {"$set": {"status": "paid", "payment_id": body.razorpay_payment_id, "paid_at": iso_now()}})
    await notify(txn["user_id"], "milestone", "🌟 Welcome to QuitBuddy Premium! Unlimited coaching unlocked.")
    return {"ok": True}


@api_router.get("/premium/status")
async def premium_status(user: dict = Depends(get_current_user)):
    p = user.get("premium") or {}
    return {
        "premium": is_premium(user),
        "plan": p.get("plan"),
        "expires_at": p.get("expires_at"),
        "configured": razorpay_configured(),
        "plans": [
            {"key": "monthly", "price": 499, "label": "Monthly", "per": "/month"},
            {"key": "lifetime", "price": 2999, "label": "Lifetime", "per": "one-time"},
        ],
    }


# ---------------- Root ----------------

@api_router.get("/")
async def root():
    return {"message": "QuitBuddy API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
