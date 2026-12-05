import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const CAT_COLORS = {
  "Music": 0xff2e54,
  "Gaming": 0x8b5cf6,
  "Entertainment": 0xfacc15,
  "Tech & AI": 0x22d3ee,
  "Sports": 0x10b981,
  "Education": 0x3b82f6,
  "Comedy": 0xf97316,
  "News & Politics": 0xec4899,
};

const CAT_LIST = Object.keys(CAT_COLORS);

export class ViralTerrain3D {
  constructor(containerEl, tooltipEl, onSelectVideo) {
    this.container = containerEl;
    this.tooltipEl = tooltipEl;
    this.onSelectVideo = onSelectVideo;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06040b);
    this.scene.fog = new THREE.FogExp2(0x06040b, 0.0055);

    const w = containerEl.clientWidth || 1000;
    const h = containerEl.clientHeight || 500;
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.5, 400);
    this.camera.position.set(56, 38, 72);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    containerEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 150;

    this.pillarsGroup = new THREE.Group();
    this.scene.add(this.pillarsGroup);

    this.pickableMeshes = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this._buildLights();
    this._buildFloor();
    this._bindEvents();
    this._animate();
  }

  _buildLights() {
    this.scene.add(new THREE.AmbientLight(0xe9d5ff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(40, 70, 40);
    this.scene.add(key);
    const coral = new THREE.PointLight(0xff2e54, 1.8, 120);
    coral.position.set(-30, 25, 25);
    this.scene.add(coral);
  }

  _buildFloor() {
    const grid = new THREE.GridHelper(96, 24, 0x4c1d95, 0x1e1b2e);
    grid.position.y = -10;
    this.scene.add(grid);
  }

  setNodes(nodes) {
    while (this.pillarsGroup.children.length > 0) {
      const child = this.pillarsGroup.children[0];
      this.pillarsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.pickableMeshes = [];

    const maxVel = Math.max(100, ...nodes.map((n) => n.viral_velocity_k_hr));

    nodes.forEach((vid, idx) => {
      const catIdx = Math.max(0, CAT_LIST.indexOf(vid.category));
      const x = -34 + (vid.publish_hour / 23) * 68;
      const z = -28 + (catIdx / (CAT_LIST.length - 1)) * 56 + ((idx % 5) - 2) * 0.9;
      const height = 1.5 + (vid.viral_velocity_k_hr / maxVel) * 26;
      const color = CAT_COLORS[vid.category] || 0x22d3ee;

      const geo = new THREE.BoxGeometry(0.95, height, 0.95);
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.3,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, -10 + height / 2, z);
      mesh.userData = { video: vid };
      this.pillarsGroup.add(mesh);
      this.pickableMeshes.push(mesh);
    });
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  setCameraPreset(preset) {
    if (preset === "top") {
      this.camera.position.set(0, 96, 6);
    } else if (preset === "horizon") {
      this.camera.position.set(0, 12, 84);
    } else {
      this.camera.position.set(56, 38, 72);
    }
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener("pointermove", (event) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
      if (hits.length > 0) {
        const v = hits[0].object.userData.video;
        dom.style.cursor = "pointer";
        this.tooltipEl.replaceChildren();
        const strong = document.createElement("strong");
        strong.textContent = v.title;
        const br1 = document.createElement("br");
        const line2 = document.createElement("span");
        line2.textContent = `${v.channel} · ${v.category} (${v.region})`;
        const br2 = document.createElement("br");
        const line3 = document.createElement("b");
        line3.textContent = `${(v.views / 1e6).toFixed(2)}M views · ${v.viral_velocity_k_hr}K/hr`;
        this.tooltipEl.append(strong, br1, line2, br2, line3);
        this.tooltipEl.style.left = `${event.clientX - rect.left + 12}px`;
        this.tooltipEl.style.top = `${event.clientY - rect.top - 12}px`;
        this.tooltipEl.classList.remove("hidden");
      } else {
        dom.style.cursor = "grab";
        this.tooltipEl.classList.add("hidden");
      }
    });

    dom.addEventListener("pointerleave", () => {
      this.tooltipEl.classList.add("hidden");
    });

    dom.addEventListener("pointerdown", (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener("pointerup", (e) => {
      if (!this._downPos) return;
      const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      this._downPos = null;
      if (dist >= 6) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
      if (hits.length > 0 && this.onSelectVideo) {
        this._selectedIdx = this.pickableMeshes.indexOf(hits[0].object);
        this.onSelectVideo(hits[0].object.userData.video);
      }
    });

    this.container.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        this.stepVideo(1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        this.stepVideo(-1);
      }
    });

    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(width, height);
          }
        }
      });
      this._resizeObserver.observe(this.container);
    }
  }

  stepVideo(delta) {
    if (!this.pickableMeshes.length) return;
    if (typeof this._selectedIdx !== "number" || this._selectedIdx < 0) {
      this._selectedIdx = delta >= 0 ? 0 : this.pickableMeshes.length - 1;
    } else {
      this._selectedIdx = (this._selectedIdx + delta + this.pickableMeshes.length) % this.pickableMeshes.length;
    }
    const mesh = this.pickableMeshes[this._selectedIdx];
    if (mesh?.userData?.video && this.onSelectVideo) {
      this.onSelectVideo(mesh.userData.video);
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
