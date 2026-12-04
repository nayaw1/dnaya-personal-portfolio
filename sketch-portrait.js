// Sketch portrait: renders the hero photo as a soft graphite crosshatch sketch.
// Developer Mode (html[data-mode="creator"]) shows it as a displaced plane with
// real depth, pointer tilt and idle sway (3D); Creator Mode flattens it to a
// still 2D drawing (uDepth tweens 1 -> 0). The <img> inside each
// .sketch-portrait figure is the fallback and stays in place on any failure.
import * as THREE from 'three';

const SRC = '/assets/DnayaInPastel.png';
// Crop of the source image: the same figure box as the transparent Creator Mode PNG (x 365-690, y 696-1184) (UV, v measured from the bottom).
const UV_MIN = new THREE.Vector2(365 / 1200, 1 - 1184 / 1600);
const UV_MAX = new THREE.Vector2(690 / 1200, 1 - 696 / 1600);
const ASPECT = 488 / 326; // plane height for width 1

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = window.matchMedia('(pointer: coarse), (max-width: 1200px)').matches;

const VERT = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uUvMin;
uniform vec2 uUvMax;
uniform float uDepth;
varying vec2 vUv;
varying vec2 vSt;
varying float vH;
varying vec3 vPos;
float lumAt(vec2 uv) {
  // heavy mip bias averages out the stipple so it cannot pit the surface
  return dot(textureLod(uMap, uv, 3.0).rgb, vec3(0.299, 0.587, 0.114));
}
void main() {
  vSt = uv;
  vUv = mix(uUvMin, uUvMax, uv);
  float o = 0.006;
  float l = (lumAt(vUv) * 2.0 + lumAt(vUv + vec2(o, 0.)) + lumAt(vUv - vec2(o, 0.))
           + lumAt(vUv + vec2(0., o)) + lumAt(vUv - vec2(0., o))) / 6.0;
  vec2 d = (uv - vec2(0.567, 0.50)) / vec2(0.442, 0.482);
  float dome = sqrt(max(0.0, 1.0 - dot(d, d)));
  float h = (dome * 0.2 + l * 0.03) * uDepth;
  vH = h;
  vec3 p = position;
  p.z += h - 0.1 * uDepth;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uMap;
uniform float uFreq;
uniform float uDepth;
varying vec2 vUv;
varying vec2 vSt;
varying float vH;
varying vec3 vPos;

float stripe(float p, float ink, float k) {
  float f = abs(fract(p) - 0.5);
  float w = clamp(ink * k, 0.0, 0.48);
  return 1.0 - smoothstep(w - 0.07, w + 0.03, f);
}

void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));

  // Remove the navy backdrop: blue dominance on dark pixels, feathered.
  float bg = smoothstep(0.015, 0.05, c.b - c.r) * (1.0 - smoothstep(0.1, 0.28, lum));
  // Soft elliptical crop around the head keeps the hair, drops the rest.
  // Below the face the crop only feathers the sides, so the bust runs to a flat bottom edge.
  vec2 e = (vSt - vec2(0.567, 0.539)) / vec2(0.454, 0.504);
  if (vSt.y < 0.539) e.y = 0.0;
  float crop = 1.0 - smoothstep(0.8, 1.0, length(e));
  float subject = crop * (1.0 - bg);

  // Shaded relief from the displaced surface.
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  float lam = clamp(dot(n, normalize(vec3(-0.4, 0.5, 0.8))), 0.0, 1.0);

  // Tone from a heavily blurred sample: the stippled half becomes an even wash
  // instead of mottled noise. Gentle curve keeps eyes and mouth soft.
  float tone = dot(texture2D(uMap, vUv, 2.8).rgb, vec3(0.299, 0.587, 0.114));
  float ink = 1.0 - smoothstep(0.15, 0.85, tone);
  ink = clamp(ink * 0.72 + (0.55 - lam) * 0.2 * uDepth, 0.0, 0.72);

  vec2 p = vSt * vec2(1.0, ${ASPECT.toFixed(4)}) * uFreq;
  float h1 = stripe(p.x + p.y, ink, 0.5);
  float h2 = stripe(p.x - p.y, ink - 0.3, 0.8) * smoothstep(0.3, 0.4, ink);
  float lines = max(h1, h2);
  float a = clamp(ink * 0.12 + lines * 0.68, 0.0, 0.8) * subject;
  vec3 graphite = vec3(0.15, 0.14, 0.13);
  gl_FragColor = vec4(graphite, a);
}
`;

let texturePromise = null;
function loadTexture() {
  if (!texturePromise) {
    texturePromise = new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(SRC, (t) => {
        t.colorSpace = THREE.NoColorSpace;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        resolve(t);
      }, undefined, reject);
    });
  }
  return texturePromise;
}

// Developer Mode is html[data-mode="creator"]; it gets the 3D portrait.
function modeDepth() {
  return document.documentElement.getAttribute('data-mode') === 'creator' ? 1 : 0;
}
function gameActive() {
  const g = document.getElementById('gameLayer');
  return !!g && g.style.display !== '' && g.style.display !== 'none';
}

class SketchPortrait {
  constructor(stage) {
    this.stage = stage;
    this.inited = false;
    this.visible = true;
    this.running = false;
    this.yaw = 0; this.pitch = 0; this.ty = 0; this.tp = 0;
    this.depth = modeDepth(); this.depthTarget = this.depth; this.dirty = true;
    this.start = performance.now();
    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(stage);
  }

  onResize() {
    const w = this.stage.clientWidth;
    if (!w) return;
    if (!this.inited) { this.inited = true; this.init().catch((e) => { console.warn('sketch-portrait: falling back to image', e); this.fail(); }); return; }
    if (this.renderer) { this.resize(); this.renderOnce(); }
  }

  fail() {
    if (this.renderer) { this.renderer.dispose(); this.renderer.domElement.remove(); }
    this.stage.classList.remove('is-webgl');
    this.running = false;
    this.failed = true;
  }

  async init() {
    const tex = await loadTexture();
    const w = this.stage.clientWidth;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    this.renderer = renderer;
    const seg = lite ? [60, 78] : [120, 156];
    const geo = new THREE.PlaneGeometry(1, ASPECT, seg[0], seg[1]);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      uniforms: {
        uMap: { value: tex },
        uUvMin: { value: UV_MIN },
        uUvMax: { value: UV_MAX },
        uFreq: { value: w / 5.4 },
        uDepth: { value: this.depth },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.camera = new THREE.PerspectiveCamera(30, 1 / ASPECT, 0.1, 10);
    this.camera.position.z = 2.75;
    this.resize();
    this.stage.appendChild(renderer.domElement);
    this.stage.classList.add('is-webgl');

    new MutationObserver(() => this.setMode()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    if (reduceMotion) {
      this.applyStill();
      return;
    }
    if (!lite) {
      window.addEventListener('pointermove', (e) => {
        this.ty = (e.clientX / window.innerWidth - 0.5) * 2 * THREE.MathUtils.degToRad(8);
        this.tp = (e.clientY / window.innerHeight - 0.5) * 2 * THREE.MathUtils.degToRad(5);
      }, { passive: true });
    }
    new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; this.kick(); }).observe(this.stage);
    document.addEventListener('visibilitychange', () => this.kick());
    const g = document.getElementById('gameLayer');
    if (g) new MutationObserver(() => this.kick()).observe(g, { attributes: true, attributeFilter: ['style'] });
    this.kick();
  }

  applyStill() {
    this.depth = this.depthTarget;
    this.mat.uniforms.uDepth.value = this.depth;
    this.mesh.rotation.y = THREE.MathUtils.degToRad(4) * this.depth;
    this.mesh.rotation.x = 0;
    this.renderOnce();
  }
  setMode() {
    this.depthTarget = modeDepth();
    if (!this.renderer) return;
    if (reduceMotion) { this.applyStill(); return; }
    this.dirty = true;
    this.kick();
  }
  resize() {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
    this.renderer.setSize(w, h, false);
    this.mat.uniforms.uFreq.value = w / 5.4;
  }

  renderOnce() { this.renderer.render(this.scene, this.camera); }

  kick() {
    const should = this.visible && !document.hidden && !gameActive() && !this.failed;
    if (should && !this.running) { this.running = true; requestAnimationFrame(() => this.tick()); }
    else if (!should) this.running = false;
  }

  tick() {
    if (!this.running) return;
    const t = (performance.now() - this.start) / 1000;
    this.depth += (this.depthTarget - this.depth) * 0.08;
    if (Math.abs(this.depthTarget - this.depth) < 0.003) this.depth = this.depthTarget;
    if (this.depth === 0 && !this.dirty) { requestAnimationFrame(() => this.tick()); return; }
    this.dirty = this.depth !== 0;
    const sway = Math.sin((t / 12) * Math.PI * 2) * THREE.MathUtils.degToRad(lite ? 3 : 4);
    this.yaw += (this.ty - this.yaw) * 0.06;
    this.pitch += (this.tp - this.pitch) * 0.06;
    this.mat.uniforms.uDepth.value = this.depth;
    this.mesh.rotation.y = (this.yaw + sway) * this.depth;
    this.mesh.rotation.x = this.pitch * this.depth;
    this.renderOnce();
    requestAnimationFrame(() => this.tick());
  }
}

try {
  // Developer Mode is switched off for now (see DW_DEV_MODE_ENABLED in script.js): skip WebGL setup entirely.
  if (window.DW_DEV_MODE_ENABLED) document.querySelectorAll('.sketch-portrait .sketch-stage').forEach((s) => new SketchPortrait(s));
} catch (err) {
  // Leave the <img> fallback in place.
}
