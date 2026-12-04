import { ViralTerrain3D } from "/static/viral3d.js";

const state = {
  region: "",
  category: "",
  max_hours: "",
  sort_by: "viral_velocity_k_hr",
  autoSpin: true,
};

const charts = {};
let terrain = null;

function qs(id) {
  return document.getElementById(id);
}

function buildParams(extra = {}) {
  const params = new URLSearchParams();
  ["region", "category", "max_hours"].forEach((k) => {
    if (state[k]) params.set(k, state[k]);
  });
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, v);
  });
  const s = params.toString();
  return s ? `?${s}` : "";
}

async function fetchJSON(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Request failed");
  return data;
}

function renderVideoHud(v) {
  qs("videoHudCard").innerHTML = `
    <strong>${v.title}</strong>
    <span>${v.channel} · ${v.category} (${v.region}) · Published ${v.publish_hour}:00 UTC · <b>${(v.views / 1e6).toFixed(2)}M views</b> · <b>${v.viral_velocity_k_hr}K/hr</b></span>
  `;
}

async function loadFilters() {
  const d = await fetchJSON("/api/filters");
  d.regions.forEach((r) => {
    const o = document.createElement("option");
    o.value = r;
    o.textContent = `Region: ${r}`;
    qs("regionFilter").appendChild(o);
  });
  d.categories.forEach((c) => {
    const o = document.createElement("option");
    o.value = c;
    o.textContent = c;
    qs("categoryFilter").appendChild(o);
  });
}

async function loadOverview() {
  const d = await fetchJSON(`/api/overview${buildParams()}`);
  qs("kpiVideos").textContent = d.total_videos.toLocaleString();
  qs("kpiTopCat").textContent = d.top_category;
  qs("kpiViews").textContent = `${d.total_views_m}M`;
  qs("kpiPeakVel").textContent = d.peak_velocity_k_hr;
  qs("kpiEngage").textContent = `${d.avg_engagement_pct}%`;
  qs("kpiTimeTrend").textContent = d.avg_hours_to_trend;
}

async function load3D() {
  const d = await fetchJSON(`/api/viral-3d${buildParams()}`);
  terrain?.setNodes(d.nodes);
}

const TOOLTIP_STYLE = {
  backgroundColor: "#120f1d",
  borderColor: "rgba(255, 46, 84, 0.5)",
  borderWidth: 1,
  titleColor: "#f5f3ff",
  bodyColor: "#d4d4d8",
  padding: 10,
  cornerRadius: 10,
};

function upsertChart(key, canvasId, config) {
  if (charts[key]) charts[key].destroy();
  charts[key] = new Chart(qs(canvasId).getContext("2d"), config);
}

async function loadCharts() {
  const [catRes, hrRes] = await Promise.all([
    fetchJSON(`/api/categories${buildParams()}`),
    fetchJSON(`/api/hourly${buildParams()}`),
  ]);

  const cats = catRes.categories;
  upsertChart("cat", "catChart", {
    type: "bar",
    data: {
      labels: cats.map((c) => c.category),
      datasets: [{ label: "Avg Views (M)", data: cats.map((c) => c.avg_views_m), backgroundColor: "#8b5cf6", borderRadius: 7 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#a19bb8" }, grid: { display: false } },
        y: { ticks: { color: "#a19bb8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });

  const hrs = hrRes.hourly;
  upsertChart("hour", "hourChart", {
    type: "line",
    data: {
      labels: hrs.map((h) => `${h.publish_hour}:00`),
      datasets: [
        {
          label: "Avg Velocity (K/hr)",
          data: hrs.map((h) => h.avg_velocity),
          borderColor: "#ff2e54",
          backgroundColor: "rgba(255, 46, 84, 0.16)",
          fill: true,
          tension: 0.35,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#a19bb8", maxTicksLimit: 8 }, grid: { color: "rgba(255,255,255,0.04)" } },
        y: { ticks: { color: "#a19bb8" }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

async function loadFeed() {
  const res = await fetchJSON(`/api/videos${buildParams({ sort_by: state.sort_by, limit: 15 })}`);
  qs("videoGallery").innerHTML = res.videos
    .map(
      (v) => `<article class="video-card">
        <div class="vc-top">
          <span class="vc-cat">${v.category} · ${v.region}</span>
          <span class="vc-vel">${v.viral_velocity_k_hr}K/hr</span>
        </div>
        <div class="vc-title">${v.title}</div>
        <div class="vc-channel">${v.channel} · Trended in ${v.hours_to_trend}h</div>
        <div class="vc-stats">
          <span>Views: <b>${(v.views / 1e6).toFixed(2)}M</b></span>
          <span>Likes: <b>${(v.likes / 1e3).toFixed(0)}K</b></span>
          <span>Eng: <b>${v.engagement_pct}%</b></span>
        </div>
      </article>`
    )
    .join("");
}

async function syncLiveApi() {
  const region = state.region || "US";
  const res = await fetchJSON(`/api/live-sync?region=${region}`);
  qs("apiSourceBadge").textContent = res.source === "youtube_api_v3" ? "LIVE YOUTUBE API V3" : "CACHED PANDAS ADAPTER";
}

async function refreshAll() {
  await Promise.all([loadOverview(), load3D(), loadCharts(), loadFeed()]);
}

function bindUI() {
  qs("regionFilter").addEventListener("change", (e) => { state.region = e.target.value; refreshAll(); });
  qs("categoryFilter").addEventListener("change", (e) => { state.category = e.target.value; refreshAll(); });
  qs("trendSpeedFilter").addEventListener("change", (e) => { state.max_hours = e.target.value; refreshAll(); });
  qs("feedSort").addEventListener("change", (e) => { state.sort_by = e.target.value; loadFeed(); });
  qs("liveSyncBtn").addEventListener("click", syncLiveApi);

  qs("resetBtn").addEventListener("click", () => {
    state.region = "";
    state.category = "";
    state.max_hours = "";
    qs("regionFilter").value = "";
    qs("categoryFilter").value = "";
    qs("trendSpeedFilter").value = "";
    refreshAll();
  });

  qs("btnCamStudio").addEventListener("click", () => terrain?.setCameraPreset("studio"));
  qs("btnCamHorizon").addEventListener("click", () => terrain?.setCameraPreset("horizon"));
  qs("btnCamTop").addEventListener("click", () => terrain?.setCameraPreset("top"));
  qs("btnAutoSpin").addEventListener("click", (e) => {
    state.autoSpin = !state.autoSpin;
    e.target.classList.toggle("active", state.autoSpin);
    terrain?.setAutoRotate(state.autoSpin);
  });
}

async function init() {
  terrain = new ViralTerrain3D(qs("viral3dCanvas"), qs("viralTooltip"), renderVideoHud);
  bindUI();
  await loadFilters();
  await refreshAll();
}

init();
