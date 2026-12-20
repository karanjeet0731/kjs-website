/*
 * KJS Creative — 3D experience (preview), minimal version.
 * Source file. The page loads the bundled /3d/app.js.
 * Rebuild after editing:
 *   npx esbuild 3d/src/main.js --bundle --minify --format=esm --outfile=3d/app.js
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const ACCENT = '#fa3b21';

const SERVICES = [
  { t: 'AI Creative Production', d: 'AI product visuals, campaign concepts, social ads and short-form videos shaped by brand-led creative direction.' },
  { t: 'Branding & Identity', d: 'Logos, brand systems, visual language and guidelines that give your brand a distinct identity.' },
  { t: 'Social Media & Creatives', d: 'Posts, carousels, campaign creatives and ad designs created for clear, consistent brand communication.' },
  { t: 'UI/UX Design', d: 'Web and mobile interfaces, user flows and prototypes designed around how people actually use them.' },
  { t: 'Shopify & WordPress', d: 'Fast, scalable, conversion-focused websites built to turn visitors into customers.' },
  { t: 'E-commerce Management', d: 'Marketplace strategy, listing improvements and store support across e-commerce platforms.' },
  { t: 'Ads & Performance Marketing', d: 'Paid campaigns across Meta and Google, supported by clear tracking and creative testing.' },
];
// one colour per service — taken from the main site's spark palette
const SVC_COLORS = ['#fa3b21', '#ffc857', '#ff9fba', '#c4b5fd', '#7dd3fc', '#a5e6c8', '#ff765c'];

const WORK = [
  { title: 'AI Creative Production', tag: 'AI product visuals', src: '/No-Drama-llama.jpg', type: 'image', a: '#3b2f4a', b: '#d9a07a' },
  { title: 'Brand Identity', tag: 'Logo & visual systems', src: '/1.jpg', type: 'image', a: '#e6dfd0', b: '#a99a7c' },
  { title: 'AI Video Reel 01', tag: 'AI video', src: '/Final-5.mp4', type: 'video', a: '#0d0d0d', b: '#2a3a7a' },
  { title: 'UI/UX Design', tag: 'Website & app interfaces', src: '/1.png', type: 'image', a: '#2b2f3a', b: '#7f8aa3' },
  { title: 'Social Media & Creatives', tag: 'Campaign & ad creatives', src: '/2.png', type: 'image', a: '#3a1a10', b: '#e0452a' },
  { title: 'AI Video Reel 02', tag: 'AI video', src: '/Comp_1_1.mp4', type: 'video', a: '#0d0d0d', b: '#6a2a5a' },
  { title: 'Motion & AI Video', tag: 'Reels & motion', src: '/3.png', type: 'image', a: '#0d0d0d', b: '#7a2a18' },
  { title: 'AI Video Reel 03', tag: 'AI video', src: '/final.mp4', type: 'video', a: '#0d0d0d', b: '#1d3557' },
];

const state = { svc: 0, lightbox: false };

/* ------------------------------------------------------------------ UI */
function initUI() {
  const dots = $('#svc-dots');
  SERVICES.forEach(() => dots.appendChild(document.createElement('i')));
  setService(0, true);

  const grid = $('#work-fallback');
  WORK.forEach((w, i) => {
    const a = document.createElement('button');
    a.type = 'button'; a.className = 'wf-item';
    a.innerHTML = w.type === 'video'
      ? `<video src="${w.src}" muted loop playsinline preload="metadata"></video><b>${w.title}</b>`
      : `<img src="${w.src}" alt="${w.title}" loading="lazy"><b>${w.title}</b>`;
    a.addEventListener('click', () => openLightbox(i));
    grid.appendChild(a);
  });
  setWorkCaption(0);

  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.2 });
  $$('[data-reveal]').forEach((el) => io.observe(el));

  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLightbox(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

  const onScroll = () => {
    const sv = $('#services');
    const p = (scrollY - sv.offsetTop) / Math.max(1, sv.offsetHeight - innerHeight);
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
  panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap');
  panel.style.setProperty('--c', SVC_COLORS[i]);
  $('#svc-no').textContent = String(i + 1).padStart(2, '0');
  $('#svc-title').textContent = s.t;
  $('#svc-desc').textContent = s.d;
  $$('#svc-dots i').forEach((d, j) => d.classList.toggle('on', j === i));
}

function setWorkCaption(i) {
  const w = WORK[Math.max(0, Math.min(WORK.length - 1, i))];
  const c = $('#work-cap');
  c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap');
  $('#wc-no').textContent = `${String(i + 1).padStart(2, '0')} / ${String(WORK.length).padStart(2, '0')}`;
  $('#wc-title').textContent = w.title;
  $('#wc-tag').textContent = w.tag;
}

function openLightbox(i) {
  const w = WORK[i];
  $('#lb-media').innerHTML = w.type === 'video'
    ? `<video src="${w.src}" controls autoplay loop playsinline></video>`
    : `<img src="${w.src}" alt="${w.title}">`;
  $('#lb-title').textContent = w.title;
  $('#lightbox').classList.add('open');
  state.lightbox = true;
}
function closeLightbox() {
  if (!state.lightbox) return;
  $('#lightbox').classList.remove('open');
  $('#lb-media').innerHTML = '';
  state.lightbox = false;
}

function finishLoading() { root.classList.add('ready'); }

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
uniform float uTime; uniform float uAmp; uniform float uFreq; uniform vec3 uPoke;
varying vec3 vWorld; varying float vNoise;
${NOISE}
void main(){
  vec3 p = position;
  float n = snoise(p * uFreq + vec3(uTime * 0.14, uTime * 0.09, 0.0));
  float n2 = snoise(p * uFreq * 2.4 - vec3(0.0, uTime * 0.2, uTime * 0.1)) * 0.28;
  float poke = smoothstep(1.6, 0.0, distance(normalize(p), normalize(uPoke))) * length(uPoke) * 0.1;
  vec3 disp = p + normal * ((n + n2) * uAmp + poke);
  vNoise = n;
  vec4 w = modelMatrix * vec4(disp, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const blobFrag = /* glsl */`
uniform float uTime; uniform vec3 uA; uniform float uFade;
varying vec3 vWorld; varying float vNoise;
void main(){
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 V = normalize(cameraPosition - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  vec3 L = normalize(vec3(0.5, 0.9, 0.6));
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 60.0);
  vec3 irid = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + fres * 0.9 + vNoise * 0.25 + uTime * 0.03));
  vec3 core = mix(vec3(0.012), uA * 0.32, smoothstep(-0.3, 1.0, vNoise));
  vec3 col = core + spec * 0.85 + fres * mix(uA * 1.5, irid, 0.22);
  gl_FragColor = vec4(col * uFade, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ptsVert = /* glsl */`
attribute float aScale;
uniform float uTime; uniform float uSize;
varying float vA;
void main(){
  vec3 p = position;
  p.y += sin(uTime * 0.15 + position.x) * 0.15;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * aScale / max(-mv.z, 0.1);
  vA = smoothstep(40.0, 4.0, -mv.z) * 0.55;
  gl_Position = projectionMatrix * mv;
}`;
const ptsFrag = /* glsl */`
varying float vA;
void main(){
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vec3(0.96, 0.95, 0.94) * a * vA, a * vA);
}`;

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function init3D() {
  const canvas = $('#gl');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' }); }
  catch (e) { root.classList.add('no-webgl'); finishLoading(); return; }

  const lowPower = coarse || innerWidth < 820;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.setClearColor(0x060607, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x060607, 9, 22);
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 7);

  const manager = new THREE.LoadingManager();
  const texLoader = new THREE.TextureLoader(manager);
  manager.onProgress = (_u, l, t) => { $('#loader-pct').textContent = Math.round((l / t) * 100) + '%'; };
  manager.onLoad = () => setTimeout(finishLoading, 200);
  setTimeout(finishLoading, 6000);

  /* ---- the one object */
  const holder = new THREE.Group(); scene.add(holder);
  const blobU = {
    uTime: { value: 0 }, uAmp: { value: 0.26 }, uFreq: { value: 0.85 }, uFade: { value: 1 },
    uA: { value: new THREE.Color(ACCENT) }, uPoke: { value: new THREE.Vector3() },
  };
  const blob = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.5, lowPower ? 40 : 64),
    new THREE.ShaderMaterial({ uniforms: blobU, vertexShader: blobVert, fragmentShader: blobFrag })
  );
  holder.add(blob);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.006, 6, 220), new THREE.MeshBasicMaterial({ color: new THREE.Color(ACCENT).multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.55 }));
  ring.rotation.set(1.25, 0.15, 0);
  holder.add(ring);

  /* ---- quiet dust */
  const N = lowPower ? 450 : 900;
  const pos = new Float32Array(N * 3), sc = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([(Math.random() - 0.5) * 30, (Math.random() - 0.5) * 18, -Math.random() * 22 + 4], i * 3);
    sc[i] = 0.4 + Math.random() * 0.9;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aScale', new THREE.BufferAttribute(sc, 1));
  const ptsU = { uTime: { value: 0 }, uSize: { value: 14 * renderer.getPixelRatio() } };
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: ptsU, vertexShader: ptsVert, fragmentShader: ptsFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  /* ---- work: one curved row of cards */
  const gallery = new THREE.Group(); scene.add(gallery);
  const R = 9, STEP = 0.27, CW = 2.0, CH = 3.2, CAR = CW / CH;
  const cards = WORK.map((w, i) => {
    const ph = document.createElement('canvas'); ph.width = 64; ph.height = 102;
    const x = ph.getContext('2d'); const gr = x.createLinearGradient(0, 0, 64, 102);
    gr.addColorStop(0, w.a); gr.addColorStop(1, w.b); x.fillStyle = gr; x.fillRect(0, 0, 64, 102);
    const phTex = new THREE.CanvasTexture(ph); phTex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: phTex, toneMapped: false, transparent: true, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), mat);
    m.userData = { i, mat, w, hover: 0 };
    gallery.add(m);
    if (w.type === 'image') {
      texLoader.load(w.src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cover(t, t.image.width, t.image.height, CAR); mat.map = t; mat.needsUpdate = true; });
    } else {
      const v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'none'; v.src = w.src;
      m.userData.video = v;
      v.addEventListener('loadeddata', () => {
        const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
        cover(t, v.videoWidth, v.videoHeight, CAR); mat.map = t; mat.needsUpdate = true;
      }, { once: true });
    }
    return m;
  });

  /* ---- post: gentle glow, desktop only */
  let composer = null, bloom = null;
  if (!lowPower && !params.has('nobloom')) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.45, 0.6, 0.9);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  /* ---- where the object sits in each section */
  let keys = [];
  const L = { wide: true };
  const wk = { start: 0, end: 1 };
  function layout() {
    const w = innerWidth, h = innerHeight;
    L.wide = w / h > 1.05 && w > 760;
    camera.aspect = w / h; camera.fov = L.wide ? 42 : 58; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) { composer.setSize(w, h); bloom.setSize(w / 2, h / 2); }
    const W = L.wide;
    // [section, at, position, scale]
    const defs = [
      ['hero', 'start', W ? [2.3, 0, 0] : [0, 1.55, 0], W ? 1 : 0.62],
      ['about', 'start', W ? [-2.6, 0, -0.5] : [0, 2.2, -1], W ? 0.8 : 0.45],
      ['services', 'start', W ? [2.4, 0, 0] : [0, 1.75, 0], W ? 0.9 : 0.55],
      ['services', 'end', W ? [2.4, 0, 0] : [0, 1.75, 0], W ? 0.9 : 0.55],
      ['work', 'start', [0, 0, -14], 0.6, 0.4],
      ['work', 'end', [0, 0, -14], 0.6, 0.4],
      ['voices', 'start', W ? [3.2, 0.2, -1] : [0, 2.4, -2], W ? 0.6 : 0.4],
      ['team', 'start', [0, -6, -4], 0.5],
      ['contact', 'start', [0, -0.2, -3], W ? 1.25 : 0.85, 0.32],
    ];
    const maxY = Math.max(0, document.documentElement.scrollHeight - h);
    keys = defs.map(([id, at, p, s, f = 1]) => {
      const el = document.getElementById(id);
      const y = at === 'end' ? el.offsetTop + el.offsetHeight - h : el.offsetTop;
      return { id, y: Math.min(Math.max(0, y), maxY), p: new THREE.Vector3(...p), s, f };
    });
    const we = $('#work');
    wk.start = we.offsetTop; wk.end = we.offsetTop + we.offsetHeight - h; wk.h = h;
  }
  const ease = (t) => t * t * (3 - 2 * t);
  const fadeOut = { v: 1 };
  function objAt(y, op) {
    if (y <= keys[0].y) { op.copy(keys[0].p); fadeOut.v = keys[0].f; return keys[0].s; }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (y <= b.y) {
        const t = ease((y - a.y) / Math.max(1, b.y - a.y));
        op.lerpVectors(a.p, b.p, t); fadeOut.v = a.f + (b.f - a.f) * t;
        return a.s + (b.s - a.s) * t;
      }
    }
    const z = keys[keys.length - 1]; op.copy(z.p); fadeOut.v = z.f; return z.s;
  }

  /* ---- input */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const ndc = new THREE.Vector2(9, 9);
  addEventListener('pointermove', (e) => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1; ndc.set(mouse.x, mouse.y); }, { passive: true });
  const ray = new THREE.Raycaster();
  let galleryOn = 0, hovered = null, current = -1;
  addEventListener('click', (e) => {
    if (state.lightbox || galleryOn < 0.5) return;
    if (e.target.closest('a,button,input,textarea,#nav')) return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(cards)[0];
    if (hit) openLightbox(hit.object.userData.i);
  });

  layout();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); });
  addEventListener('load', layout);
  if (document.fonts) document.fonts.ready.then(layout);

  /* ---- loop */
  const tp = new THREE.Vector3(), cur = new THREE.Vector3();
  let curS = objAt(scrollY, cur), t = 0, first = true, gRot = 0;
  const colA = new THREE.Color(), colT = new THREE.Color();

  function frame(dtIn) {
    const dt = Math.min(dtIn, 0.05);
    t += reduced ? dt * 0.3 : dt;
    const y = scrollY;
    const k = first ? 1 : 1 - Math.exp(-dt * 4);
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 3);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 3);

    const ts = objAt(y, tp);
    cur.lerp(tp, k); curS += (ts - curS) * k;
    holder.position.copy(cur); holder.scale.setScalar(curS);

    // services: each service gets its own colour and shape
    const inSvc = y >= keys[2].y - wk.h * 0.5 && y <= keys[3].y + wk.h * 0.3;
    colT.set(inSvc ? SVC_COLORS[state.svc] : ACCENT);
    colA.copy(blobU.uA.value).lerp(colT, Math.min(1, dt * 3));
    blobU.uA.value.copy(colA);
    ring.material.color.copy(colA).multiplyScalar(1.4);
    const fT = inSvc ? 0.7 + state.svc * 0.12 : 0.85;
    blobU.uFreq.value += (fT - blobU.uFreq.value) * Math.min(1, dt * 2);

    blobU.uTime.value = t;
    blobU.uPoke.value.set(mouse.sx * 1.5, mouse.sy * 1.5, 1.2);
    blob.rotation.y = t * 0.1 + mouse.sx * 0.4;
    blob.rotation.x = -mouse.sy * 0.3;
    ring.rotation.z = t * 0.15;

    if (!coarse) { camera.position.x = mouse.sx * 0.25; camera.position.y = mouse.sy * 0.15; }
    camera.lookAt(0, 0, 0);
    ptsU.uTime.value = t;
    dust.position.y = (y / Math.max(1, wk.h)) * 0.35;

    // gallery: fades in for the work section, scroll turns the row
    const fin = THREE.MathUtils.smoothstep(y, wk.start - wk.h * 0.6, wk.start);
    const fout = 1 - THREE.MathUtils.smoothstep(y, wk.end, wk.end + wk.h * 0.6);
    const gTarget = Math.min(fin, fout);
    galleryOn += (gTarget - galleryOn) * k;
    gallery.visible = galleryOn > 0.01;
    const prog = THREE.MathUtils.clamp((y - wk.start) / Math.max(1, wk.end - wk.start), 0, 1);
    const rT = prog * (cards.length - 1);
    gRot += (rT - gRot) * k;
    gallery.position.y = (1 - galleryOn) * -1.2;

    let hit = null;
    if (gallery.visible && !coarse && !state.lightbox) {
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(cards)[0]; hit = h ? h.object : null;
    }
    if (hit !== hovered) { hovered = hit; document.body.style.cursor = hit ? 'pointer' : ''; }

    const near = Math.round(gRot);
    if (near !== current && galleryOn > 0.3) { current = near; setWorkCaption(near); }
    cards.forEach((m, i) => {
      const u = m.userData;
      const a = (i - gRot) * STEP;
      m.position.set(Math.sin(a) * R, 0, 7 - Math.cos(a) * R);
      m.rotation.y = -a;
      u.hover += ((m === hovered ? 1 : 0) - u.hover) * Math.min(1, dt * 8);
      const focus = 1 - Math.min(1, Math.abs(a) / (STEP * 2.6));
      m.scale.setScalar((L.wide ? 1 : 1.08) * (0.86 + focus * 0.14 + u.hover * 0.04));
      u.mat.opacity = galleryOn * (0.25 + focus * 0.75);
      if (u.video) {
        const play = galleryOn > 0.2 && Math.abs(a) < STEP * 1.6;
        if (play && !u.playing) { u.playing = true; u.video.preload = 'auto'; u.video.play().catch(() => { u.playing = false; }); }
        else if (!play && u.playing) { u.playing = false; u.video.pause(); }
      }
    });
    blobU.uFade.value += (fadeOut.v - blobU.uFade.value) * k;
    ring.material.opacity = 0.55 * blobU.uFade.value;

    if (composer) composer.render(); else renderer.render(scene, camera);
    first = false;
  }

  let lastT = performance.now();
  const loop = () => { const n = performance.now(); frame((n - lastT) / 1000); lastT = n; };
  if (!params.has('noloop')) renderer.setAnimationLoop(loop);
  window.__kjs = { step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) frame(dt); }, layout, ready: () => root.classList.contains('ready') };
  frame(1 / 60);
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
