"""Generate a realistic, deterministic YouTube Trending dataset across regions."""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd

DATA_DIR = Path(__file__).resolve().parent
CSV_PATH = DATA_DIR / "youtube_trending.csv"

REGIONS = ["IN", "US", "GB", "CA", "DE", "JP"]

CATEGORIES = [
    "Music",
    "Gaming",
    "Entertainment",
    "Tech & AI",
    "Sports",
    "Education",
    "Comedy",
    "News & Politics",
]

CHANNELS = {
    "Music": ["Vevo Pulse", "IndieWave Records", "T-Series Global", "Acoustic Sessions"],
    "Gaming": ["PixelForge", "ArenaPro", "SpeedRunners HQ", "QuestCraft"],
    "Entertainment": ["StudioX Originals", "LateNight Clips", "PopCulture Daily", "ScreenRant Live"],
    "Tech & AI": ["NeuralLab", "ByteCraft", "MKB TechBrief", "SiliconPulse"],
    "Sports": ["MatchDay Hub", "GoalLine TV", "CricketCentral", "Apex Athletics"],
    "Education": ["DeepDive Academy", "SciExplain", "MathVisuals", "CodeMentor"],
    "Comedy": ["Standup Vault", "SketchLab", "LaughTrack", "SatireNow"],
    "News & Politics": ["WorldWire", "CivicBrief", "MacroWatch", "DailyDispatch"],
}

TITLE_PREFIXES = [
    "Why Everyone Is Talking About", "Inside the New", "24 Hours Testing",
    "The Untold Story of", "Live Reaction:", "Top 10 Moments in",
    "How We Built", "Breaking Down", "Official Trailer:", "Ultimate Guide to",
]

TITLE_TOPICS = [
    "AI Agents", "Championship Finals", "Midnight Remix", "Next-Gen Hardware",
    "Viral Challenge", "World Tour", "Speedrun Record", "Hidden Physics",
    "Creator Economy", "Blockbuster Reveal", "Studio Session", "Quantum Leap",
]


def generate_trending_data(n_videos: int = 500, seed: int = 777) -> pd.DataFrame:
    """Create a synthetic YouTube trending videos DataFrame."""
    rng = np.random.default_rng(seed)
    rows = []

    for idx in range(n_videos):
        video_id = f"YT-{10001 + idx}"
        region = str(rng.choice(REGIONS, p=[0.24, 0.28, 0.14, 0.12, 0.11, 0.11]))
        category = str(rng.choice(CATEGORIES, p=[0.19, 0.17, 0.16, 0.13, 0.12, 0.09, 0.08, 0.06]))
        channel = str(rng.choice(CHANNELS[category]))
        title = f"{rng.choice(TITLE_PREFIXES)} {rng.choice(TITLE_TOPICS)}"

        publish_hour = int(rng.choice(np.arange(0, 24)))
        # Prime upload hours (14:00 - 21:00) get higher viral velocity
        prime_boost = 1.45 if 14 <= publish_hour <= 21 else 0.95
        hours_to_trend = int(np.clip(rng.normal(14 / prime_boost, 5.5), 2, 48))

        base_views = rng.lognormal(mean=13.5, sigma=0.85) * prime_boost
        if category in ("Music", "Entertainment", "Gaming"):
            base_views *= 1.35
        views = int(np.clip(base_views, 45_000, 38_000_000))

        like_rate = float(np.clip(rng.normal(0.048, 0.015), 0.012, 0.11))
        if category in ("Tech & AI", "Education", "Music"):
            like_rate += 0.012
        likes = int(views * like_rate)
        comments = int(likes * float(np.clip(rng.normal(0.085, 0.03), 0.02, 0.22)))

        engagement_pct = round((likes + comments) / max(views, 1) * 100, 2)
        viral_velocity = round(views / max(hours_to_trend, 1) / 1000.0, 1)  # K views/hr

        rows.append(
            {
                "video_id": video_id,
                "region": region,
                "category": category,
                "channel": channel,
                "title": title,
                "publish_hour": publish_hour,
                "hours_to_trend": hours_to_trend,
                "views": views,
                "likes": likes,
                "comments": comments,
                "engagement_pct": engagement_pct,
                "viral_velocity_k_hr": viral_velocity,
            }
        )

    return pd.DataFrame(rows)


def ensure_dataset(force: bool = False) -> Path:
    if CSV_PATH.exists() and not force:
        return CSV_PATH
    df = generate_trending_data()
    df.to_csv(CSV_PATH, index=False)
    return CSV_PATH


if __name__ == "__main__":
    p = ensure_dataset(force=True)
    df = pd.read_csv(p, keep_default_na=False)
    print(f"Generated {p} -> rows={len(df)}, regions={df['region'].value_counts().to_dict()}")
