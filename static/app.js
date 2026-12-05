import { ViralTerrain3D } from "/static/viral3d.js";

const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  region: "",
  category: "",
  max_hours: "",
  sort_by: "viral_velocity_k_hr",
  autoSpin: !motionQuery.matches,
  lastVideos: [],
};

const charts = {};
let terrain = null;

const qs = (id) => document.getElementById(id);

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
  qs("videoHudCard").textContent = `${v.title} — ${v.channel} · ${v.category} (${v.region}) · Published ${v.publish_hour}:00 UTC · ${(v.views / 1e6).toFixed(2)}M views · ${v.viral_velocity_k_hr}K/hr`;
}

function renderActiveFilters() {
  const container = qs("activeFilters");
  const row = qs("activeFiltersRow");
  container.replaceChildren();

  const entries = [
    { key: "region", label: "Region", value: state.region, elId: "regionFilter" },
    { key: "category", label: "Category", value: state.category, elId: "categoryFilter" },
    { key: "max_hours", label: "Speed", value: state.max_hours ? `≤${state.max_hours}h` : "", elId: "trendSpeedFilter" },
  ].filter((e) => Boolean(e.value));

  if (!entries.length) {
    row.classList.add("hidden");
  } else {
    row.classList.remove("hidden");
    entries.forEach((entry) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-chip";
      btn.setAttribute("aria-label", `Remove ${entry.label} ${entry.value} filter`);
      btn.textContent = `${entry.label}: ${entry.value} ×`;
      btn.addEventListener("click", () => {
        state[entry.key] = "";
        qs(entry.elId).value = "";
        refreshAll();
      });
      container.appendChild(btn);
    });
  }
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
  if (!state.region && !state.category && !state.max_hours) {
    qs("heroVideoCount").textContent = `${d.total_videos.toLocaleString()} Videos`;
  }
  qs("liveStatus").textContent = `Showing ${d.total_videos.toLocaleString()} trending videos, ${d.total_views_m}M total views.`;
}

function renderTerrainTable(nodes) {
  const tbody = qs("terrainTableBody");
  tbody.replaceChildren();
  nodes.slice(0, 60).forEach((v) => {
    const tr = document.createElement("tr");
    const vals = [v.title, v.channel, v.category, v.region, `${v.publish_hour}:00`, `${(v.views / 1e6).toFixed(2)}M`, `${v.viral_velocity_k_hr}K/hr`];
    vals.forEach((val, idx) => {
      const el = document.createElement(idx === 0 ? "th" : "td");
      if (idx === 0) el.scope = "row";
      el.textContent = String(val);
      tr.appendChild(el);
    });
    tbody.appendChild(tr);
  });
}

async function load3D() {
  const d = await fetchJSON(`/api/viral-3d${buildParams()}`);
  terrain?.setNodes(d.nodes);
  renderTerrainTable(d.nodes);
}

const TOOLTIP_STYLE = {
  backgroundColor: "#181415",
  titleColor: "#faf8f5",
  bodyColor: "#e5dfd5",
  padding: 10,
  cornerRadius: 8,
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
  const anim = motionQuery.matches ? false : { duration: 350 };

  const cats = catRes.categories;
  upsertChart("cat", "catChart", {
    type: "bar",
    data: {
      labels: cats.map((c) => c.category),
      datasets: [{ label: "Avg Views (M)", data: cats.map((c) => c.avg_views_m), backgroundColor: "#0f766e", borderRadius: 7 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#5c5457" }, grid: { display: false } },
        y: { ticks: { color: "#5c5457" }, grid: { color: "#ebe6dd" } },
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
          borderColor: "#c81922",
          backgroundColor: "rgba(200, 25, 34, 0.12)",
          fill: true,
          tension: 0.35,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: anim,
      plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
      scales: {
        x: { ticks: { color: "#5c5457", maxTicksLimit: 8 }, grid: { color: "#ebe6dd" } },
        y: { ticks: { color: "#5c5457" }, grid: { color: "#ebe6dd" } },
      },
    },
  });
}

async function loadFeed() {
  const res = await fetchJSON(`/api/videos${buildParams({ sort_by: state.sort_by, limit: 15 })}`);
  state.lastVideos = res.videos;
  const gallery = qs("videoGallery");
  gallery.replaceChildren();

  res.videos.forEach((v) => {
    const card = document.createElement("article");
    card.className = "video-card";

    const top = document.createElement("div");
    top.className = "vc-top";
    const cat = document.createElement("span");
    cat.className = "vc-cat";
    cat.textContent = `${v.category} · ${v.region}`;
    const vel = document.createElement("span");
    vel.className = "vc-vel";
    vel.textContent = `${v.viral_velocity_k_hr}K/hr`;
    top.append(cat, vel);

    const title = document.createElement("div");
    title.className = "vc-title";
    title.textContent = v.title;

    const channel = document.createElement("div");
    channel.className = "vc-channel";
    channel.textContent = `${v.channel} · Trended in ${v.hours_to_trend}h`;

    const stats = document.createElement("div");
    stats.className = "vc-stats";
    const s1 = document.createElement("span");
    s1.textContent = `Views: ${(v.views / 1e6).toFixed(2)}M`;
    const s2 = document.createElement("span");
    s2.textContent = `Likes: ${(v.likes / 1e3).toFixed(0)}K`;
    const s3 = document.createElement("span");
    s3.textContent = `Eng: ${v.engagement_pct}%`;
    stats.append(s1, s2, s3);

    card.append(top, title, channel, stats);
    gallery.appendChild(card);
  });
}

function exportVideosCsv() {
  if (!state.lastVideos.length) return;
  const cols = ["video_id", "title", "channel", "category", "region", "views", "likes", "engagement_pct", "viral_velocity_k_hr", "hours_to_trend"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [cols.join(","), ...state.lastVideos.map((v) => cols.map((c) => esc(v[c])).join(","))];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "youtube_trending.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function syncLiveApi() {
  const region = state.region || "US";
  try {
    const res = await fetchJSON(`/api/live-sync?region=${region}`);
    qs("apiSourceBadge").textContent = res.source === "youtube_api_v3" ? "LIVE YOUTUBE API V3" : "CACHED PANDAS ADAPTER";
  } catch (e) {
    qs("dashboardErrorText").textContent = `Sync failed: ${e.message}`;
    qs("dashboardError").classList.remove("hidden");
  }
}

function setTerrainMode(isTerrain) {
  qs("terrain3dPanel").classList.toggle("hidden", !isTerrain);
  qs("terrainTablePanel").classList.toggle("hidden", isTerrain);
  qs("btnViewTerrain").classList.toggle("is-active", isTerrain);
  qs("btnViewTerrain").setAttribute("aria-pressed", String(isTerrain));
  qs("btnViewTable").classList.toggle("is-active", !isTerrain);
  qs("btnViewTable").setAttribute("aria-pressed", String(!isTerrain));
}

function resetAllFilters() {
  state.region = "";
  state.category = "";
  state.max_hours = "";
  qs("regionFilter").value = "";
  qs("categoryFilter").value = "";
  qs("trendSpeedFilter").value = "";
  refreshAll();
}

async function refreshAll() {
  qs("dashboardError").classList.add("hidden");
  renderActiveFilters();
  try {
    await Promise.all([loadOverview(), load3D(), loadCharts(), loadFeed()]);
  } catch (e) {
    qs("dashboardErrorText").textContent = `Could not refresh trending data: ${e.message}`;
    qs("dashboardError").classList.remove("hidden");
  }
}

function bindUI() {
  const navBtn = qs("navToggleBtn");
  const navEl = qs("primaryNav");
  navBtn.addEventListener("click", () => {
    const open = navEl.classList.toggle("is-open");
    navBtn.setAttribute("aria-expanded", String(open));
  });
  navEl.querySelectorAll(".nav-link").forEach((l) => l.addEventListener("click", () => {
    navEl.classList.remove("is-open");
    navBtn.setAttribute("aria-expanded", "false");
  }));

  qs("regionFilter").addEventListener("change", (e) => { state.region = e.target.value; refreshAll(); });
  qs("categoryFilter").addEventListener("change", (e) => { state.category = e.target.value; refreshAll(); });
  qs("trendSpeedFilter").addEventListener("change", (e) => { state.max_hours = e.target.value; refreshAll(); });
  qs("feedSort").addEventListener("change", (e) => { state.sort_by = e.target.value; loadFeed(); });
  qs("liveSyncBtn").addEventListener("click", syncLiveApi);
  qs("exportCsvBtn").addEventListener("click", exportVideosCsv);

  qs("resetBtn").addEventListener("click", resetAllFilters);
  qs("headerResetBtn").addEventListener("click", resetAllFilters);
  qs("footerResetBtn").addEventListener("click", resetAllFilters);
  qs("retryLoadBtn").addEventListener("click", refreshAll);

  qs("btnViewTerrain").addEventListener("click", () => setTerrainMode(true));
  qs("btnViewTable").addEventListener("click", () => setTerrainMode(false));

  qs("btnCamStudio").addEventListener("click", () => terrain?.setCameraPreset("studio"));
  qs("btnCamHorizon").addEventListener("click", () => terrain?.setCameraPreset("horizon"));
  qs("btnCamTop").addEventListener("click", () => terrain?.setCameraPreset("top"));
  qs("btnAutoSpin").addEventListener("click", (e) => {
    state.autoSpin = !state.autoSpin;
    e.currentTarget.classList.toggle("is-active", state.autoSpin);
    e.currentTarget.setAttribute("aria-pressed", String(state.autoSpin));
    e.currentTarget.textContent = state.autoSpin ? "Pause Spin" : "Auto-Spin";
    terrain?.setAutoRotate(state.autoSpin);
  });
  qs("btnPrevVid").addEventListener("click", () => terrain?.stepVideo(-1));
  qs("btnNextVid").addEventListener("click", () => terrain?.stepVideo(1));
}

async function init() {
  terrain = new ViralTerrain3D(qs("viral3dCanvas"), qs("viralTooltip"), renderVideoHud);
  terrain.setAutoRotate(state.autoSpin);
  bindUI();

  try {
    await loadFilters();
    await refreshAll();
  } catch (e) {
    qs("dashboardErrorText").textContent = `Could not initialize YouTube Studio: ${e.message}`;
    qs("dashboardError").classList.remove("hidden");
  }
}

init();
