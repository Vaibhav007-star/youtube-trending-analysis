# YouTube Trending Analysis — 3D Viral Terrain & Creator Studio

An interactive **Python + YouTube API Adapter + Pandas EDA + Three.js + Chart.js** analytics platform for exploring trending YouTube videos across regions, categories, publish hours, and engagement velocity.

## Features
- **YouTube Data API v3 Adapter**: Supports live `YOUTUBE_API_KEY` fetching (`videos?chart=mostPopular`) with automatic fallback to a deterministic 500-video multi-region Pandas dataset (`US`, `IN`, `GB`, `JP`, `CA`, `DE`).
- **3D Viral Engagement Terrain (Three.js)**: Interactive 3D creator pillar & node landscape mapping trending videos across Categories, Publish Hours, and Viral Velocity, with hover/click video telemetry.
- **Creator Studio Analytics**: Region & category filters driving KPIs, Category Views & Engagement charts, Publish Hour optimization curves, and a Trending Video Feed.

## Quick Start
```bash
pip install -r requirements.txt
python app.py
```
Open `http://127.0.0.1:8000` in your browser.

## Run Tests
```bash
pytest -v
```
