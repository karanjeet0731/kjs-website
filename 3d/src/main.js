/*
 * KJS Creative — 3D experience (preview)
 * Source file. The page loads the bundled /3d/app.js.
 * Rebuild after editing:
 *   npx esbuild 3d/src/main.js --bundle --minify --format=esm --outfile=3d/app.js
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const ACCENT = '#fa3b21';

/* ---------------------------------------------------------------- data */
const SERVICES = [
  { t: 'AI Creative Production', d: 'AI product visuals, campaign concepts, social ads and short-form videos shaped by brand-led creative direction.', tag: 'AI Studio' },
  { t: 'Branding & Identity', d: 'Logos, brand systems, visual language and guidelines that give your brand a distinct identity.', tag: 'Design' },
  { t: 'Social Media & Creatives', d: 'Posts, carousels, campaign creatives and ad designs created for clear, consistent brand communication.', tag: 'Social' },
  { t: 'UI/UX Design', d: 'Web and mobile interfaces, user flows and prototypes designed around how people actually use them.', tag: 'Digital' },
  { t: 'Shopify & WordPress', d: 'Fast, scalable, conversion-focused websites built to turn visitors into customers.', tag: 'Web' },
  { t: 'E-commerce Management', d: 'Marketplace strategy, listing improvements and store support across e-commerce platforms.', tag: 'E-commerce' },
  { t: 'Ads & Performance Marketing', d: 'Paid campaigns across Meta and Google, supported by clear tracking and creative testing.', tag: 'Marketing' },
];

const WORK = [
  { title: 'AI Creative Production', tag: 'AI product visuals · Campaign concepts', src: '/No-Drama-llama.jpg', type: 'image', a: '#3b2f4a', b: '#d9a07a' },
  { title: 'Brand Identity', tag: 'Logo design · Visual systems', src: '/1.jpg', type: 'image', a: '#e6dfd0', b: '#a99a7c' },
  { title: 'AI Video Reel 01', tag: 'AI video · Product film', src: '/Final-5.mp4', type: 'video', a: '#0d0d0d', b: '#2a3a7a' },
  { title: 'UI/UX Design', tag: 'Website & app interfaces', src: '/1.png', type: 'image', a: '#2b2f3a', b: '#7f8aa3' },
  { title: 'Social Media & Creatives', tag: 'Campaign & ad creatives', src: '/2.png', type: 'image', a: '#3a1a10', b: '#e0452a' },
  { title: 'AI Video Reel 02', tag: 'AI video · Motion graphics', src: '/Comp_1_1.mp4', type: 'video', a: '#0d0d0d', b: '#6a2a5a' },
  { title: 'Motion & AI Video', tag: 'Reels · Motion graphics', src: '/3.png', type: 'image', a: '#0d0d0d', b: '#7a2a18' },
  { title: 'AI Video Reel 03', tag: 'AI video · Reels', src: '/final.mp4', type: 'video', a: '#0d0d0d', b: '#1d3557' },
];

const state = { svc: 0, lightbox: false };

/* ------------------------------------------------------------------ UI */
function initUI() {
  // services panel + index list
  const list = $('#svc-list');
  SERVICES.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span>${s.t}`;
    b.addEventListener('click', () => {
      const sec = $('#services');
      const range = sec.offsetHeight - innerHeight;
      scrollTo({ top: sec.offsetTop + range * ((i + 0.5) / SERVICES.length), behavior: reduced ? 'auto' : 'smooth' });
    });
    list.appendChild(b);
  });
  setService(0, true);

  // fallback grid for no-WebGL + accessible list of work
  const grid = $('#work-fallback');
  WORK.forEach((w, i) => {
    const a = document.createElement('button');
    a.type = 'button';
    a.className = 'wf-item';
    a.innerHTML = w.type === 'video'
      ? `<video src="${w.src}" muted loop playsinline preload="metadata"></video><b>${w.title}</b>`
      : `<img src="${w.src}" alt="${w.title}" loading="lazy"><b>${w.title}</b>`;
    a.addEventListener('click', () => openLightbox(i));
    grid.appendChild(a);
  });

  // reveal on view
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18 });
  $$('[data-reveal]').forEach((el) => io.observe(el));

  // lightbox
  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLightbox(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

  // rail + services index driven by scroll
  const rail = $$('#rail a');
  const secs = rail.map((a) => $(a.getAttribute('href')));
  const onScroll = () => {
    const y = scrollY + innerHeight * 0.45;
    let cur = 0;
    secs.forEach((s, i) => { if (s.offsetTop <= y) cur = i; });
    rail.forEach((a, i) => a.classList.toggle('on', i === cur));
    const sv = $('#services');
    const range = Math.max(1, sv.offsetHeight - innerHeight);
    const p = (scrollY - sv.offsetTop) / range;
    setService(Math.max(0, Math.min(SERVICES.length - 1, Math.floor(p * SERVICES.length))));
    root.style.setProperty('--scroll', (scrollY / Math.max(1, document.body.scrollHeight - innerHeight)).toFixed(4));
    $('#nav').classList.toggle('solid', scrollY > 40);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

function setService(i, force) {
  if (i === state.svc && !force) return;
  state.svc = i;
  const s = SERVICES[i];
  const panel = $('#svc-panel');
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
  $('#svc-no').textContent = `${String(i + 1).padStart(2, '0')} / ${String(SERVICES.length).padStart(2, '0')}`;
  $('#svc-title').textContent = s.t;
  $('#svc-desc').textContent = s.d;
  $('#svc-tag').textContent = s.tag;
  $$('#svc-list button').forEach((b, j) => b.classList.toggle('on', j === i));
}

function openLightbox(i) {
  const w = WORK[i];
  const box = $('#lb-media');
  box.innerHTML = w.type === 'video'
    ? `<video src="${w.src}" controls autoplay loop playsinline></video>`
    : `<img src="${w.src}" alt="${w.title}">`;
  $('#lb-title').textContent = w.title;
  $('#lb-tag').textContent = w.tag;
  $('#lightbox').classList.add('open');
  state.lightbox = true;
}
function closeLightbox() {
  if (!state.lightbox) return;
  $('#lightbox').classList.remove('open');
  $('#lb-media').innerHTML = '';
  state.lightbox = false;
}

function finishLoading() {
  if (root.classList.contains('ready')) return;
  root.classList.add('ready');
}

/* ------------------------------------------------------------- shaders */
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const blobVert = /* glsl */`
uniform float uTime; uniform float uAmp; uniform vec3 uPoke;
varying vec3 vWorld; varying float vNoise;
${NOISE}
void main(){
  vec3 p = position;
  float n = snoise(p*0.85 + vec3(uTime*0.16, uTime*0.1, 0.0));
  float n2 = snoise(p*2.3 - vec3(0.0, uTime*0.22, uTime*0.12)) * 0.32;
  float poke = smoothstep(1.6, 0.0, distance(normalize(p), normalize(uPoke))) * length(uPoke) * 0.12;
  vec3 disp = p + normal * ((n + n2) * uAmp + poke);
  vNoise = n;
  vec4 w = modelMatrix * vec4(disp, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const blobFrag = /* glsl */`
uniform float uTime; uniform vec3 uA;
varying vec3 vWorld; varying float vNoise;
void main(){
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 V = normalize(cameraPosition - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 2.4);
  vec3 L1 = normalize(vec3(0.5, 0.9, 0.6));
  vec3 L2 = normalize(vec3(-0.8, -0.3, 0.4));
  float spec = pow(max(dot(reflect(-L1, N), V), 0.0), 48.0) + 0.5 * pow(max(dot(reflect(-L2, N), V), 0.0), 24.0);
  vec3 irid = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + fres * 1.1 + vNoise * 0.35 + uTime * 0.04));
  vec3 core = mix(vec3(0.02, 0.015, 0.02), uA * 0.55, smoothstep(-0.4, 0.9, vNoise));
  vec3 col = core + max(dot(N, L1), 0.0) * 0.08 + spec * vec3(1.0, 0.92, 0.85) * 1.1;
  col += fres * mix(uA * 1.8, irid * 1.4, 0.4);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ptsVert = /* glsl */`
attribute float aScale; attribute vec3 aColor;
uniform float uTime; uniform float uSize; uniform float uSpeed;
varying vec3 vColor; varying float vFade;
void main(){
  vec3 p = position;
  p.y += sin(uTime * 0.25 + position.x * 0.6) * 0.25 * uSpeed;
  p.x += cos(uTime * 0.2 + position.z * 0.4) * 0.25 * uSpeed;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  gl_PointSize = uSize * aScale / max(d, 0.1);
  vFade = smoothstep(70.0, 6.0, d) * smoothstep(0.2, 1.6, d);
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}`;
const ptsFrag = /* glsl */`
varying vec3 vColor; varying float vFade;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c));
  a *= a;
  gl_FragColor = vec4(vColor * a * vFade, a * vFade);
}`;

const glowFrag = /* glsl */`
uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
void main(){
  vec2 c = vUv - 0.5; float r = length(c) * 2.0;
  float ang = atan(c.y, c.x);
  float swirl = 0.5 + 0.5 * sin(ang * 6.0 + r * 12.0 - uTime * 1.6);
  float a = smoothstep(1.0, 0.0, r) * (0.25 + 0.35 * swirl) * smoothstep(0.0, 0.35, r);
  a += smoothstep(0.35, 0.0, r) * 0.15;
  gl_FragColor = vec4(uColor * a, a);
}`;
const uvVert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

/* ----------------------------------------------------------- 3D scene */
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function init3D() {
  const canvas = $('#gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  } catch (e) { root.classList.add('no-webgl'); finishLoading(); return; }

  const lowPower = coarse || innerWidth < 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.setClearColor(0x07070a, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07070a, 0.03);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 0, 7);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(4, 6, 5); scene.add(key);

  const accent = new THREE.Color(ACCENT);
  const hot = (c, k) => new THREE.Color(c).multiplyScalar(k); // >1 colours feed the bloom

  const manager = new THREE.LoadingManager();
  const texLoader = new THREE.TextureLoader(manager);
  let loadedPct = 0;
  manager.onProgress = (_u, l, t) => { loadedPct = l / t; $('#loader-pct').textContent = Math.round(loadedPct * 100) + '%'; };
  manager.onLoad = () => { $('#loader-pct').textContent = '100%'; setTimeout(finishLoading, 250); };
  setTimeout(finishLoading, 7000);

  /* ---- hero blob + rings */
  const hero = new THREE.Group(); scene.add(hero);
  const blobU = { uTime: { value: 0 }, uAmp: { value: 0.3 }, uA: { value: accent.clone() }, uPoke: { value: new THREE.Vector3() } };
  const blob = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.55, lowPower ? 40 : 64),
    new THREE.ShaderMaterial({ uniforms: blobU, vertexShader: blobVert, fragmentShader: blobFrag })
  );
  hero.add(blob);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.012, 8, 240), new THREE.MeshBasicMaterial({ color: hot(ACCENT, 2.2), toneMapped: false }));
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.006, 8, 240), new THREE.MeshBasicMaterial({ color: hot('#ffffff', 1.1), toneMapped: false, transparent: true, opacity: 0.6 }));
  ringA.rotation.set(1.2, 0.2, 0); ringB.rotation.set(1.45, -0.4, 0.3);
  hero.add(ringA, ringB);
  const moons = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07 + i * 0.03, 24, 16), new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 1, roughness: 0.15 }));
    m.userData = { r: 2.45 + i * 0.25, s: 0.35 + i * 0.18, o: i * 2.1 };
    hero.add(m); moons.push(m);
  }

  /* ---- particles */
  const N = lowPower ? 3200 : 7500;
  const pos = new Float32Array(N * 3), sc = new Float32Array(N), col = new Float32Array(N * 3);
  const cw = new THREE.Color('#f5f4f0'), ca = accent.clone(), cv = new THREE.Color('#c4b5fd');
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 50;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 28;
    pos[i * 3 + 2] = 12 - Math.random() * 160;
    sc[i] = 0.4 + Math.pow(Math.random(), 3) * 2.6;
    const r = Math.random();
    const c = r < 0.72 ? cw : r < 0.92 ? ca : cv;
    col.set([c.r, c.g, c.b], i * 3);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aScale', new THREE.BufferAttribute(sc, 1));
  pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const ptsU = { uTime: { value: 0 }, uSize: { value: 26 * renderer.getPixelRatio() }, uSpeed: { value: reduced ? 0 : 1 } };
  const points = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: ptsU, vertexShader: ptsVert, fragmentShader: ptsFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false;
  scene.add(points);

  /* ---- about: shards around a wire icosahedron */
  const about = new THREE.Group(); about.position.set(-2, 0, -15); scene.add(about);
  const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.4, 1)), new THREE.LineBasicMaterial({ color: hot(ACCENT, 1.6), transparent: true, opacity: 0.55, toneMapped: false }));
  const gem = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 1, roughness: 0.08, flatShading: true }));
  about.add(wire, gem);
  const SH = 70;
  const shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 1, roughness: 0.2, flatShading: true }), SH);
  const shardData = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < SH; i++) {
    shardData.push({ r: 3 + Math.random() * 2.4, a: Math.random() * Math.PI * 2, y: (Math.random() - 0.5) * 4, s: 0.5 + Math.random() * 1.6, sp: 0.05 + Math.random() * 0.15 });
  }
  about.add(shards);

  /* ---- services: ring of crystals */
  const svcRing = new THREE.Group(); scene.add(svcRing);
  const RR = 3.2;
  const geos = [
    new THREE.IcosahedronGeometry(0.72, 0), new THREE.OctahedronGeometry(0.82, 0), new THREE.TorusKnotGeometry(0.42, 0.15, 140, 18),
    new THREE.DodecahedronGeometry(0.72, 0), new THREE.TorusGeometry(0.52, 0.2, 24, 72), new THREE.CapsuleGeometry(0.34, 0.7, 8, 24),
    new THREE.ConeGeometry(0.62, 1.15, 6, 1),
  ];
  const crystals = geos.map((g, i) => {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.95, roughness: 0.14, emissive: accent.clone(), emissiveIntensity: 0, flatShading: i !== 2 && i !== 4 && i !== 5 }));
    const a = (i / geos.length) * Math.PI * 2;
    m.position.set(Math.sin(a) * RR, 0, Math.cos(a) * RR);
    m.userData = { a, k: 0 };
    svcRing.add(m);
    return m;
  });
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(RR, 0.008, 8, 240), new THREE.MeshBasicMaterial({ color: hot(ACCENT, 1.4), toneMapped: false, transparent: true, opacity: 0.7 }));
  orbit.rotation.x = Math.PI / 2; svcRing.add(orbit);
  const svcLight = new THREE.PointLight(accent, 0, 9, 1.6); svcRing.add(svcLight);

  /* ---- work: gallery corridor */
  const gallery = new THREE.Group(); scene.add(gallery);
  const grid = new THREE.GridHelper(80, 80, 0x2a2a2a, 0x161616);
  grid.position.set(0, -2.4, -65); scene.add(grid);
  const CWd = 2.0, CHt = 3.2, CAR = CWd / CHt;
  const cards = WORK.map((w, i) => {
    const g = new THREE.Group();
    const ph = document.createElement('canvas'); ph.width = 256; ph.height = 410;
    const x = ph.getContext('2d'); const gr = x.createLinearGradient(0, 0, 256, 410);
    gr.addColorStop(0, w.a); gr.addColorStop(1, w.b); x.fillStyle = gr; x.fillRect(0, 0, 256, 410);
    const phTex = new THREE.CanvasTexture(ph); phTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: phTex, toneMapped: false, transparent: true });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(CWd, CHt), mat);
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(CWd + 0.08, CHt + 0.08), new THREE.MeshBasicMaterial({ color: hot(ACCENT, 2), toneMapped: false, transparent: true, opacity: 0.0 }));
    frame.position.z = -0.01;
    const label = new THREE.Mesh(new THREE.PlaneGeometry(CWd + 0.6, 0.42), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }));
    label.position.y = -CHt / 2 - 0.36;
    g.add(frame, face, label);
    g.userData = { i, face, frame, label, mat, hover: 0, w };
    face.userData.card = g;
    gallery.add(g);
    if (w.type === 'image') {
      texLoader.load(w.src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cover(t, t.image.width, t.image.height, CAR); mat.map = t; mat.needsUpdate = true; });
    } else {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'none'; v.src = w.src;
      g.userData.video = v;
      v.addEventListener('loadeddata', () => {
        const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
        cover(t, v.videoWidth, v.videoHeight, CAR); mat.map = t; mat.needsUpdate = true;
      }, { once: true });
    }
    return g;
  });
  const drawLabels = () => cards.forEach((g) => {
    const { w, i, label } = g.userData;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 168;
    const x = c.getContext('2d');
    x.fillStyle = ACCENT; x.font = '600 34px Archivo, Helvetica, sans-serif'; x.textAlign = 'center';
    x.fillText(String(i + 1).padStart(2, '0'), 512, 40);
    x.fillStyle = '#f5f4f0'; x.font = '500 54px Archivo, Helvetica, sans-serif';
    x.fillText(w.title, 512, 104);
    x.fillStyle = '#8a8a84'; x.font = '400 32px Archivo, Helvetica, sans-serif';
    x.fillText(w.tag, 512, 152);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    label.material.map = t; label.material.needsUpdate = true;
  });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(drawLabels);

  /* ---- voices: particle sphere */
  const SP = lowPower ? 1400 : 2600;
  const spPos = new Float32Array(SP * 3), spSc = new Float32Array(SP), spCol = new Float32Array(SP * 3);
  for (let i = 0; i < SP; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 3.4 * (0.96 + Math.random() * 0.08);
    const s = Math.sqrt(1 - u * u);
    spPos.set([Math.cos(th) * s * r, u * r, Math.sin(th) * s * r], i * 3);
    spSc[i] = 0.6 + Math.random() * 1.2;
    const c = Math.random() < 0.6 ? ca : cw; spCol.set([c.r, c.g, c.b], i * 3);
  }
  const spG = new THREE.BufferGeometry();
  spG.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spG.setAttribute('aScale', new THREE.BufferAttribute(spSc, 1));
  spG.setAttribute('aColor', new THREE.BufferAttribute(spCol, 3));
  const sphere = new THREE.Points(spG, new THREE.ShaderMaterial({ uniforms: { uTime: ptsU.uTime, uSize: { value: 34 * renderer.getPixelRatio() }, uSpeed: { value: 0 } }, vertexShader: ptsVert, fragmentShader: ptsFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sphere.position.set(0, 0, -104);
  scene.add(sphere);

  /* ---- contact: portal */
  const portal = new THREE.Group(); portal.position.set(0, 0, -132); scene.add(portal);
  const pr1 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.05, 16, 260), new THREE.MeshBasicMaterial({ color: hot(ACCENT, 2.2), toneMapped: false }));
  const pr2 = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.01, 8, 260), new THREE.MeshBasicMaterial({ color: hot('#ffffff', 1.4), toneMapped: false }));
  const pr3 = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.008, 8, 260), new THREE.MeshBasicMaterial({ color: hot('#ffc857', 1.6), toneMapped: false }));
  const glowU = { uColor: { value: hot(ACCENT, 0.75) }, uTime: ptsU.uTime };
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), new THREE.ShaderMaterial({ uniforms: glowU, vertexShader: uvVert, fragmentShader: glowFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  portal.add(disc, pr1, pr2, pr3);

  /* ---- post */
  let composer = null, bloom = null;
  const useBloom = !lowPower && !params.has('nobloom');
  if (useBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.62, 0.5, 0.86);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  /* ---- layout + camera keyframes */
  let keys = [];
  const L = { wide: true };
  function layout() {
    const w = innerWidth, h = innerHeight;
    L.wide = w / h > 1.05 && w > 760;
    camera.aspect = w / h;
    camera.fov = L.wide ? 45 : 60;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) { composer.setSize(w, h); bloom.setSize(w / 2, h / 2); }

    if (L.wide) { hero.position.set(2.3, 0, 0); hero.scale.setScalar(1); }
    else { hero.position.set(0, 2.05, -1); hero.scale.setScalar(0.66); }
    about.position.x = L.wide ? -2.6 : 0;
    about.position.y = L.wide ? 0 : 1.4;
    svcRing.position.set(L.wide ? 2.7 : 0, L.wide ? 0 : 1.9, -26);
    svcRing.scale.setScalar(L.wide ? 1 : 0.72);
    cards.forEach((g, i) => {
      const side = i % 2 ? 1 : -1;
      g.position.set(side * (L.wide ? 2.85 : 1.22), (i % 2 ? 0.25 : -0.15) + (L.wide ? 0 : 0.2), -41 - i * 5.6);
      g.rotation.y = -side * (L.wide ? 0.42 : 0.32);
      g.userData.base = L.wide ? 1 : 0.62;
      g.scale.setScalar(g.userData.base);
    });
    sphere.position.x = L.wide ? 3 : 0;
    sphere.scale.setScalar(L.wide ? 1 : 0.7);
    portal.scale.setScalar(L.wide ? 1 : 0.62);

    const wx = L.wide ? 1 : 0;
    const defs = [
      ['hero', 'start', [0, 0, 7], [0, 0, 0]],
      ['about', 'start', [-4.5 * wx - 0.4, 1, -3], [-1.4 * wx, L.wide ? 0 : 1, -15]],
      ['services', 'start', [0.3 * wx, 0.9, -17.4], [1.2 * wx, L.wide ? 0 : 1.2, -26]],
      ['services', 'end', [0.3 * wx, 0.9, -17.4], [1.2 * wx, L.wide ? 0 : 1.2, -26]],
      ['work', 'start', [0, 0.2, -33], [0, 0, -43]],
      ['work', 'end', [0, 0.2, -81], [0, 0, -91]],
      ['voices', 'start', [0, 0.5, -93], [1.2 * wx, 0, -104]],
      ['team', 'start', [0, -0.2, -110], [0, 0, -132]],
      ['contact', 'start', [0, 0, -121], [0, 0, -132]],
    ];
    const maxY = Math.max(0, document.documentElement.scrollHeight - h);
    keys = defs.map(([id, at, p, l]) => {
      const el = document.getElementById(id);
      const y = at === 'end' ? el.offsetTop + el.offsetHeight - h : el.offsetTop;
      return { id, y: Math.min(Math.max(0, y), maxY), pos: new THREE.Vector3(...p), look: new THREE.Vector3(...l) };
    });
  }
  const ease = (t) => t * t * (3 - 2 * t);
  function camAt(y, op, ol) {
    if (y <= keys[0].y) { op.copy(keys[0].pos); ol.copy(keys[0].look); return; }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (y <= b.y) {
        let t = (y - a.y) / Math.max(1, b.y - a.y);
        if (a.id !== b.id) t = ease(t);
        op.lerpVectors(a.pos, b.pos, t); ol.lerpVectors(a.look, b.look, t);
        return;
      }
    }
    const z = keys[keys.length - 1]; op.copy(z.pos); ol.copy(z.look);
  }

  /* ---- input */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const ndc = new THREE.Vector2(9, 9);
  addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    ndc.set(mouse.x, mouse.y);
  }, { passive: true });
  const ray = new THREE.Raycaster();
  let hovered = null;
  const inGallery = () => camera.position.z < -30 && camera.position.z > -89;
  addEventListener('click', (e) => {
    if (state.lightbox || !inGallery()) return;
    if (e.target.closest('a,button,input,textarea,#nav')) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(cards.map((c) => c.userData.face))[0];
    if (hit) openLightbox(hit.object.userData.card.userData.i);
  });

  layout();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); });
  addEventListener('load', layout);
  if (document.fonts) document.fonts.ready.then(layout);

  /* ---- loop */
  const tp = new THREE.Vector3(), tl = new THREE.Vector3();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  camAt(scrollY, camPos, camLook);
  let last = scrollY, vel = 0, t = 0, first = true;

  function frame(dtIn) {
    const dt = Math.min(dtIn, 0.05);
    t += reduced ? dt * 0.3 : dt;
    const y = scrollY;
    vel += (Math.min(Math.abs(y - last) / Math.max(dt, 1e-3), 4000) / 4000 - vel) * Math.min(1, dt * 4);
    last = y;
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 3);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 3);

    camAt(y, tp, tl);
    if (!coarse) { tp.x += mouse.sx * 0.35; tp.y += mouse.sy * 0.22; }
    const k = first ? 1 : 1 - Math.exp(-dt * (reduced ? 14 : 4.5));
    first = false;
    camPos.lerp(tp, k); camLook.lerp(tl, k);
    camera.position.copy(camPos); camera.lookAt(camLook);

    // hero
    blobU.uTime.value = t;
    blobU.uAmp.value = 0.28 + vel * 0.35;
    blobU.uPoke.value.set(mouse.sx * 1.6, mouse.sy * 1.6, 1.2);
    blob.rotation.y = t * 0.12 + mouse.sx * 0.5;
    blob.rotation.x = -mouse.sy * 0.35;
    ringA.rotation.z = t * 0.25; ringB.rotation.z = -t * 0.18; ringB.rotation.x = 1.45 + Math.sin(t * 0.3) * 0.1;
    moons.forEach((m) => { const { r, s, o } = m.userData; const a = t * s + o; m.position.set(Math.cos(a) * r, Math.sin(a * 0.7) * 0.6, Math.sin(a) * r); });

    ptsU.uTime.value = t;
    ptsU.uSpeed.value = reduced ? 0 : 1 + vel * 2;

    // about
    wire.rotation.y = t * 0.12; wire.rotation.x = t * 0.07;
    gem.rotation.y = -t * 0.2; gem.rotation.z = t * 0.1;
    for (let i = 0; i < SH; i++) {
      const d = shardData[i]; const a = d.a + t * d.sp;
      dummy.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * 0.5 + i) * 0.2, Math.sin(a) * d.r);
      dummy.rotation.set(t * d.sp * 4 + i, t * d.sp * 3, 0); dummy.scale.setScalar(d.s);
      dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;

    // services
    const target = -crystals[state.svc].userData.a;
    let diff = target - svcRing.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    svcRing.rotation.y += diff * Math.min(1, dt * 3.5);
    crystals.forEach((m, i) => {
      const on = i === state.svc ? 1 : 0;
      m.userData.k += (on - m.userData.k) * Math.min(1, dt * 5);
      const kk = m.userData.k;
      m.material.emissiveIntensity = kk * 0.9;
      m.scale.setScalar(0.85 + kk * 0.5);
      m.rotation.y = t * (0.3 + i * 0.04) + kk * t * 0.6;
      m.rotation.x = t * 0.2 + i;
      m.position.y = Math.sin(t * 0.8 + i) * 0.12 + kk * 0.15;
    });
    const act = crystals[state.svc];
    svcLight.position.copy(act.position).multiplyScalar(1.15);
    svcLight.intensity = 6;

    // gallery
    let hit = null;
    if (inGallery() && !coarse && !state.lightbox) {
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(cards.map((c) => c.userData.face))[0];
      hit = h ? h.object.userData.card : null;
    }
    if (hit !== hovered) { hovered = hit; document.body.style.cursor = hit ? 'pointer' : ''; }
    cards.forEach((g) => {
      const u = g.userData;
      u.hover += ((g === hovered ? 1 : 0) - u.hover) * Math.min(1, dt * 8);
      g.scale.setScalar(u.base * (1 + u.hover * 0.06));
      const ahead = camera.position.z - g.position.z; // >0 while the card is in front
      const vis = THREE.MathUtils.smoothstep(ahead, 3.0, 6.5);
      u.mat.opacity = vis; u.label.material.opacity = vis; g.visible = vis > 0.01;
      u.frame.material.opacity = (0.12 + u.hover * 0.8) * vis;
      u.face.position.y = u.frame.position.y = Math.sin(t * 0.7 + u.i) * 0.05;
      if (u.video) {
        const near = Math.abs(camera.position.z - g.position.z) < 16;
        if (near && u.video.paused && !u.playing) { u.playing = true; u.video.preload = 'auto'; u.video.play().catch(() => { u.playing = false; }); }
        else if (!near && u.playing) { u.playing = false; u.video.pause(); }
      }
    });

    // voices + portal
    sphere.rotation.y = t * 0.08; sphere.rotation.x = Math.sin(t * 0.1) * 0.2;
    pr1.rotation.z = t * 0.2; pr2.rotation.z = -t * 0.12; pr3.rotation.z = t * 0.32;
    pr2.rotation.x = Math.sin(t * 0.4) * 0.15; pr3.rotation.y = Math.cos(t * 0.3) * 0.2;
    portal.position.y = Math.sin(t * 0.5) * 0.08;

    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  let lastT = performance.now();
  const loop = () => { const n = performance.now(); frame((n - lastT) / 1000); lastT = n; };
  if (!params.has('noloop')) renderer.setAnimationLoop(loop);
  // test hook: render a few deterministic frames with the loop stopped (?noloop)
  window.__kjs = { step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt); }, layout, ready: () => root.classList.contains('ready') };
  frame(1 / 60);
  if (WORK.every((w) => w.type !== 'image')) finishLoading();
}

function cover(tex, iw, ih, pa) {
  const ia = iw / ih;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (ia > pa) { tex.repeat.set(pa / ia, 1); tex.offset.set((1 - pa / ia) / 2, 0); }
  else { tex.repeat.set(1, ia / pa); tex.offset.set(0, (1 - ia / pa) / 2); }
}

/* ---------------------------------------------------------------- boot */
initUI();
if (webglOK()) init3D();
else { root.classList.add('no-webgl'); finishLoading(); }
