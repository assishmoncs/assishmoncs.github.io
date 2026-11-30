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
      window.gsap.ticker.add((time) => lenis.raf(time * 1000));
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
    console.warn('WebGL unavailable:', err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isDarkTheme() ? 1.15 : 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const darkBg = new THREE.Color(0x05070c);
  const lightBg = new THREE.Color(0xf4efe6);
  scene.background = isDarkTheme() ? darkBg.clone() : lightBg.clone();
  scene.fog = new THREE.FogExp2(scene.background.getHex(), isDarkTheme() ? 0.022 : 0.015);

  const camera = new THREE.PerspectiveCamera(
    54,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    240
  );
  camera.position.set(0, 0.3, 12.5);

  // --- 3. SHARED GLSL PARAMETRIC MORPH ENGINE (5 DISTINCT 3D SCULPTURES) ---
  // Shape 0 (Hero):     Braided 3D Torus Knot (p=2, q=3)
  // Shape 1 (Projects): Twisted Möbius Architectural Ribbon
  // Shape 2 (About):    Interlocking Double-Helix Hyperboloid Column
  // Shape 3 (Skills):   Faceted 3D Superformula Star Crystal
  // Shape 4 (Contact):  Lissajous Harmonic Astrolabe Ring
  const PARAMETRIC_GLSL = /* glsl */ `
    const float PI = 3.14159265359;
    const float TAU = 6.28318530718;

    // 0: Sculpted Torus Knot (p=2, q=3)
    vec3 shapeTorusKnot(vec2 uv, float t) {
      float u = uv.x * TAU;
      float v = uv.y * TAU;
      float p = 2.0;
      float q = 3.0;
      float r = 1.65 + 0.62 * cos(q * u);
      vec3 center = vec3(
        r * cos(p * u),
        r * sin(p * u),
        0.95 * sin(q * u)
      );
      // Tangent frame
      float eps = 0.01;
      float r2 = 1.65 + 0.62 * cos(q * (u + eps));
      vec3 nextC = vec3(
        r2 * cos(p * (u + eps)),
        r2 * sin(p * (u + eps)),
        0.95 * sin(q * (u + eps))
      );
      vec3 T = normalize(nextC - center);
      vec3 N = normalize(center);
      vec3 B = normalize(cross(T, N));
      N = normalize(cross(B, T));
      float tubeR = 0.44 + 0.08 * sin(u * 6.0 + t * 1.4);
      return center + (N * cos(v) + B * sin(v)) * tubeR;
    }

    // 1: Twisted Möbius Architectural Ribbon
    vec3 shapeMobius(vec2 uv, float t) {
      float u = uv.x * TAU;
      float w = (uv.y - 0.5) * 2.15;
      float twist = u * 1.5 + t * 0.25;
      float rad = 2.35 + w * cos(twist);
      float thickness = 0.14 * sin(uv.y * TAU * 2.0);
      return vec3(
        rad * cos(u),
        w * sin(twist) * 1.55 + thickness,
        rad * sin(u)
      );
    }

    // 2: Interlocking Double-Helix Hyperboloid Lattice
    vec3 shapeHelix(vec2 uv, float t) {
      float u = (uv.x - 0.5) * 2.0; // -1..1 height
      float v = uv.y * TAU;
      float y = u * 3.15;
      float twist = u * 5.2 + t * 0.45;
      float waist = 1.15 + 1.15 * u * u;
      float lobe = 1.0 + 0.36 * cos(v * 3.0 + twist);
      float r = waist * lobe;
      return vec3(
        r * cos(v + twist),
        y,
        r * sin(v + twist)
      );
    }

    // 3: 3D Superformula Crystalline Star
    float superR(float theta, float m, float n1, float n2, float n3) {
      float a = pow(abs(cos(m * theta * 0.25)), n2);
      float b = pow(abs(sin(m * theta * 0.25)), n3);
      return pow(max(a + b, 0.0001), -1.0 / n1);
    }
    vec3 shapeCrystal(vec2 uv, float t) {
      float theta = (uv.x - 0.5) * TAU;
      float phi = (uv.y - 0.5) * PI;
      float pulse = 0.18 * sin(t * 1.1);
      float r1 = superR(theta, 6.0, 0.55 + pulse, 1.7, 1.7);
      float r2 = superR(phi, 4.0, 0.65, 1.6, 1.6);
      float scale = 2.15;
      return vec3(
        scale * r1 * cos(theta) * r2 * cos(phi),
        scale * r2 * sin(phi),
        scale * r1 * sin(theta) * r2 * cos(phi)
      );
    }

    // 4: Lissajous Harmonic Astrolabe Ring
    vec3 shapeAstrolabe(vec2 uv, float t) {
      float u = uv.x * TAU;
      float v = uv.y * TAU;
      vec3 spine = vec3(
        2.35 * sin(u + t * 0.18),
        1.75 * sin(2.0 * u),
        1.95 * cos(3.0 * u - t * 0.12)
      );
      float eps = 0.01;
      vec3 nextS = vec3(
        2.35 * sin((u + eps) + t * 0.18),
        1.75 * sin(2.0 * (u + eps)),
        1.95 * cos(3.0 * (u + eps) - t * 0.12)
      );
      vec3 T = normalize(nextS - spine);
      vec3 up = abs(T.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 N = normalize(cross(T, up));
      vec3 B = normalize(cross(T, N));
      float r = 0.34 + 0.06 * cos(u * 8.0 - t * 1.6);
      return spine + (N * cos(v) + B * sin(v)) * r;
    }

    vec3 evalMorphShape(vec2 uv, float morphIdx, float t) {
      float idx = clamp(morphIdx, 0.0, 4.0);
      if (idx < 1.0) {
        return mix(shapeTorusKnot(uv, t), shapeMobius(uv, t), smoothstep(0.0, 1.0, idx));
      } else if (idx < 2.0) {
        return mix(shapeMobius(uv, t), shapeHelix(uv, t), smoothstep(0.0, 1.0, idx - 1.0));
      } else if (idx < 3.0) {
        return mix(shapeHelix(uv, t), shapeCrystal(uv, t), smoothstep(0.0, 1.0, idx - 2.0));
      } else {
        return mix(shapeCrystal(uv, t), shapeAstrolabe(uv, t), smoothstep(0.0, 1.0, idx - 3.0));
      }
    }
  `;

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

  const initPal = PROJECT_PALETTES[0];
  const sharedUniforms = {
    uTime: { value: 0 },
    uVelocity: { value: 0 },
    uShapeProgress: { value: 0.0 },
    uLightMode: { value: isDarkTheme() ? 0.0 : 1.0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uAccentA: { value: new THREE.Color(isDarkTheme() ? initPal[0] : initPal[2]) },
    uAccentB: { value: new THREE.Color(isDarkTheme() ? initPal[1] : initPal[3]) },
  };

  // --- 4. LAYER 1: MORPHING PARAMETRIC SCULPTURE (SOLID + ARCHITECTURAL WIREFRAME) ---
  const coreGroup = new THREE.Group();
  coreGroup.position.set(isMobile() ? 0 : 2.9, 0.1, 0);
  scene.add(coreGroup);

  const segU = isMobile() ? 96 : 160;
  const segV = isMobile() ? 32 : 48;
  const morphGeo = new THREE.PlaneGeometry(1, 1, segU, segV);

  const morphSolidMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      uniform float uShapeProgress;
      uniform vec2 uPointer;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying float vTransition;
      ${PARAMETRIC_GLSL}

      void main() {
        vUv = uv;
        float eps = 0.004;
        vec3 p = evalMorphShape(uv, uShapeProgress, uTime);
        vec3 pu = evalMorphShape(uv + vec2(eps, 0.0), uShapeProgress, uTime);
        vec3 pv = evalMorphShape(uv + vec2(0.0, eps), uShapeProgress, uTime);
        vec3 n = normalize(cross(pu - p, pv - p));

        // Subtle kinetic ripple during fast scroll or morph transition
        float trans = sin(fract(uShapeProgress) * PI);
        vTransition = trans;
        float ripple = sin(uv.x * 24.0 + uTime * 2.2) * (0.04 + trans * 0.09 + clamp(abs(uVelocity) * 0.004, 0.0, 0.14));
        p += n * ripple;

        // Subtle pointer attraction
        p += vec3(uPointer.x * 0.18, uPointer.y * 0.18, 0.0) * smoothstep(0.0, 1.0, length(p) * 0.25);

        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(normalMatrix * n);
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
      varying vec2 vUv;
      varying float vTransition;

      void main() {
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 2.6);

        vec3 L1 = normalize(vec3(6.0, 8.0, 9.0));
        vec3 L2 = normalize(vec3(-7.0, -4.0, 5.0));
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float spec1 = pow(max(dot(reflect(-L1, N), V), 0.0), 46.0);
        float spec2 = pow(max(dot(reflect(-L2, N), V), 0.0), 22.0);

        // Micro-ribbed architectural surface sheen
        float ribs = 0.5 + 0.5 * sin(vUv.x * 110.0 + uTime * 0.8);
        vec3 gradient = mix(uAccentA, uAccentB, clamp(vUv.x * 0.75 + sin(vUv.y * 6.283 + uTime * 0.5) * 0.25, 0.0, 1.0));

        // DARK MODE: Obsidian liquid-titanium with vibrant neon Fresnel & veins
        vec3 darkCol = vec3(0.035, 0.052, 0.092)
                     + gradient * (diff1 * 0.52 + ribs * 0.09 + vTransition * 0.22)
                     + uAccentB * (diff2 * 0.30)
                     + gradient * fresnel * 1.45
                     + vec3(1.0) * (spec1 * 0.85 + spec2 * 0.35);

        // LIGHT MODE: Sculpted gallery ceramic & brushed cobalt-bronze with crisp studio contrast
        vec3 lightBase = mix(vec3(0.95, 0.93, 0.89), vec3(0.76, 0.79, 0.84), 1.0 - diff1);
        vec3 lightCol = lightBase * (0.48 + 0.52 * diff1)
                      + gradient * (0.28 + diff2 * 0.24 + ribs * 0.06)
                      + mix(uAccentA, vec3(0.08, 0.11, 0.18), 0.35) * fresnel * 0.85
                      + vec3(1.0) * (spec1 * 0.72);
        // Subtle ambient occlusion darkening in crevices for crisp light-mode form
        lightCol *= mix(0.84, 1.04, smoothstep(0.0, 0.85, ndotv));

        vec3 finalCol = mix(darkCol, lightCol, uLightMode);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
  const morphMesh = new THREE.Mesh(morphGeo, morphSolidMat);
  coreGroup.add(morphMesh);

  // Subtle architectural contour wireframe overlay synced to the exact same morph
  const morphWireMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    vertexShader: morphSolidMat.vertexShader,
    fragmentShader: /* glsl */ `
      uniform float uLightMode;
      uniform vec3 uAccentA;
      uniform vec3 uAccentB;
      varying vec2 vUv;
      void main() {
        vec3 col = mix(uAccentA, uAccentB, vUv.x);
        col = mix(col, vec3(0.09, 0.13, 0.22), uLightMode * 0.45);
        gl_FragColor = vec4(col, mix(0.18, 0.14, uLightMode));
      }
    `,
  });
  const morphWireMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 44, 16), morphWireMat);
  morphWireMesh.scale.setScalar(1.015);
  coreGroup.add(morphWireMesh);

  // --- 5. LAYER 2: 6,500-PARTICLE SURFACE AURA THAT MORPHS & EXPLODES WITH SCROLL VELOCITY ---
  const AURA_COUNT = isMobile() ? 2600 : 6500;
  const auraUvs = new Float32Array(AURA_COUNT * 2);
  const auraSeeds = new Float32Array(AURA_COUNT * 3);
  const auraDummyPos = new Float32Array(AURA_COUNT * 3);
  for (let i = 0; i < AURA_COUNT; i++) {
    auraUvs[i * 2] = Math.random();
    auraUvs[i * 2 + 1] = Math.random();
    auraSeeds[i * 3] = (Math.random() - 0.5) * 2.0;
    auraSeeds[i * 3 + 1] = (Math.random() - 0.5) * 2.0;
    auraSeeds[i * 3 + 2] = Math.random();
  }
  const auraGeo = new THREE.BufferGeometry();
  auraGeo.setAttribute('position', new THREE.BufferAttribute(auraDummyPos, 3));
  auraGeo.setAttribute('aUv', new THREE.BufferAttribute(auraUvs, 2));
  auraGeo.setAttribute('aSeed', new THREE.BufferAttribute(auraSeeds, 3));

  const auraMat = new THREE.ShaderMaterial({
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: isDarkTheme() ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uVelocity;
      uniform float uShapeProgress;
      attribute vec2 aUv;
      attribute vec3 aSeed;
      varying float vSeed;
      ${PARAMETRIC_GLSL}

      void main() {
        vSeed = aSeed.z;
        vec2 animatedUv = fract(aUv + vec2(uTime * 0.018 * (0.4 + aSeed.z), 0.0));
        vec3 basePos = evalMorphShape(animatedUv, uShapeProgress, uTime);

        // Scatter halo outward during morph transitions and fast Lenis scrolls
        float trans = sin(fract(uShapeProgress) * PI);
        float scatter = 0.24 + trans * 0.95 + clamp(abs(uVelocity) * 0.025, 0.0, 1.35);
        vec3 dir = normalize(vec3(aSeed.x, aSeed.y, sin(aSeed.z * TAU + uTime)));
        vec3 pos = basePos + dir * scatter * (0.35 + aSeed.z * 0.85);

        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = (1.6 + aSeed.z * 2.4) * (135.0 / max(1.0, -mvPos.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightMode;
      uniform vec3 uAccentA;
      uniform vec3 uAccentB;
      varying float vSeed;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.0);
        vec3 col = mix(uAccentA, uAccentB, vSeed);
        gl_FragColor = vec4(col, glow * mix(0.75, 0.55, uLightMode));
      }
    `,
  });
  const auraPoints = new THREE.Points(auraGeo, auraMat);
  coreGroup.add(auraPoints);

  // --- 6. LAYER 3: 3D GYROSCOPIC ORBITAL RINGS ---
  const gyroGroup = new THREE.Group();
  coreGroup.add(gyroGroup);

  const ringConfigs = [
    { r: 4.35, tube: 0.026, rx: 1.15, ry: 0.35, color: isDarkTheme() ? initPal[0] : initPal[2] },
    { r: 5.15, tube: 0.02, rx: -0.75, ry: 0.9, color: isDarkTheme() ? initPal[1] : initPal[3] },
    { r: 6.0, tube: 0.015, rx: 0.4, ry: -1.1, color: 0x64748b },
  ];
  const gyroRings = ringConfigs.map((cfg) => {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, cfg.tube, 16, 128),
      new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: isDarkTheme() ? 0.44 : 0.32,
        blending: isDarkTheme() ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      })
    );
    mesh.rotation.set(cfg.rx, cfg.ry, 0);
    gyroGroup.add(mesh);
    return mesh;
  });

  // --- 7. LAYER 4: 64 INSTANCED DATA-CRYSTAL SATELLITES ---
  const SHARD_COUNT = isMobile() ? 36 : 64;
  const shardGeo = new THREE.OctahedronGeometry(0.16, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: isDarkTheme() ? 0xdbeafe : 0x1e293b,
    emissive: new THREE.Color(isDarkTheme() ? initPal[0] : initPal[2]),
    emissiveIntensity: isDarkTheme() ? 0.65 : 0.25,
    metalness: 0.8,
    roughness: 0.22,
  });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
  const shardData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < SHARD_COUNT; i++) {
    const angle = (i / SHARD_COUNT) * Math.PI * 2;
    const radius = 4.7 + Math.random() * 5.6;
    const ySpread = (Math.random() - 0.5) * 6.5;
    const speed = (0.12 + Math.random() * 0.24) * (Math.random() > 0.5 ? 1 : -1);
    const scale = 0.45 + Math.random() * 1.1;
    shardData.push({ angle, radius, ySpread, speed, scale, phase: Math.random() * Math.PI * 2 });
  }
  coreGroup.add(shardMesh);

  // --- 8. LAYER 5: INFINITE 3D VOLUMETRIC WARP TUNNEL (36 HEXAGONAL PORTAL RINGS) ---
  const TUNNEL_COUNT = 36;
  const TUNNEL_SPAN = 160;
  const tunnelGeo = new THREE.TorusGeometry(11.6, 0.042, 8, 6);
  const tunnelMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme() ? initPal[0] : initPal[2],
    transparent: true,
    opacity: isDarkTheme() ? 0.22 : 0.16,
    blending: isDarkTheme() ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false,
  });
  const tunnelMesh = new THREE.InstancedMesh(tunnelGeo, tunnelMat, TUNNEL_COUNT);
  scene.add(tunnelMesh);

  // --- 9. LAYER 6: DUAL PROCEDURAL GLSL TOPOGRAPHIC ENERGY TERRAINS ---
  const terrainGeo = new THREE.PlaneGeometry(170, 170, isMobile() ? 52 : 90, isMobile() ? 52 : 90);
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
        float flow = uTime * 0.52 + uVelocity * 0.015;
        float elev = snoise(vec3(pos.x * 0.055, pos.y * 0.055 - flow * 0.28, uTime * 0.12)) * 2.3
                   + snoise(vec3(pos.x * 0.14, pos.y * 0.14 - flow * 0.5, 1.7)) * 0.7;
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
        float pattern = max(line * 0.52, contour * 0.85);

        float distFade = 1.0 - smoothstep(14.0, 80.0, vDist);
        vec3 col = mix(uAccentA, uAccentB, smoothstep(-1.5, 2.2, vElev));
        col = mix(col, vec3(0.12, 0.16, 0.24), uLightMode * 0.35);
        float alpha = pattern * distFade * mix(0.42, 0.30, uLightMode);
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

  // --- 10. LAYER 7: 10,000-PARTICLE GPU NEBULA & HYPERSPACE STARFIELD ---
  const PARTICLE_COUNT = isMobile() ? 3800 : 10000;
  const pPos = new Float32Array(PARTICLE_COUNT * 3);
  const pScale = new Float32Array(PARTICLE_COUNT);
  const pSeed = new Float32Array(PARTICLE_COUNT);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    const arm = i % 3;
    const t = Math.random();
    const radius = 3.5 + Math.pow(t, 0.72) * 46.0;
    const theta = arm * ((Math.PI * 2) / 3) + radius * 0.24 + (Math.random() - 0.5) * 1.4;
    pPos[i3] = Math.cos(theta) * radius;
    pPos[i3 + 1] = (Math.random() - 0.5) * 28.0;
    pPos[i3 + 2] = (Math.random() - 0.5) * 150.0 - 25.0;
    pScale[i] = 0.5 + Math.random() * 2.2;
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
    blending: isDarkTheme() ? THREE.AdditiveBlending : THREE.NormalBlending,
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

        float drift = mod(pos.z + uTime * 2.4 + abs(uVelocity) * 0.14 + 90.0, 150.0) - 90.0;
        pos.z = drift;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float sizeBoost = 1.0 + clamp(abs(uVelocity) * 0.025, 0.0, 1.8);
        gl_PointSize = aScale * sizeBoost * (150.0 / max(1.0, -mvPosition.z));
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
        float glow = pow(1.0 - d * 2.0, 2.1);
        vec3 col = mix(uAccentA, uAccentB, vSeed);
        col = mix(col, vec3(1.0), 0.22 * (1.0 - uLightMode));
        gl_FragColor = vec4(col, glow * vAlpha * mix(0.82, 0.46, uLightMode));
      }
    `,
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // --- 11. DYNAMIC LIGHTING RIG ---
  const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.85);
  scene.add(ambientLight);
  const keyLight = new THREE.PointLight(isDarkTheme() ? initPal[0] : initPal[2], 45, 50);
  keyLight.position.set(8, 6, 10);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(isDarkTheme() ? initPal[1] : initPal[3], 38, 50);
  rimLight.position.set(-9, -4, 6);
  scene.add(rimLight);

  // --- 12. GSAP SCROLLTRIGGER 3D CAMERA & SHAPE MORPH CHOREOGRAPHY ---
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
    shardSpread: 1.0,
    shapeProgress: 0.0, // 0=TorusKnot, 1=Mobius, 2=DoubleHelix, 3=StarCrystal, 4=Astrolabe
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

    // Hero (0: Torus Knot) -> Selected Work (1: Möbius Ribbon)
    masterTL
      .to(rig, {
        camX: -2.3,
        camY: 1.1,
        camZ: 9.4,
        lookX: -0.4,
        lookY: 0.1,
        lookZ: -5.5,
        roll: 0.11,
        coreX: isMobile() ? 0 : -3.1,
        coreY: -0.2,
        coreZ: -2.4,
        coreScale: 1.12,
        shardSpread: 1.45,
        shapeProgress: 1.0,
        tunnelOffset: 36,
        duration: 1.2,
        ease: 'none',
      })
      // Selected Work (1: Möbius Ribbon) -> About (2: Double-Helix Lattice)
      .to(rig, {
        camX: 3.3,
        camY: -0.7,
        camZ: 10.6,
        lookX: 0.4,
        lookY: 0.2,
        lookZ: -1.5,
        roll: -0.09,
        coreX: isMobile() ? 0 : 2.8,
        coreY: 0.3,
        coreZ: -1.2,
        coreScale: 0.98,
        shardSpread: 1.22,
        shapeProgress: 2.0,
        tunnelOffset: 72,
        duration: 1.0,
        ease: 'none',
      })
      // About (2: Double-Helix Lattice) -> Skills (3: 3D Superformula Star Crystal)
      .to(rig, {
        camX: 0.0,
        camY: 3.4,
        camZ: 11.6,
        lookX: 0.0,
        lookY: -1.0,
        lookZ: -7.5,
        roll: 0.04,
        coreX: 0.0,
        coreY: -0.6,
        coreZ: -3.8,
        coreScale: 1.18,
        shardSpread: 1.75,
        shapeProgress: 3.0,
        tunnelOffset: 110,
        duration: 1.0,
        ease: 'none',
      })
      // Skills (3: Star Crystal) -> Contact (4: Lissajous Astrolabe Ring)
      .to(rig, {
        camX: 0.0,
        camY: 0.2,
        camZ: 9.8,
        lookX: 0.0,
        lookY: 0.0,
        lookZ: 0.0,
        roll: 0.0,
        coreX: isMobile() ? 0 : 2.6,
        coreY: 0.0,
        coreZ: -0.6,
        coreScale: 1.06,
        shardSpread: 1.05,
        shapeProgress: 4.0,
        tunnelOffset: 148,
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
  }

  // --- 13. THEME-AWARE PROJECT PALETTE & LIGHT/DARK TRANSITIONS ---
  function syncPalette(index, duration = 0.85) {
    activeProjectIndex = index;
    const dark = isDarkTheme();
    const pair = PROJECT_PALETTES[index % PROJECT_PALETTES.length] || PROJECT_PALETTES[0];
    const colA = new THREE.Color(dark ? pair[0] : pair[2]);
    const colB = new THREE.Color(dark ? pair[1] : pair[3]);

    if (hasGSAP) {
      window.gsap.to(sharedUniforms.uAccentA.value, { r: colA.r, g: colA.g, b: colA.b, duration, ease: 'power2.out' });
      window.gsap.to(sharedUniforms.uAccentB.value, { r: colB.r, g: colB.g, b: colB.b, duration, ease: 'power2.out' });
      window.gsap.to(tunnelMat.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(shardMat.emissive, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(gyroRings[0].material.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(gyroRings[1].material.color, { r: colB.r, g: colB.g, b: colB.b, duration });
      window.gsap.to(keyLight.color, { r: colA.r, g: colA.g, b: colA.b, duration });
      window.gsap.to(rimLight.color, { r: colB.r, g: colB.g, b: colB.b, duration });
    } else {
      sharedUniforms.uAccentA.value.copy(colA);
      sharedUniforms.uAccentB.value.copy(colB);
      tunnelMat.color.copy(colA);
      shardMat.emissive.copy(colA);
    }
  }

  function applyThemeTransition() {
    const dark = isDarkTheme();
    const targetBg = dark ? darkBg : lightBg;
    renderer.toneMappingExposure = dark ? 1.15 : 1.02;
    scene.fog.density = dark ? 0.022 : 0.015;

    if (hasGSAP) {
      window.gsap.to(scene.background, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.6 });
      window.gsap.to(scene.fog.color, { r: targetBg.r, g: targetBg.g, b: targetBg.b, duration: 0.6 });
      window.gsap.to(sharedUniforms.uLightMode, { value: dark ? 0.0 : 1.0, duration: 0.6 });
    } else {
      scene.background.copy(targetBg);
      scene.fog.color.copy(targetBg);
      sharedUniforms.uLightMode.value = dark ? 0.0 : 1.0;
    }

    const blend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    auraMat.blending = blend;
    tunnelMat.blending = blend;
    particleMat.blending = blend;
    gyroRings.forEach((r) => {
      r.material.blending = blend;
      r.material.opacity = dark ? 0.44 : 0.3;
      r.material.needsUpdate = true;
    });
    tunnelMat.opacity = dark ? 0.22 : 0.16;
    shardMat.color.setHex(dark ? 0xdbeafe : 0x1e293b);
    shardMat.emissiveIntensity = dark ? 0.65 : 0.25;
    auraMat.needsUpdate = true;
    tunnelMat.needsUpdate = true;
    particleMat.needsUpdate = true;

    syncPalette(activeProjectIndex, 0.6);
  }

  document.addEventListener('projectscenechange', (e) => syncPalette(Number(e.detail) || 0, 0.85));
  document.addEventListener('themechange', applyThemeTransition);

  // --- 14. INTERACTIVE POINTER & RESIZE ---
  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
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
    } else if (!reducedMotion.matches) {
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

    if (!reducedMotion.matches) {
      elapsed += dt;
    }

    const ease = 1 - Math.exp(-dt * 7.5);
    smoothPointerX += (pointerX - smoothPointerX) * ease;
    smoothPointerY += (pointerY - smoothPointerY) * ease;
    smoothVelocity += (scrollVelocity - smoothVelocity) * (1 - Math.exp(-dt * 9.0));
    scrollVelocity *= 0.92;

    sharedUniforms.uTime.value = elapsed;
    sharedUniforms.uVelocity.value = smoothVelocity;
    sharedUniforms.uShapeProgress.value = rig.shapeProgress;
    sharedUniforms.uPointer.value.set(smoothPointerX, smoothPointerY);

    // Dynamic FOV kick proportional to Lenis scroll velocity
    const targetFov = 54 + Math.min(13, Math.abs(smoothVelocity) * 0.24);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * ease;
      camera.updateProjectionMatrix();
    }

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

    // Morphing Parametric Sculpture & Aura
    coreGroup.position.set(rig.coreX, rig.coreY + Math.sin(elapsed * 0.85) * 0.16, rig.coreZ);
    const spinY = elapsed * 0.22 + smoothPointerX * 0.38;
    const spinX = elapsed * 0.13 - smoothPointerY * 0.26;
    morphMesh.scale.setScalar(rig.coreScale);
    morphMesh.rotation.set(spinX, spinY, 0);
    morphWireMesh.scale.setScalar(rig.coreScale * 1.015);
    morphWireMesh.rotation.set(spinX, spinY, 0);
    auraPoints.scale.setScalar(rig.coreScale);
    auraPoints.rotation.set(spinX, spinY, 0);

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

    if (!reducedMotion.matches) {
      requestTick();
    }
  }

  function requestTick() {
    if (!rafId && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  applyThemeTransition();
  renderFrame(performance.now());
})();
