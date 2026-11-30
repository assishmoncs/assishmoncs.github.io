import * as THREE from 'three';

(() => {
  'use strict';

  const canvas = document.getElementById('world-canvas');
  if (!canvas) return;

  const world = canvas.parentElement;
  const toggleBtn = document.querySelector('.motion-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = () => window.innerWidth < 768;

  // Project-specific signature dual-tone palettes (Core Primary, Energy Rim)
  const PROJECT_PALETTES = [
    [0x2df2d6, 0xff5a26], // 0: PairPad — Cyan / Vermilion
    [0x3b82f6, 0x2df2d6], // 1: ShadowCast — Electric Cobalt / Mint
    [0x10b981, 0xf59e0b], // 2: RuralShield AI — Emerald / Amber
    [0xa855f7, 0x2df2d6], // 3: VibeBridge — Violet / Cyan
    [0x14b8a6, 0xfb923c], // 4: Zentra — Deep Teal / Warm Peach
    [0xf43f5e, 0x6366f1], // 5: Argus — Crimson / Indigo
    [0xff2a85, 0x00f0ff], // 6: VeloSphere — Synthwave Magenta / Neon Cyan
    [0xff5a26, 0xfacc15], // 7: HazardLens — Thermal Orange / Solar Gold
    [0x22c55e, 0x06b6d4], // 8: Recon Suite — OSINT Emerald / Cyan
  ];

  // --- 1. LENIS SMOOTH SCROLL + GSAP SCROLLTRIGGER SYNC ---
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

    if (hasGSAP) {
      window.gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      const rafLenis = (t) => {
        lenis.raf(t);
        requestAnimationFrame(rafLenis);
      };
      requestAnimationFrame(rafLenis);
    }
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
    console.warn('WebGL unavailable, falling back to CSS atmosphere:', err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const isDarkTheme = () => document.documentElement.dataset.theme !== 'light';

  const scene = new THREE.Scene();
  const darkBg = new THREE.Color(0x05070c);
  const lightBg = new THREE.Color(0xf2eee5);
  scene.background = isDarkTheme() ? darkBg.clone() : lightBg.clone();
  scene.fog = new THREE.FogExp2(scene.background.getHex(), isDarkTheme() ? 0.022 : 0.018);

  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    240
  );
  camera.position.set(0, 0.3, 12.5);

  // --- 3. SHARED SIMPLEX 3D NOISE GLSL CHUNK ---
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

  const sharedUniforms = {
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uMorph: { value: 0.32 },
    uSpike: { value: 0.55 },
    uLightMode: { value: isDarkTheme() ? 0.0 : 1.0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uAccentA: { value: new THREE.Color(PROJECT_PALETTES[0][0]) },
    uAccentB: { value: new THREE.Color(PROJECT_PALETTES[0][1]) },
  };

  // --- 4. LAYER 1: LIQUID-CHROME SINGULARITY CORE ---
  const coreGroup = new THREE.Group();
  coreGroup.position.set(isMobile() ? 0 : 2.9, 0.1, 0);
  scene.add(coreGroup);

  const coreGeo = new THREE.IcosahedronGeometry(2.35, isMobile() ? 40 : 64);
  const coreMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      uniform float uMorph;
      uniform float uSpike;
      uniform vec2 uPointer;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vNoise;
      ${SIMPLEX_GLSL}

      void main() {
        vec3 p = position;
        float t = uTime * 0.42;
        float freq = mix(1.05, 1.95, uMorph);
        float n1 = snoise(p * freq + vec3(t, -t * 0.6, t * 0.45));
        float n2 = snoise(p * (freq * 2.15) - vec3(t * 0.8, t * 0.5, -t * 0.7));
        float fbm = n1 * 0.68 + n2 * 0.32;

        float ridge = 1.0 - abs(n1);
        ridge = pow(ridge, 2.2) * uMorph;

        float pointerPull = dot(normalize(p), normalize(vec3(uPointer.x, uPointer.y, 0.85)));
        float disp = (fbm * (0.42 + uSpike * 0.38) + ridge * 0.45 + pointerPull * 0.12)
                   * (1.0 + clamp(abs(uVelocity) * 0.018, 0.0, 0.55));

        vec3 displaced = p + normal * disp;
        vNoise = fbm;
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * normalize(normal + vec3(fbm * 0.35)));
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLightMode;
      uniform vec3 uAccentA;
      uniform vec3 uAccentB;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying float vNoise;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);

        vec3 L1 = normalize(vec3(5.0, 6.0, 8.0));
        vec3 L2 = normalize(vec3(-6.0, -3.0, 4.0));
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float spec1 = pow(max(dot(reflect(-L1, N), V), 0.0), 42.0);
        float spec2 = pow(max(dot(reflect(-L2, N), V), 0.0), 24.0);

        vec3 baseDark = vec3(0.03, 0.05, 0.09);
        vec3 baseLight = vec3(0.84, 0.86, 0.90);
        vec3 base = mix(baseDark, baseLight, uLightMode);

        float vein = smoothstep(0.18, 0.72, abs(vNoise));
        vec3 iridescence = mix(uAccentA, uAccentB, clamp(vNoise * 0.5 + 0.5 + sin(uTime * 0.4) * 0.15, 0.0, 1.0));

        vec3 col = base
                 + iridescence * (diff1 * 0.48 + vein * 0.32)
                 + uAccentB * (diff2 * 0.28)
                 + iridescence * fresnel * mix(1.45, 0.85, uLightMode)
                 + vec3(1.0) * (spec1 * 0.78 + spec2 * 0.32);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreGroup.add(coreMesh);

  // --- 5. LAYER 2: GEODESIC CRYSTALLINE WIREFRAME CAGE ---
  const cageGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(3.45, 2));
  const cageMat = new THREE.LineBasicMaterial({
    color: PROJECT_PALETTES[0][0],
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cageLines = new THREE.LineSegments(cageGeo, cageMat);
  coreGroup.add(cageLines);

  // --- 6. LAYER 3: 3D GYROSCOPIC ORBITAL RINGS ---
  const gyroGroup = new THREE.Group();
  coreGroup.add(gyroGroup);

  const ringConfigs = [
    { r: 4.15, tube: 0.028, rx: 1.15, ry: 0.35, color: PROJECT_PALETTES[0][0] },
    { r: 4.95, tube: 0.022, rx: -0.75, ry: 0.9, color: PROJECT_PALETTES[0][1] },
    { r: 5.85, tube: 0.016, rx: 0.4, ry: -1.1, color: 0x94a3b8 },
  ];
  const gyroRings = ringConfigs.map((cfg) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 16, 128),
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.rotation.set(cfg.rx, cfg.ry, 0);
    gyroGroup.add(mesh);
    return mesh;
  });

  // --- 7. LAYER 4: 72 INSTANCED DATA-CRYSTAL SATELLITES ---
  const SHARD_COUNT = isMobile() ? 42 : 72;
  const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: new THREE.Color(PROJECT_PALETTES[0][0]),
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.18,
  });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
  const shardData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < SHARD_COUNT; i++) {
    const angle = (i / SHARD_COUNT) * Math.PI * 2;
    const radius = 4.6 + Math.random() * 5.8;
    const ySpread = (Math.random() - 0.5) * 6.5;
    const speed = (0.12 + Math.random() * 0.25) * (Math.random() > 0.5 ? 1 : -1);
    const scale = 0.45 + Math.random() * 1.15;
    shardData.push({ angle, radius, ySpread, speed, scale, phase: Math.random() * Math.PI * 2 });
  }
  coreGroup.add(shardMesh);

  // --- 8. LAYER 5: INFINITE 3D VOLUMETRIC WARP TUNNEL (36 ARCHITECTURAL PORTAL RINGS) ---
  const TUNNEL_COUNT = 36;
  const TUNNEL_SPAN = 160;
  const tunnelGeo = new THREE.TorusGeometry(11.5, 0.045, 8, 6); // Hexagonal architectural frames
  const tunnelMat = new THREE.MeshBasicMaterial({
    color: PROJECT_PALETTES[0][0],
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tunnelMesh = new THREE.InstancedMesh(tunnelGeo, tunnelMat, TUNNEL_COUNT);
  scene.add(tunnelMesh);

  // --- 9. LAYER 6: DUAL PROCEDURAL GLSL TOPOGRAPHIC ENERGY TERRAINS (FLOOR & CEILING) ---
  const terrainGeo = new THREE.PlaneGeometry(170, 170, isMobile() ? 56 : 96, isMobile() ? 56 : 96);
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      varying vec2 vUv;
      varying float vElev;
      varying float vDist;
      ${SIMPLEX_GLSL}

      void main() {
        vUv = uv;
        vec3 pos = position;
        float flow = uTime * 0.55 + uVelocity * 0.015;
        float elev = snoise(vec3(pos.x * 0.055, pos.y * 0.055 - flow * 0.28, uTime * 0.12)) * 2.4
                   + snoise(vec3(pos.x * 0.14, pos.y * 0.14 - flow * 0.5, 1.7)) * 0.75;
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
        vec2 grid = abs(fract(vUv * 44.0 - 0.5) - 0.5) / fwidth(vUv * 44.0);
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);

        float contour = smoothstep(0.08, 0.0, abs(fract(vElev * 0.65) - 0.5));
        float pattern = max(line * 0.55, contour * 0.85);

        float distFade = 1.0 - smoothstep(14.0, 82.0, vDist);
        vec3 col = mix(uAccentA, uAccentB, smoothstep(-1.5, 2.2, vElev));
        float alpha = pattern * distFade * mix(0.42, 0.26, uLightMode);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const floorTerrain = new THREE.Mesh(terrainGeo, terrainMat);
  floorTerrain.rotation.x = -Math.PI / 2;
  floorTerrain.position.set(0, -7.8, -32);
  scene.add(floorTerrain);

  const ceilingTerrain = new THREE.Mesh(terrainGeo, terrainMat);
  ceilingTerrain.rotation.x = Math.PI / 2;
  ceilingTerrain.position.set(0, 9.8, -32);
  scene.add(ceilingTerrain);

  // --- 10. LAYER 7: 12,000-PARTICLE GPU NEBULA & HYPERSPACE STARFIELD ---
  const PARTICLE_COUNT = isMobile() ? 4500 : 12000;
  const pPos = new Float32Array(PARTICLE_COUNT * 3);
  const pScale = new Float32Array(PARTICLE_COUNT);
  const pSeed = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const arm = i % 3;
    const t = Math.random();
    const radius = 3.2 + Math.pow(t, 0.7) * 46.0;
    const theta = arm * ((Math.PI * 2) / 3) + radius * 0.24 + (Math.random() - 0.5) * 1.4;
    pPos[i3] = Math.cos(theta) * radius;
    pPos[i3 + 1] = (Math.random() - 0.5) * 28.0;
    pPos[i3 + 2] = (Math.random() - 0.5) * 150.0 - 25.0;
    pScale[i] = 0.5 + Math.random() * 2.4;
    pSeed[i] = Math.random();
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aScale', new THREE.BufferAttribute(pScale, 1));
  particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));

  const particleMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      attribute float aScale;
      attribute float aSeed;
      varying float vSeed;
      varying float vAlpha;

      void main() {
        vSeed = aSeed;
        vec3 pos = position;
        float angle = uTime * (0.04 + aSeed * 0.04);
        float c = cos(angle);
        float s = sin(angle);
        pos.xy = mat2(c, -s, s, c) * pos.xy;

        // Forward hyperspace drift amplified by Lenis scroll velocity
        float drift = mod(pos.z + uTime * 2.4 + abs(uVelocity) * 0.14 + 90.0, 150.0) - 90.0;
        pos.z = drift;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float sizeBoost = 1.0 + clamp(abs(uVelocity) * 0.025, 0.0, 1.8);
        gl_PointSize = aScale * sizeBoost * (155.0 / max(1.0, -mvPosition.z));
        vAlpha = smoothstep(110.0, 12.0, -mvPosition.z);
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
        col = mix(col, vec3(1.0), 0.25 * (1.0 - uLightMode));
        gl_FragColor = vec4(col, glow * vAlpha * mix(0.85, 0.45, uLightMode));
      }
    `,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // --- 11. DYNAMIC LIGHTING RIG ---
  const ambientLight = new THREE.AmbientLight(0x8aa4c8, 0.65);
  scene.add(ambientLight);
  const keyLight = new THREE.PointLight(PROJECT_PALETTES[0][0], 45, 50);
  keyLight.position.set(8, 6, 10);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(PROJECT_PALETTES[0][1], 38, 50);
  rimLight.position.set(-9, -4, 6);
  scene.add(rimLight);

  // --- 12. GSAP SCROLLTRIGGER 3D CAMERA & SCENE CHOREOGRAPHY ---
  const rig = {
    camX: 0,
    camY: 0.3,
    camZ: 12.5,
    lookX: 0.9,
    lookY: 0.0,
    lookZ: 0.0,
    roll: 0.0,
    coreX: isMobile() ? 0 : 3.0,
    coreY: 0.1,
    coreZ: 0.0,
    coreScale: 1.0,
    cageScale: 1.0,
    shardSpread: 1.0,
    morph: 0.32,
    spike: 0.55,
    tunnelOffset: 0.0,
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

    // Chapter 1 -> 2: Hero into Selected Work (banked warp flythrough, core shifts left & morphs)
    masterTL
      .to(rig, {
        camX: -2.4,
        camY: 1.2,
        camZ: 9.2,
        lookX: -0.4,
        lookY: 0.1,
        lookZ: -6.0,
        roll: 0.12,
        coreX: isMobile() ? 0 : -3.2,
        coreY: -0.3,
        coreZ: -2.8,
        coreScale: 1.12,
        cageScale: 1.38,
        shardSpread: 1.45,
        morph: 0.85,
        spike: 0.92,
        tunnelOffset: 34,
        duration: 1.2,
        ease: 'none',
      })
      // Chapter 2 -> 3: Selected Work into About (cinematic orbital sweep around gyroscope)
      .to(rig, {
        camX: 3.4,
        camY: -0.8,
        camZ: 10.6,
        lookX: 0.5,
        lookY: 0.2,
        lookZ: -1.5,
        roll: -0.1,
        coreX: isMobile() ? 0 : 2.8,
        coreY: 0.4,
        coreZ: -1.2,
        coreScale: 0.96,
        cageScale: 1.18,
        shardSpread: 1.2,
        morph: 0.48,
        spike: 0.62,
        tunnelOffset: 68,
        duration: 1.0,
        ease: 'none',
      })
      // Chapter 3 -> 4: About into Technical Skills (elevated command view over shader terrain)
      .to(rig, {
        camX: 0.0,
        camY: 3.6,
        camZ: 11.8,
        lookX: 0.0,
        lookY: -1.2,
        lookZ: -8.0,
        roll: 0.04,
        coreX: 0.0,
        coreY: -0.8,
        coreZ: -4.2,
        coreScale: 1.24,
        cageScale: 1.55,
        shardSpread: 1.85,
        morph: 0.95,
        spike: 0.78,
        tunnelOffset: 108,
        duration: 1.0,
        ease: 'none',
      })
      // Chapter 4 -> 5: Skills into Contact (luminous singularity convergence)
      .to(rig, {
        camX: 0.0,
        camY: 0.2,
        camZ: 9.6,
        lookX: 0.0,
        lookY: 0.0,
        lookZ: 0.0,
        roll: 0.0,
        coreX: isMobile() ? 0 : 2.6,
        coreY: 0.0,
        coreZ: -0.5,
        coreScale: 1.08,
        cageScale: 1.12,
        shardSpread: 1.05,
        morph: 0.28,
        spike: 0.45,
        tunnelOffset: 145,
        duration: 1.0,
        ease: 'none',
      });

    // Subtle GSAP editorial reveals (keeps static HTML visible without JS)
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
  }

  // --- 13. REACTIVE PROJECT PALETTE & THEME TRANSITIONS ---
  function applyProjectPalette(index) {
    const pair = PROJECT_PALETTES[index % PROJECT_PALETTES.length] || PROJECT_PALETTES[0];
    const colA = new THREE.Color(pair[0]);
    const colB = new THREE.Color(pair[1]);

    if (hasGSAP) {
      window.gsap.to(sharedUniforms.uAccentA.value, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85, ease: 'power2.out' });
      window.gsap.to(sharedUniforms.uAccentB.value, { r: colB.r, g: colB.g, b: colB.b, duration: 0.85, ease: 'power2.out' });
      window.gsap.to(cageMat.color, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85 });
      window.gsap.to(tunnelMat.color, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85 });
      window.gsap.to(shardMat.emissive, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85 });
      window.gsap.to(gyroRings[0].material.color, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85 });
      window.gsap.to(gyroRings[1].material.color, { r: colB.r, g: colB.g, b: colB.b, duration: 0.85 });
      window.gsap.to(keyLight.color, { r: colA.r, g: colA.g, b: colA.b, duration: 0.85 });
      window.gsap.to(rimLight.color, { r: colB.r, g: colB.g, b: colB.b, duration: 0.85 });
    } else {
      sharedUniforms.uAccentA.value.copy(colA);
      sharedUniforms.uAccentB.value.copy(colB);
      cageMat.color.copy(colA);
      tunnelMat.color.copy(colA);
      shardMat.emissive.copy(colA);
    }
  }

  function applyThemeTransition() {
    const dark = isDarkTheme();
    const targetBg = dark ? darkBg : lightBg;
    if (hasGSAP) {
      window.gsap.to(scene.background, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.65 });
      window.gsap.to(scene.fog.color, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.65 });
      window.gsap.to(sharedUniforms.uLightMode, { value: dark ? 0.0 : 1.0, duration: 0.65 });
    } else {
      scene.background.copy(targetBg);
      scene.fog.color.copy(targetBg);
      sharedUniforms.uLightMode.value = dark ? 0.0 : 1.0;
    }
    cageMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    tunnelMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    particleMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    cageMat.opacity = dark ? 0.36 : 0.24;
    tunnelMat.opacity = dark ? 0.22 : 0.14;
  }

  document.addEventListener('projectscenechange', (e) => applyProjectPalette(Number(e.detail) || 0));
  document.addEventListener('themechange', applyThemeTransition);

  // --- 14. INTERACTIVE POINTER, PAUSE TOGGLE & RESIZE ---
  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let paused = false;
  let elapsed = 0;
  let lastTime = performance.now();
  let rafId = 0;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    pointerX = 0;
    pointerY = 0;
  });

  function syncToggle() {
    if (!toggleBtn) return;
    toggleBtn.hidden = reducedMotion.matches;
    toggleBtn.setAttribute('aria-pressed', String(paused));
    toggleBtn.setAttribute('aria-label', paused ? 'Resume background animation' : 'Pause background animation');
    toggleBtn.title = toggleBtn.getAttribute('aria-label');
    document.documentElement.classList.toggle('motion-paused', paused);
  }

  toggleBtn?.addEventListener('click', () => {
    paused = !paused;
    syncToggle();
    if (!paused) {
      lastTime = performance.now();
      requestTick();
    }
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!paused) {
      lastTime = performance.now();
      requestTick();
    }
  });

  // --- 15. MAIN 60FPS RENDER LOOP ---
  const lookTarget = new THREE.Vector3();

  function renderFrame(now) {
    rafId = 0;
    const dt = Math.min((now - lastTime) / 1000, 0.08);
    lastTime = now;

    if (!paused && !reducedMotion.matches) {
      elapsed += dt;
    }

    // Smooth pointer & Lenis scroll velocity
    const ease = 1 - Math.exp(-dt * 7.5);
    smoothPointerX += (pointerX - smoothPointerX) * ease;
    smoothPointerY += (pointerY - smoothPointerY) * ease;
    smoothVelocity += (scrollVelocity - smoothVelocity) * (1 - Math.exp(-dt * 9.0));
    scrollVelocity *= 0.92;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uVelocity.value = smoothVelocity;
    sharedUniforms.uMorph.value = rig.morph;
    sharedUniforms.uSpike.value = rig.spike;
    sharedUniforms.uPointer.value.set(smoothPointerX, smoothPointerY);

    // Dynamic FOV kick proportional to Lenis scroll velocity
    const targetFov = 54 + Math.min(13, Math.abs(smoothVelocity) * 0.24);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * ease;
      camera.updateProjectionMatrix();
    }

    // Camera choreography + mouse parallax
    camera.position.set(
      rig.camX + smoothPointerX * 0.85,
      rig.camY + smoothPointerY * 0.55,
      rig.camZ
    );
    lookTarget.set(
      rig.lookX + smoothPointerX * 0.25,
      rig.lookY + smoothPointerY * 0.2,
      rig.lookZ
    );
    camera.lookAt(lookTarget);
    camera.rotation.z += rig.roll + smoothPointerX * -0.035;

    // Singularity Core & Wireframe Cage
    coreGroup.position.set(rig.coreX, rig.coreY + Math.sin(elapsed * 0.85) * 0.18, rig.coreZ);
    coreMesh.scale.setScalar(rig.coreScale);
    coreMesh.rotation.y = elapsed * 0.18 + smoothPointerX * 0.35;
    coreMesh.rotation.x = elapsed * 0.11 - smoothPointerY * 0.25;

    cageLines.scale.setScalar(rig.cageScale);
    cageLines.rotation.y = -elapsed * 0.14;
    cageLines.rotation.z = elapsed * 0.09;

    // Gyroscope rings
    gyroRings[0].rotation.x = 1.15 + elapsed * 0.22;
    gyroRings[0].rotation.y = 0.35 - elapsed * 0.18;
    gyroRings[1].rotation.x = -0.75 - elapsed * 0.16;
    gyroRings[1].rotation.z = elapsed * 0.24;
    gyroRings[2].rotation.y = -1.1 + elapsed * 0.12;
    gyroRings[2].rotation.x = 0.4 + Math.sin(elapsed * 0.3) * 0.2;

    // Instanced Data-Crystal Satellites
    for (let i = 0; i < SHARD_COUNT; i++) {
      const d = shardData[i];
      const a = d.angle + elapsed * d.speed;
      const r = d.radius * rig.shardSpread;
      dummy.position.set(
        Math.cos(a) * r,
        d.ySpread + Math.sin(elapsed * 0.9 + d.phase) * 0.45,
        Math.sin(a) * r
      );
      dummy.rotation.set(elapsed * 0.7 + d.phase, elapsed * 0.9 + d.phase, d.phase);
      dummy.scale.setScalar(d.scale);
      dummy.updateMatrix();
      shardMesh.setMatrixAt(i, dummy.matrix);
    }
    shardMesh.instanceMatrix.needsUpdate = true;

    // Instanced Infinite Volumetric Warp Tunnel
    const warpTravel = elapsed * 4.2 + rig.tunnelOffset;
    for (let i = 0; i < TUNNEL_COUNT; i++) {
      const baseZ = (i / TUNNEL_COUNT) * TUNNEL_SPAN;
      const z = ((baseZ + warpTravel) % TUNNEL_SPAN) - (TUNNEL_SPAN - 18);
      const pulse = 1.0 + Math.sin(elapsed * 1.4 + i * 0.5) * 0.06;
      dummy.position.set(Math.sin(i * 0.4 + elapsed * 0.15) * 0.9, Math.cos(i * 0.35 + elapsed * 0.12) * 0.6, z);
      dummy.rotation.set(0, 0, i * 0.18 + elapsed * 0.08 * (i % 2 === 0 ? 1 : -1));
      dummy.scale.set(pulse, pulse, 1);
      dummy.updateMatrix();
      tunnelMesh.setMatrixAt(i, dummy.matrix);
    }
    tunnelMesh.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
    world?.classList.add('is-live');

    if (!paused && !reducedMotion.matches) {
      requestTick();
    }
  }

  function requestTick() {
    if (!rafId && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  syncToggle();
  applyThemeTransition();
  renderFrame(performance.now());
})();
