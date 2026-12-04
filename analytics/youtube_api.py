"""YouTube Data API v3 adapter + Pandas EDA engine."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import httpx
import pandas as pd

from data.generate_youtube_data import CSV_PATH, ensure_dataset

YOUTUBE_API_URL = "https://www.googleapis.com/youtube/v3/videos"

YT_CATEGORY_MAP = {
    "10": "Music",
    "20": "Gaming",
    "24": "Entertainment",
    "28": "Tech & AI",
    "17": "Sports",
    "27": "Education",
    "23": "Comedy",
    "25": "News & Politics",
}


def fetch_live_trending(region: str = "US", max_results: int = 25) -> dict[str, Any]:
    """Fetch live trending videos if YOUTUBE_API_KEY is set, else return local Pandas sample."""
    api_key = os.getenv("YOUTUBE_API_KEY", "").strip()
    if api_key:
        try:
            resp = httpx.get(
                YOUTUBE_API_URL,
                params={
                    "part": "snippet,statistics",
                    "chart": "mostPopular",
                    "regionCode": region,
                    "maxResults": max_results,
                    "key": api_key,
                },
                timeout=8.0,
            )
            resp.raise_for_status()
            items = resp.json().get("items", [])
            parsed = []
            for it in items:
                snip = it.get("snippet", {})
                stats = it.get("statistics", {})
                views = int(stats.get("viewCount", 0))
                likes = int(stats.get("likeCount", 0))
                comments = int(stats.get("commentCount", 0))
                parsed.append(
                    {
                        "video_id": it.get("id", ""),
                        "region": region,
                        "category": YT_CATEGORY_MAP.get(str(snip.get("categoryId", "")), "Entertainment"),
                        "channel": snip.get("channelTitle", "Creator"),
                        "title": snip.get("title", "Untitled"),
                        "views": views,
                        "likes": likes,
                        "comments": comments,
                        "engagement_pct": round((likes + comments) / max(views, 1) * 100, 2),
                    }
                )
            return {"source": "youtube_api_v3", "videos": parsed}
        except Exception:
            pass

    df = _load_df(region=region)
    top = df.sort_values("viral_velocity_k_hr", ascending=False).head(max_results)
    return {"source": "cached_pandas_dataset", "videos": top.to_dict(orient="records")}


def _load_df(
    region: str | None = None,
    category: str | None = None,
    max_hours_to_trend: int | None = None,
    csv_path: Path = CSV_PATH,
) -> pd.DataFrame:
    if not csv_path.exists():
        ensure_dataset()
    df = pd.read_csv(csv_path, keep_default_na=False)
    if region:
        df = df[df["region"] == region]
    if category:
        df = df[df["category"] == category]
    if max_hours_to_trend is not None:
        df = df[df["hours_to_trend"] <= max_hours_to_trend]
    return df


def get_filter_options(csv_path: Path = CSV_PATH) -> dict[str, Any]:
    df = _load_df(csv_path=csv_path)
    return {
        "regions": sorted(df["region"].unique().tolist()),
        "categories": sorted(df["category"].unique().tolist()),
    }


def get_overview_kpis(
    region: str | None = None,
    category: str | None = None,
    max_hours: int | None = None,
    csv_path: Path = CSV_PATH,
) -> dict[str, Any]:
    df = _load_df(region=region, category=category, max_hours_to_trend=max_hours, csv_path=csv_path)
    if df.empty:
        return {
            "total_videos": 0,
            "total_views_m": 0.0,
            "avg_engagement_pct": 0.0,
            "avg_hours_to_trend": 0.0,
            "top_category": "-",
            "peak_velocity_k_hr": 0.0,
        }

    top_cat = str(df.groupby("category")["views"].sum().sort_values(ascending=False).index[0])
    return {
        "total_videos": int(len(df)),
        "total_views_m": round(float(df["views"].sum() / 1_000_000), 1),
        "avg_engagement_pct": round(float(df["engagement_pct"].mean()), 2),
        "avg_hours_to_trend": round(float(df["hours_to_trend"].mean()), 1),
        "top_category": top_cat,
        "peak_velocity_k_hr": round(float(df["viral_velocity_k_hr"].max()), 1),
    }


def get_category_stats(
    region: str | None = None,
    max_hours: int | None = None,
    csv_path: Path = CSV_PATH,
) -> list[dict[str, Any]]:
    df = _load_df(region=region, max_hours_to_trend=max_hours, csv_path=csv_path)
    if df.empty:
        return []

    grouped = (
        df.groupby("category", as_index=False)
        .agg(
            videos=("video_id", "count"),
            avg_views_m=("views", lambda s: float(s.mean() / 1_000_000)),
            avg_engagement=("engagement_pct", "mean"),
            avg_velocity=("viral_velocity_k_hr", "mean"),
        )
        .sort_values("avg_views_m", ascending=False)
    )
    for c in ["avg_views_m", "avg_engagement", "avg_velocity"]:
        grouped[c] = grouped[c].round(2)
    return grouped.to_dict(orient="records")


def get_hourly_publish_stats(
    region: str | None = None,
    category: str | None = None,
    csv_path: Path = CSV_PATH,
) -> list[dict[str, Any]]:
    df = _load_df(region=region, category=category, csv_path=csv_path)
    if df.empty:
        return []

    grouped = (
        df.groupby("publish_hour", as_index=False)
        .agg(
            videos=("video_id", "count"),
            avg_velocity=("viral_velocity_k_hr", "mean"),
            avg_engagement=("engagement_pct", "mean"),
        )
        .sort_values("publish_hour")
    )
    grouped["avg_velocity"] = grouped["avg_velocity"].round(1)
    grouped["avg_engagement"] = grouped["avg_engagement"].round(2)
    return grouped.to_dict(orient="records")


def get_3d_viral_nodes(
    region: str | None = None,
    category: str | None = None,
    max_hours: int | None = None,
    limit: int = 320,
    csv_path: Path = CSV_PATH,
) -> dict[str, Any]:
    df = _load_df(region=region, category=category, max_hours_to_trend=max_hours, csv_path=csv_path)
    if df.empty:
        return {"nodes": [], "count": 0}

    sample = df.sort_values("viral_velocity_k_hr", ascending=False).head(limit)
    nodes = sample[
        [
            "video_id",
            "region",
            "category",
            "channel",
            "title",
            "publish_hour",
            "hours_to_trend",
            "views",
            "likes",
            "comments",
            "engagement_pct",
            "viral_velocity_k_hr",
        ]
    ].to_dict(orient="records")
    return {"nodes": nodes, "count": len(df)}


def get_top_videos(
    region: str | None = None,
    category: str | None = None,
    max_hours: int | None = None,
    sort_by: str = "viral_velocity_k_hr",
    limit: int = 18,
    csv_path: Path = CSV_PATH,
) -> list[dict[str, Any]]:
    df = _load_df(region=region, category=category, max_hours_to_trend=max_hours, csv_path=csv_path)
    if df.empty:
        return []
    col = sort_by if sort_by in ("viral_velocity_k_hr", "views", "engagement_pct") else "viral_velocity_k_hr"
    return df.sort_values(col, ascending=False).head(limit).to_dict(orient="records")
