"""Unit and API tests for YouTube Trending Analysis."""

from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from analytics.youtube_api import (
    fetch_live_trending,
    get_3d_viral_nodes,
    get_category_stats,
    get_hourly_publish_stats,
    get_overview_kpis,
    get_top_videos,
)
from app import app
from data.generate_youtube_data import CSV_PATH, ensure_dataset


@pytest.fixture(scope="session", autouse=True)
def ensure_csv():
    ensure_dataset(force=False)


def test_dataset_integrity():
    df = pd.read_csv(CSV_PATH, keep_default_na=False)
    assert len(df) == 500
    assert {"video_id", "region", "category", "views", "viral_velocity_k_hr"}.issubset(df.columns)


def test_kpis_and_filters():
    kpis = get_overview_kpis()
    assert kpis["total_videos"] == 500
    assert kpis["total_views_m"] > 0

    in_kpis = get_overview_kpis(region="IN")
    assert 0 < in_kpis["total_videos"] < 500


def test_categories_hourly_and_3d():
    cats = get_category_stats()
    assert len(cats) == 8
    hrs = get_hourly_publish_stats()
    assert len(hrs) == 24
    nodes = get_3d_viral_nodes(max_hours=12)
    assert all(n["hours_to_trend"] <= 12 for n in nodes["nodes"])


def test_live_adapter_and_fastapi():
    sync = fetch_live_trending(region="US", max_results=10)
    assert len(sync["videos"]) == 10

    client = TestClient(app)
    assert client.get("/").status_code == 200
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/api/filters").status_code == 200
    assert client.get("/api/overview?region=US").status_code == 200
    assert client.get("/api/categories").status_code == 200
    assert client.get("/api/hourly").status_code == 200
    assert client.get("/api/viral-3d").status_code == 200
    assert client.get("/api/videos").status_code == 200
    assert client.get("/api/live-sync?region=IN").status_code == 200
