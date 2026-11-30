import * as THREE from 'three';

(() => {
  'use strict';

  const canvas = document.getElementById('world-canvas');
  if (!canvas) return;

  const world = canvas.parentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = () => window.innerWidth < 768;
  const isDarkTheme = () => document.documentElement.dataset.theme !== 'light';

  // Signature dual-tone palettes per project: [DarkA, DarkB, LightA, LightB]
  const PROJECT_PALETTES = [
    [0x2df2d6, 0xff5a26, 0x0b5ed7, 0xd63e14], // 0: PairPad
    [0x3b82f6, 0x2df2d6, 0x1d4ed8, 0x0f766e], // 1: ShadowCast
    [0x10b981, 0xf59e0b, 0x047857, 0xb45309], // 2: RuralShield AI
    [0xa855f7, 0x2df2d6, 0x6d28d9, 0x0e7490], // 3: VibeBridge
    [0x14b8a6, 0xfb923c, 0x0f766e, 0xc2410c], // 4: Zentra
    [0xf43f5e, 0x6366f1, 0xbe123c, 0x4338ca], // 5: Argus
    [0xff2a85, 0x00f0ff, 0xbe185d, 0x0369a1], // 6: VeloSphere
    [0xff5a26, 0xfacc15, 0xc2410c, 0xa16207], // 7: HazardLens
    [0x22c55e, 0x06b6d4, 0x15803d, 0x0e7490], // 8: Recon Suite
  ];
  let activeProjectIndex = 0;

  // Deterministic pseudo-random helper for clean, repeatable architectural geometry
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry32(20261130);

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const smoothstep = (e0, e1, x) => {
    const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const easeOutBack = (t) => {
    const c1 = 1.35;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  // --- 1. LENIS + GSAP SCROLLTRIGGER SETUP ---
  let lenis = null;
  let scrollVelocity = 0;
  let smoothVelocity = 0;

  const hasGSAP = typeof window.gsap !== 'undefined';
  const hasScrollTrigger = typeof window.ScrollTrigger !== 'undefined';
  if (hasGSAP && hasScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }

  if (typeof window.Lenis !== 'undefined' && !reducedMotion.matches) {
    lenis = new window.Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.35,
    });
    window.__lenis = lenis;
    lenis.on('scroll', (e) => {
      scrollVelocity = e.velocity || 0;
      if (hasScrollTrigger) window.ScrollTrigger.update();
    });
  }

  // --- 2. THREE.JS RENDERER, SCENE, CAMERA ---
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    console.warn('WebGL unavailable:', err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isDarkTheme() ? 1.15 : 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const darkBg = new THREE.Color(0x05070c);
  const lightBg = new THREE.Color(0xf4efe6);
  scene.background = isDarkTheme() ? darkBg.clone() : lightBg.clone();
  scene.fog = new THREE.FogExp2(scene.background.getHex(), isDarkTheme() ? 0.02 : 0.014);

  const camera = new THREE.PerspectiveCamera(
    48,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    240
  );
  camera.position.set(0.8, 3.6, 15.5);

  const initPal = PROJECT_PALETTES[0];
  const sharedUniforms = {
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uBuild: { value: 0.06 },
    uLightMode: { value: isDarkTheme() ? 0.0 : 1.0 },
    uAccentA: { value: new THREE.Color(isDarkTheme() ? initPal[0] : initPal[2]) },
    uAccentB: { value: new THREE.Color(isDarkTheme() ? initPal[1] : initPal[3]) },
  };

  // --- 3. ARCHITECTURAL LIGHTING RIG (DUAL DARK/LIGHT STUDIO) ---
  const hemiLight = new THREE.HemisphereLight(
    isDarkTheme() ? 0x6ba6ff : 0xffffff,
    isDarkTheme() ? 0x0b101d : 0xd8cfc0,
    isDarkTheme() ? 0.65 : 1.25
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(isDarkTheme() ? 0xdbeafe : 0xfff8ee, isDarkTheme() ? 1.35 : 1.75);
  sunLight.position.set(16, 26, 18);
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(isDarkTheme() ? initPal[0] : initPal[2], isDarkTheme() ? 0.9 : 0.65);
  fillLight.position.set(-18, 12, -10);
  scene.add(fillLight);

  const accentPoint = new THREE.PointLight(isDarkTheme() ? initPal[1] : initPal[3], 34, 42);
  accentPoint.position.set(4, 9, 6);
  scene.add(accentPoint);

  // --- 4. ARCHITECTURAL MATERIALS (THEME-REACTIVE) ---
  const concreteMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? 0x111927 : 0xeae4d8,
    metalness: isDarkTheme() ? 0.45 : 0.08,
    roughness: isDarkTheme() ? 0.42 : 0.68,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? 0x243248 : 0x334155,
    metalness: 0.78,
    roughness: 0.28,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: isDarkTheme() ? 0x0b1b2e : 0x1e40af,
    emissive: new THREE.Color(isDarkTheme() ? initPal[0] : initPal[2]),
    emissiveIntensity: isDarkTheme() ? 0.28 : 0.08,
    metalness: 0.25,
    roughness: 0.14,
    transparent: true,
    opacity: isDarkTheme() ? 0.76 : 0.56,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? initPal[0] : initPal[2],
    emissive: new THREE.Color(isDarkTheme() ? initPal[0] : initPal[2]),
    emissiveIntensity: isDarkTheme() ? 1.15 : 0.35,
    metalness: 0.4,
    roughness: 0.25,
  });

  const beaconMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? initPal[1] : initPal[3],
    emissive: new THREE.Color(isDarkTheme() ? initPal[1] : initPal[3]),
    emissiveIntensity: isDarkTheme() ? 1.6 : 0.55,
    metalness: 0.2,
    roughness: 0.2,
  });

  const cityMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? 0x0d1522 : 0xdfd8ca,
    metalness: isDarkTheme() ? 0.38 : 0.06,
    roughness: isDarkTheme() ? 0.5 : 0.74,
  });

  const blueprintLineMat = new THREE.LineBasicMaterial({
    color: isDarkTheme() ? initPal[0] : initPal[2],
    transparent: true,
    opacity: isDarkTheme() ? 0.34 : 0.28,
  });

  // --- 5. PROCEDURAL 3D ARCHITECTURAL BUILDING DEVELOPMENT ---
  // Root architectural site positioned cleanly on the right in hero, orbiting as user scrolls
  const siteGroup = new THREE.Group();
  siteGroup.position.set(isMobile() ? 0 : 3.2, -3.4, 0);
  scene.add(siteGroup);

  const dummy = new THREE.Object3D();

  // 5A. Minimal Architectural Foundation Plinth & Blueprint Survey Grid (Visible on Page 1!)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 5.6), concreteMat);
  plinth.position.y = 0.19;
  siteGroup.add(plinth);

  const plinthTrim = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(5.85, 0.42, 5.85)),
    blueprintLineMat
  );
  plinthTrim.position.y = 0.21;
  siteGroup.add(plinthTrim);

  // Subtle architectural survey rings around foundation
  const surveyRing = new THREE.Mesh(
    new THREE.RingGeometry(3.9, 4.02, 64),
    new THREE.MeshBasicMaterial({
      color: isDarkTheme() ? initPal[0] : initPal[2],
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    })
  );
  surveyRing.rotation.x = -Math.PI / 2;
  surveyRing.position.y = 0.04;
  siteGroup.add(surveyRing);

  // 5B. Central Structural Core Shaft (Extrudes continuously upward with scroll)
  const MAX_FLOORS = 22;
  const FLOOR_H = 0.46;
  const TOWER_H = MAX_FLOORS * FLOOR_H; // ~10.12 units tall

  const coreShaft = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1, 1.45), concreteMat);
  coreShaft.position.y = 0.38;
  siteGroup.add(coreShaft);

  // Blueprint ghost outline of the tower (fades in gently early, gives architectural drafting feel)
  const ghostWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(3.75, TOWER_H, 3.75)),
    new THREE.LineBasicMaterial({
      color: isDarkTheme() ? initPal[0] : initPal[2],
      transparent: true,
      opacity: 0.16,
    })
  );
  ghostWire.position.y = 0.38 + TOWER_H * 0.5;
  siteGroup.add(ghostWire);

  // 5C. 16 Perimeter Structural Steel Columns (Rise ahead of the floor slabs)
  const columnCoords = [];
  const colPositions = [-1.75, -0.62, 0.62, 1.75];
  for (const cx of colPositions) {
    for (const cz of colPositions) {
      if (Math.abs(cx) > 1.0 || Math.abs(cz) > 1.0) {
        columnCoords.push({
          x: cx,
          z: cz,
          delay: (Math.abs(cx) + Math.abs(cz)) * 0.018,
          isCorner: Math.abs(cx) > 1.0 && Math.abs(cz) > 1.0,
        });
      }
    }
  }
  const colMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.11, 1, 0.11),
    steelMat,
    columnCoords.length
  );
  siteGroup.add(colMesh);

  // 5D. 22 Cantilevered Architectural Floor Slabs + Glowing Edge Trim Bands
  const slabMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.11, 1), concreteMat, MAX_FLOORS);
  const slabTrimMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.032, 1), trimMat, MAX_FLOORS);
  const floorMeta = [];
  for (let i = 0; i < MAX_FLOORS; i++) {
    // Architectural setback tapering as the skyscraper climbs higher
    const tier = i < 8 ? 0 : i < 15 ? 1 : 2;
    const baseW = tier === 0 ? 3.85 : tier === 1 ? 3.25 : 2.55;
    const baseD = tier === 0 ? 3.85 : tier === 1 ? 3.15 : 2.55;
    // Slight architectural cantilever rhythm every 4th floor
    const cantilever = i % 4 === 0 && i > 0 ? 0.35 : 0.0;
    floorMeta.push({
      index: i,
      y: 0.44 + i * FLOOR_H,
      w: baseW + cantilever,
      d: baseD + (i % 4 === 2 ? 0.25 : 0),
      startP: 0.04 + (i / MAX_FLOORS) * 0.68,
      endP: 0.14 + (i / MAX_FLOORS) * 0.68,
      twist: tier === 2 ? 0.12 : 0,
    });
  }
  siteGroup.add(slabMesh);
  siteGroup.add(slabTrimMesh);

  // 5E. Architectural Glass Curtain-Wall Facade Modules (Materialize floor-by-floor behind slabs)
  const facadeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, FLOOR_H - 0.11, 1), glassMat, MAX_FLOORS);
  siteGroup.add(facadeMesh);

  // 5F. 4 Flanking Mid-Rise Architectural Wings + Illuminated Skybridges
  const wingConfigs = [
    { x: -3.55, z: 0.65, w: 1.95, d: 2.2, maxH: 5.4, startP: 0.24, endP: 0.64, bridgeY: 2.9, bx: -2.25, bz: 0.65, bw: 1.3, bd: 0.55 },
    { x: 3.55, z: -0.55, w: 2.1, d: 1.95, maxH: 6.2, startP: 0.30, endP: 0.70, bridgeY: 3.8, bx: 2.25, bz: -0.55, bw: 1.3, bd: 0.55 },
    { x: 0.55, z: -3.55, w: 2.2, d: 1.85, maxH: 4.9, startP: 0.36, endP: 0.74, bridgeY: 2.5, bx: 0.55, bz: -2.25, bw: 0.55, bd: 1.3 },
    { x: -0.65, z: 3.45, w: 1.8, d: 1.7, maxH: 4.1, startP: 0.42, endP: 0.78, bridgeY: 2.1, bx: -0.65, bz: 2.2, bw: 0.55, bd: 1.2 },
  ];
  const wingMeshes = wingConfigs.map((cfg) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, 1, cfg.d), concreteMat);
    const skin = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.94, 1, cfg.d * 0.94), glassMat);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 1.04, 0.08, cfg.d * 1.04), trimMat);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(cfg.bw, 0.28, cfg.bd), glassMat);
    const bridgeRail = new THREE.Mesh(new THREE.BoxGeometry(cfg.bw, 0.05, cfg.bd * 1.15), trimMat);
    g.add(body, skin, cap);
    g.position.set(cfg.x, 0.38, cfg.z);
    siteGroup.add(g);

    bridge.position.set(cfg.bx, cfg.bridgeY, cfg.bz);
    bridgeRail.position.set(cfg.bx, cfg.bridgeY - 0.16, cfg.bz);
    siteGroup.add(bridge, bridgeRail);

    return { cfg, group: g, body, skin, cap, bridge, bridgeRail };
  });

  // 5G. Terraced Observation Crown, Halo Ring & Twin Communication Spires (Develops at 68%-96%)
  const crownGroup = new THREE.Group();
  crownGroup.position.y = 0.44 + TOWER_H;
  siteGroup.add(crownGroup);

  const crownDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 0.32, 6), concreteMat);
  crownDeck.position.y = 0.16;
  const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.045, 12, 64), trimMat);
  crownHalo.rotation.x = Math.PI / 2;
  crownHalo.position.y = 0.45;
  const spireMain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 3.1, 8), steelMat);
  spireMain.position.set(0.28, 1.7, 0);
  const spireSub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.11, 2.2, 8), steelMat);
  spireSub.position.set(-0.34, 1.25, 0.22);
  const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), beaconMat);
  beaconOrb.position.set(0.28, 3.35, 0);
  crownGroup.add(crownDeck, crownHalo, spireMain, spireSub, beaconOrb);

  // 5H. 44 Surrounding Skyline District Towers (Rise in waves during Skills & Contact chapters)
  const CITY_COUNT = isMobile() ? 26 : 44;
  const cityMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cityMat, CITY_COUNT);
  const cityCapMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.06, 1), trimMat, CITY_COUNT);
  const cityData = [];
  for (let i = 0; i < CITY_COUNT; i++) {
    const angle = (i / CITY_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const dist = 6.2 + rand() * 11.5;
    const w = 0.85 + rand() * 1.45;
    const d = 0.85 + rand() * 1.45;
    const maxH = 1.2 + rand() * 5.2 * (1 - (dist - 6.2) / 16);
    const startP = 0.36 + ((dist - 6.2) / 11.5) * 0.34;
    cityData.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      w,
      d,
      maxH: Math.max(0.9, maxH),
      startP,
      endP: Math.min(0.98, startP + 0.26),
      rotY: (Math.floor(rand() * 4) * Math.PI) / 4,
    });
  }
  siteGroup.add(cityMesh);
  siteGroup.add(cityCapMesh);

  // --- 6. ARCHITECTURAL GROUND TOPOGRAPHY & SUBTLE HORIZON RINGS ---
  const SIMPLEX_GLSL = /* glsl */ `
    vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
    vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
    float snoise(vec3 v){
      const vec2 C = vec2(1.0/6.0, 1.0/3.0);
      const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i  = floor(v + dot(v, C.yyy));
      vec3 x0 = v - i + dot(i, C.xxx);
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min(g.xyz, l.zxy);
      vec3 i2 = max(g.xyz, l.zxy);
      vec3 x1 = x0 - i1 + C.xxx;
      vec3 x2 = x0 - i2 + C.yyy;
      vec3 x3 = x0 - D.yyy;
      i = mod(i, 289.0);
      vec4 p = permute(permute(permute(
        i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0))
        + i.x + vec4(0.0, i1.x, i2.x, 1.0));
      float n_ = 1.0/7.0;
      vec3 ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_);
      vec4 x = x_ * ns.x + ns.yyyy;
      vec4 y = y_ * ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4(x.xy, y.xy);
      vec4 b1 = vec4(x.zw, y.zw);
      vec4 s0 = floor(b0)*2.0 + 1.0;
      vec4 s1 = floor(b1)*2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
      vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
      vec3 p0 = vec3(a0.xy, h.x);
      vec3 p1 = vec3(a0.zw, h.y);
      vec3 p2 = vec3(a1.xy, h.z);
      vec3 p3 = vec3(a1.zw, h.w);
      vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
      m = m * m;
      return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
    }
  `;

  const terrainGeo = new THREE.PlaneGeometry(170, 170, isMobile() ? 52 : 90, isMobile() ? 52 : 90);
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBuild;
      varying vec2 vUv;
      varying float vElev;
      varying float vDist;
      ${SIMPLEX_GLSL}

      void main() {
        vUv = uv;
        vec3 pos = position;
        float radial = length(pos.xy);
        // Keep central architectural building site flat, undulating hills outside radius 16
        float siteMask = smoothstep(12.0, 28.0, radial);
        float elev = snoise(vec3(pos.x * 0.045, pos.y * 0.045 - uTime * 0.08, uTime * 0.06)) * 2.6 * siteMask;
        pos.z += elev;
        vElev = elev;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vDist = length(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightMode;
      uniform vec3 uAccentA;
      uniform vec3 uAccentB;
      varying vec2 vUv;
      varying float vElev;
      varying float vDist;

      void main() {
        vec2 grid = abs(fract(vUv * 56.0 - 0.5) - 0.5) / fwidth(vUv * 56.0);
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);
        float contour = smoothstep(0.08, 0.0, abs(fract(vElev * 0.7) - 0.5));
        float pattern = max(line * 0.58, contour * 0.78);

        float distFade = 1.0 - smoothstep(16.0, 82.0, vDist);
        vec3 col = mix(uAccentA, uAccentB, smoothstep(-1.0, 2.0, vElev));
        col = mix(col, vec3(0.14, 0.18, 0.28), uLightMode * 0.45);
        float alpha = pattern * distFade * mix(0.36, 0.28, uLightMode);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const groundTerrain = new THREE.Mesh(terrainGeo, terrainMat);
  groundTerrain.rotation.x = -Math.PI / 2;
  groundTerrain.position.set(0, -3.45, 0);
  scene.add(groundTerrain);

  // Subtle Atmospheric Architectural Data Motes / Sky-Lanes (7,000 GPU particles)
  const PARTICLE_COUNT = isMobile() ? 2800 : 7000;
  const pPos = new Float32Array(PARTICLE_COUNT * 3);
  const pScale = new Float32Array(PARTICLE_COUNT);
  const pSeed = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const angle = rand() * Math.PI * 2;
    const radius = 3.5 + Math.pow(rand(), 0.7) * 34.0;
    pPos[i3] = Math.cos(angle) * radius;
    pPos[i3 + 1] = -2.5 + rand() * 24.0;
    pPos[i3 + 2] = Math.sin(angle) * radius;
    pScale[i] = 0.6 + rand() * 2.0;
    pSeed[i] = rand();
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aScale', new THREE.BufferAttribute(pScale, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  const particleMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: isDarkTheme() ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      uniform float uBuild;
      attribute float aScale;
      attribute float aSeed;
      varying float vSeed;
      varying float vAlpha;

      void main() {
        vSeed = aSeed;
        vec3 pos = position;
        float orbit = uTime * (0.04 + aSeed * 0.05) + uBuild * 1.4;
        float c = cos(orbit);
        float s = sin(orbit);
        pos.xz = mat2(c, -s, s, c) * pos.xz;
        pos.y = mod(pos.y + uTime * (0.35 + aSeed * 0.45) + 2.5, 24.0) - 2.5;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float boost = 1.0 + clamp(abs(uVelocity) * 0.02, 0.0, 1.4);
        gl_PointSize = aScale * boost * (135.0 / max(1.0, -mvPosition.z));
        vAlpha = smoothstep(85.0, 8.0, -mvPosition.z) * (0.35 + 0.65 * uBuild);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightMode;
      uniform vec3 uAccentA;
      uniform vec3 uAccentB;
      varying float vSeed;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.2);
        vec3 col = mix(uAccentA, uAccentB, vSeed);
        col = mix(col, vec3(1.0), 0.2 * (1.0 - uLightMode));
        gl_FragColor = vec4(col, glow * vAlpha * mix(0.75, 0.42, uLightMode));
      }
    `,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // --- 7. GSAP SCROLLTRIGGER MASTER BUILDING & CAMERA CHOREOGRAPHY ---
  const rig = {
    build: 0.06, // Starts minimal on Page 1 (foundation + rising corner piers)
    camX: 0.6,
    camY: 2.6,
    camZ: 14.5,
    lookX: isMobile() ? 0 : 2.1,
    lookY: -1.4,
    lookZ: 0.0,
    siteX: isMobile() ? 0 : 3.2,
    siteY: -3.4,
    siteRotY: 0.42,
  };

  if (hasGSAP && hasScrollTrigger && !reducedMotion.matches) {
    const masterTL = window.gsap.timeline({
      scrollTrigger: {
        trigger: '#main',
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1.15,
      },
    });

    // Hero (minimal foundation) -> Selected Work (structural steel & cantilevered floors rising)
    masterTL
      .to(rig, {
        build: 0.34,
        camX: -4.2,
        camY: 3.4,
        camZ: 13.8,
        lookX: isMobile() ? 0 : -1.8,
        lookY: 0.6,
        lookZ: 0.0,
        siteX: isMobile() ? 0 : -3.0,
        siteY: -3.8,
        siteRotY: 1.55,
        duration: 1.2,
        ease: 'none',
      })
      // Selected Work -> About (glass facade, flanking wings & illuminated skybridges)
      .to(rig, {
        build: 0.62,
        camX: 5.4,
        camY: 5.2,
        camZ: 14.6,
        lookX: isMobile() ? 0 : 1.6,
        lookY: 2.0,
        lookZ: 0.0,
        siteX: isMobile() ? 0 : 2.8,
        siteY: -4.2,
        siteRotY: 2.85,
        duration: 1.0,
        ease: 'none',
      })
      // About -> Skills (elevated architectural skyline overview as 44 district buildings rise)
      .to(rig, {
        build: 0.86,
        camX: 0.0,
        camY: 11.2,
        camZ: 17.5,
        lookX: 0.0,
        lookY: 2.4,
        lookZ: 0.0,
        siteX: 0.0,
        siteY: -4.6,
        siteRotY: 4.15,
        duration: 1.0,
        ease: 'none',
      })
      // Skills -> Contact (100% fully developed illuminated metropolis + glowing spire crown)
      .to(rig, {
        build: 1.0,
        camX: -1.8,
        camY: 6.4,
        camZ: 15.8,
        lookX: isMobile() ? 0 : 1.5,
        lookY: 3.2,
        lookZ: 0.0,
        siteX: isMobile() ? 0 : 2.9,
        siteY: -4.4,
        siteRotY: 5.45,
        duration: 1.0,
        ease: 'none',
      });

    window.gsap.from('.hero .reveal-line span', {
      yPercent: 105,
      opacity: 0,
      duration: 0.95,
      stagger: 0.11,
      ease: 'power4.out',
      clearProps: 'transform,opacity',
    });

    window.gsap.utils.toArray('.scene-heading').forEach((heading) => {
      window.gsap.from(heading, {
        y: 34,
        opacity: 0,
        duration: 0.85,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: heading,
          start: 'top 86%',
          once: true,
        },
      });
    });
  } else if (reducedMotion.matches) {
    rig.build = 0.72;
  }

  // --- 8. UPDATE PROCEDURAL BUILDING DEVELOPMENT FOR CURRENT SCROLL ---
  function updateBuildingDevelopment(p, t) {
    // 1. Central structural core shaft grows from foundation up to full tower height
    const coreP = smoothstep(0.0, 0.76, p);
    const coreH = Math.max(0.35, coreP * TOWER_H);
    coreShaft.scale.set(1, coreH, 1);
    coreShaft.position.y = 0.38 + coreH * 0.5;

    // Blueprint ghost wireframe gently fades as real structure replaces it
    ghostWire.material.opacity = (isDarkTheme() ? 0.2 : 0.18) * (1 - smoothstep(0.55, 0.92, p)) + 0.04;

    // 2. 16 Perimeter Structural Steel Columns rise slightly ahead of slabs
    for (let i = 0; i < columnCoords.length; i++) {
      const c = columnCoords[i];
      const baseStart = c.isCorner ? 0.0 : 0.06 + c.delay;
      const colP = smoothstep(baseStart, 0.72 + c.delay, p);
      const minH = c.isCorner ? 0.9 : 0.01;
      const h = minH + colP * (TOWER_H - minH);
      dummy.position.set(c.x, 0.38 + h * 0.5, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      colMesh.setMatrixAt(i, dummy.matrix);
    }
    colMesh.instanceMatrix.needsUpdate = true;

    // 3. 22 Cantilevered Floor Slabs, Glowing Edge Trim & Glass Curtain-Wall Facade
    for (let i = 0; i < MAX_FLOORS; i++) {
      const f = floorMeta[i];
      const fp = smoothstep(f.startP, f.endP, p);
      const snap = fp > 0.001 ? Math.min(1.03, easeOutBack(fp)) : 0.0001;

      // Floor slab
      dummy.position.set(0, f.y - (1 - fp) * 0.45, 0);
      dummy.rotation.set(0, f.twist * fp, 0);
      dummy.scale.set(f.w * snap, Math.max(0.001, fp), f.d * snap);
      dummy.updateMatrix();
      slabMesh.setMatrixAt(i, dummy.matrix);

      // Glowing edge trim
      dummy.position.set(0, f.y + 0.065 - (1 - fp) * 0.45, 0);
      dummy.scale.set((f.w + 0.05) * snap, Math.max(0.001, fp), (f.d + 0.05) * snap);
      dummy.updateMatrix();
      slabTrimMesh.setMatrixAt(i, dummy.matrix);

      // Glass facade arrives slightly after each slab locks in
      const gp = smoothstep(f.startP + 0.07, f.endP + 0.1, p);
      dummy.position.set(0, f.y + FLOOR_H * 0.5, 0);
      dummy.rotation.set(0, f.twist * fp, 0);
      dummy.scale.set(f.w * 0.92 * Math.max(0.0001, gp), Math.max(0.0001, gp), f.d * 0.92 * Math.max(0.0001, gp));
      dummy.updateMatrix();
      facadeMesh.setMatrixAt(i, dummy.matrix);
    }
    slabMesh.instanceMatrix.needsUpdate = true;
    slabTrimMesh.instanceMatrix.needsUpdate = true;
    facadeMesh.instanceMatrix.needsUpdate = true;

    // 4. 4 Flanking Mid-Rise Wings + Illuminated Skybridges
    for (const w of wingMeshes) {
      const wp = smoothstep(w.cfg.startP, w.cfg.endP, p);
      const h = Math.max(0.001, wp * w.cfg.maxH);
      w.group.visible = wp > 0.002;
      w.body.scale.set(1, h, 1);
      w.body.position.y = h * 0.5;
      w.skin.scale.set(1, Math.max(0.001, h * 0.96), 1);
      w.skin.position.y = h * 0.5;
      w.cap.position.y = h + 0.04;

      const bp = smoothstep(w.cfg.startP + 0.16, w.cfg.endP + 0.08, p);
      w.bridge.visible = bp > 0.01;
      w.bridgeRail.visible = bp > 0.01;
      w.bridge.scale.set(bp, 1, bp);
      w.bridgeRail.scale.set(bp, 1, bp);
    }

    // 5. Terraced Crown, Halo & Twin Spires
    const crownP = smoothstep(0.68, 0.95, p);
    crownGroup.visible = crownP > 0.005;
    crownGroup.scale.setScalar(Math.max(0.001, easeOutBack(crownP)));
    crownHalo.rotation.z = t * 0.45;
    beaconOrb.rotation.y = t * 1.4;
    beaconOrb.position.y = 3.35 + Math.sin(t * 2.6) * 0.1;

    // 6. 44 Surrounding Skyline District Towers
    for (let i = 0; i < CITY_COUNT; i++) {
      const c = cityData[i];
      const cp = smoothstep(c.startP, c.endP, p);
      const h = Math.max(0.001, cp * c.maxH);
      dummy.position.set(c.x, h * 0.5, c.z);
      dummy.rotation.set(0, c.rotY, 0);
      dummy.scale.set(c.w * Math.max(0.001, cp), h, c.d * Math.max(0.001, cp));
      dummy.updateMatrix();
      cityMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(c.x, h + 0.03, c.z);
      dummy.scale.set(c.w * 1.02 * Math.max(0.001, cp), cp > 0.02 ? 1 : 0.001, c.d * 1.02 * Math.max(0.001, cp));
      dummy.updateMatrix();
      cityCapMesh.setMatrixAt(i, dummy.matrix);
    }
    cityMesh.instanceMatrix.needsUpdate = true;
    cityCapMesh.instanceMatrix.needsUpdate = true;

    // Survey ring pulses gently
    surveyRing.rotation.z = t * 0.12;
  }

  // --- 9. THEME-AWARE PROJECT PALETTE & LIGHT/DARK STUDIO TRANSITIONS ---
  function syncPalette(index, duration = 0.8) {
    activeProjectIndex = index;
    const dark = isDarkTheme();
    const pair = PROJECT_PALETTES[index % PROJECT_PALETTES.length] || PROJECT_PALETTES[0];
    const colA = new THREE.Color(dark ? pair[0] : pair[2]);
    const colB = new THREE.Color(dark ? pair[1] : pair[3]);

    if (hasGSAP) {
      window.gsap.to(sharedUniforms.uAccentA.value, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(sharedUniforms.uAccentB.value, { r: colB.r, g: colB.g, b: colB.b, duration });
      window.gsap.to(trimMat.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(trimMat.emissive, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(glassMat.emissive, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(beaconMat.color, { r: colB.r, g: colB.g, b: colB.b, duration });
      window.gsap.to(beaconMat.emissive, { r: colB.r, g: colB.g, b: colB.b, duration });
      window.gsap.to(blueprintLineMat.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(ghostWire.material.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(surveyRing.material.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(fillLight.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(accentPoint.color, { r: colB.r, g: colB.g, b: colB.b, duration });
    } else {
      sharedUniforms.uAccentA.value.copy(colA);
      sharedUniforms.uAccentB.value.copy(colB);
      trimMat.color.copy(colA);
      trimMat.emissive.copy(colA);
      beaconMat.color.copy(colB);
    }
  }

  function applyThemeTransition() {
    const dark = isDarkTheme();
    const targetBg = dark ? darkBg : lightBg;
    renderer.toneMappingExposure = dark ? 1.15 : 1.04;
    scene.fog.density = dark ? 0.02 : 0.014;

    if (hasGSAP) {
      window.gsap.to(scene.background, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.6 });
      window.gsap.to(scene.fog.color, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.6 });
      window.gsap.to(sharedUniforms.uLightMode, { value: dark ? 0.0 : 1.0, duration: 0.6 });
    } else {
      scene.background.copy(targetBg);
      scene.fog.color.copy(targetBg);
      sharedUniforms.uLightMode.value = dark ? 0.0 : 1.0;
    }

    // Architectural material swap: Dark Obsidian Metropolis <-> Light Alabaster Museum Maquette
    concreteMat.color.setHex(dark ? 0x111927 : 0xeae4d8);
    concreteMat.metalness = dark ? 0.45 : 0.08;
    concreteMat.roughness = dark ? 0.42 : 0.68;

    cityMat.color.setHex(dark ? 0x0d1522 : 0xdfd8ca);
    cityMat.metalness = dark ? 0.38 : 0.06;
    cityMat.roughness = dark ? 0.5 : 0.74;

    steelMat.color.setHex(dark ? 0x243248 : 0x334155);
    glassMat.color.setHex(dark ? 0x0b1b2e : 0x1e40af);
    glassMat.emissiveIntensity = dark ? 0.28 : 0.08;
    glassMat.opacity = dark ? 0.76 : 0.56;

    trimMat.emissiveIntensity = dark ? 1.15 : 0.35;
    beaconMat.emissiveIntensity = dark ? 1.6 : 0.55;

    hemiLight.color.setHex(dark ? 0x6ba6ff : 0xffffff);
    hemiLight.groundColor.setHex(dark ? 0x0b101d : 0xd8cfc0);
    hemiLight.intensity = dark ? 0.65 : 1.25;
    sunLight.color.setHex(dark ? 0xdbeafe : 0xfff8ee);
    sunLight.intensity = dark ? 1.35 : 1.75;

    particleMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    particleMat.needsUpdate = true;

    syncPalette(activeProjectIndex, 0.6);
  }

  document.addEventListener('projectscenechange', (e) => syncPalette(Number(e.detail) || 0, 0.8));
  document.addEventListener('themechange', applyThemeTransition);

  // --- 10. POINTER & RESIZE ---
  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let elapsed = 0;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    pointerX = 0;
    pointerY = 0;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
    renderer.setSize(w, h, false);
    if (hasScrollTrigger) window.ScrollTrigger.refresh();
  });

  document.addEventListener('projectfilterchange', () => {
    if (hasScrollTrigger) window.ScrollTrigger.refresh();
  });

  // --- 11. SINGLE UNIFIED 60FPS TICKER (LENIS + SCROLLTRIGGER + THREE.JS) ---
  const lookTarget = new THREE.Vector3();

  function tickFrame(timeSec, deltaMs) {
    if (document.hidden) return;
    if (lenis) lenis.raf(timeSec * 1000);

    const dt = Math.min((deltaMs || 16.6) / 1000, 0.08);
    if (!reducedMotion.matches) elapsed += dt;

    const ease = 1 - Math.exp(-dt * 7.5);
    smoothPointerX += (pointerX - smoothPointerX) * ease;
    smoothPointerY += (pointerY - smoothPointerY) * ease;
    smoothVelocity += (scrollVelocity - smoothVelocity) * (1 - Math.exp(-dt * 9.0));
    scrollVelocity *= 0.92;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uVelocity.value = smoothVelocity;
    sharedUniforms.uBuild.value = rig.build;

    // Dynamic subtle FOV lift on fast Lenis scroll
    const targetFov = 48 + Math.min(8, Math.abs(smoothVelocity) * 0.16);
    if (Math.abs(camera.fov - targetFov) > 0.04) {
      camera.fov += (targetFov - camera.fov) * ease;
      camera.updateProjectionMatrix();
    }

    // Position & gently rotate architectural site
    siteGroup.position.set(rig.siteX, rig.siteY, 0);
    siteGroup.rotation.y = rig.siteRotY + elapsed * 0.055 + smoothPointerX * 0.16;

    updateBuildingDevelopment(rig.build, elapsed);

    camera.position.set(
      rig.camX + smoothPointerX * 0.95,
      rig.camY + smoothPointerY * 0.55,
      rig.camZ
    );
    lookTarget.set(
      rig.lookX + smoothPointerX * 0.25,
      rig.lookY + smoothPointerY * 0.2,
      rig.lookZ
    );
    camera.lookAt(lookTarget);

    renderer.render(scene, camera);
    world?.classList.add('is-live');
  }

  applyThemeTransition();

  if (hasGSAP) {
    window.gsap.ticker.add((time, deltaTime) => tickFrame(time, deltaTime));
    window.gsap.ticker.lagSmoothing(0);
  } else {
    let prev = performance.now();
    const loop = (now) => {
      tickFrame(now / 1000, now - prev);
      prev = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
