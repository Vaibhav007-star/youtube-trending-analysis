"""FastAPI server for YouTube Trending Analysis & 3D Viral Terrain."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from analytics.youtube_api import (
    fetch_live_trending,
    get_3d_viral_nodes,
    get_category_stats,
    get_filter_options,
    get_hourly_publish_stats,
    get_overview_kpis,
    get_top_videos,
)
from data.generate_youtube_data import ensure_dataset

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_dataset(force=False)
    yield


app = FastAPI(title="YouTube Trending Analysis", version="1.0.0", lifespan=lifespan)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/filters")
def api_filters():
    return get_filter_options()


@app.get("/api/overview")
def api_overview(
    region: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    max_hours: Optional[int] = Query(default=None),
):
    return get_overview_kpis(region=region, category=category, max_hours=max_hours)


@app.get("/api/categories")
def api_categories(
    region: Optional[str] = Query(default=None),
    max_hours: Optional[int] = Query(default=None),
):
    return {"categories": get_category_stats(region=region, max_hours=max_hours)}


@app.get("/api/hourly")
def api_hourly(
    region: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
):
    return {"hourly": get_hourly_publish_stats(region=region, category=category)}


@app.get("/api/viral-3d")
def api_viral_3d(
    region: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    max_hours: Optional[int] = Query(default=None),
):
    return get_3d_viral_nodes(region=region, category=category, max_hours=max_hours)


@app.get("/api/videos")
def api_videos(
    region: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    max_hours: Optional[int] = Query(default=None),
    sort_by: str = Query(default="viral_velocity_k_hr"),
    limit: int = Query(default=18, ge=1, le=60),
):
    return {"videos": get_top_videos(region=region, category=category, max_hours=max_hours, sort_by=sort_by, limit=limit)}


@app.get("/api/live-sync")
def api_live_sync(region: str = Query(default="US")):
    return fetch_live_trending(region=region)


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(str(STATIC_DIR / "index.html"))


if __name__ == "__main__":
    import uvicorn

    ensure_dataset(force=False)
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=False)
