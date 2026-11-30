/* Every chapter shares a ribbon mesh. Corresponding vertices and normals allow
   uninterrupted, reversible morphs, including when the visitor skips a chapter. */
(() => {
  'use strict';
  const tau = Math.PI * 2;
  const bands = 6, rows = 14, steps = 160;
  const chapters = [
    { anchor: '#home', yaw: -0.28, pitch: 0.47, roll: -0.34, distance: 8.2, origin: 0.46 },
    { anchor: '#projects', yaw: 0.46, pitch: 0.89, roll: -0.20, distance: 8.0, origin: 0.42 },
    { anchor: '#project-gallery', yaw: -0.67, pitch: 0.35, roll: -0.11, distance: 8.1, origin: 0.55 },
    { anchor: '#about', yaw: 0.44, pitch: -0.12, roll: -0.32, distance: 8.2, origin: 0.46 },
    { anchor: '#skills', yaw: -0.53, pitch: 0.47, roll: 0.10, distance: 8.4, origin: 0.44 },
    { anchor: '#contact', yaw: 0.1, pitch: -0.4, roll: 0.32, distance: 8.3, origin: 0.43 }
  ];

  // Curved metal vanes, routed buses, rack frames, intertwined strands,
  // exploded chip substrates, and outgoing wavefronts.
  function surface(chapter, band, u, v) {
    const a = tau * u, layer = band - 2.5;
    switch (chapter) {
      case 0: {
        const edge = (layer + (v - 0.5) * 0.94) / 2.9;
        const twist = a * 2 + 0.6;
        const radius = 2.02 + 0.25 * Math.sin(3 * a) + edge * Math.cos(twist) * 1.03;
        return [radius * Math.cos(a), radius * Math.sin(a), 0.77 * Math.sin(2 * a - 0.5) + edge * Math.sin(twist)];
      }
      case 1: {
        const lane = layer * 0.73 + (v - 0.5) * 0.52;
        const turn = Math.max(0, Math.min(1.35, u * 8.8 - 2.6 - band * 0.27));
        const bend = Math.max(0, Math.min(0.83, u * 8.8 - 6.1 + band * 0.13));
        return [(u - 0.5) * 8.2, lane + turn - bend - 0.46, 0.72 * Math.sin(band * 1.7) + turn * 0.27];
      }
      case 2: {
        // Rounded rectangular equipment frames in a receding assembly.
        const c = Math.cos(a), s = Math.sin(a);
        const rim = 0.88 + v * 0.12;
        return [2.25 * rim * Math.sign(c) * Math.pow(Math.abs(c), 0.42),
          1.38 * rim * Math.sign(s) * Math.pow(Math.abs(s), 0.42), layer * 0.83 + 0.16 * v];
      }
      case 3: {
        const turn = a * 1.18 + Math.floor(band / 2) * tau / 3 + (band % 2) * 0.27 + v * 0.23;
        const radius = 1.13 + 0.35 * Math.sin(u * Math.PI) + v * 0.19;
        return [Math.cos(turn) * radius, (u - 0.5) * 6.7, Math.sin(turn) * radius];
      }
      case 4: {
        const c = Math.cos(a), s = Math.sin(a);
        const rim = 0.15 + 0.85 * v;
        return [2.18 * rim * Math.sign(c) * Math.pow(Math.abs(c), 0.27),
          layer * 0.62 + 0.09 * Math.cos(3 * a) * v,
          1.78 * rim * Math.sign(s) * Math.pow(Math.abs(s), 0.27)];
      }
      default: {
        const radius = 0.36 + band * 0.51 + v * 0.19;
        return [radius * Math.cos(a), radius * Math.sin(a),
          1.72 - radius * 0.92 + 0.22 * Math.sin(a * 3 + radius * 1.8)];
      }
    }
  }

  const index = (band, row, step) => (band * (rows + 1) + row) * (steps + 1) + step;
  const count = index(bands, 0, 0);
  const coordinates = new Float32Array(count * 3);
  const triangles = [], filaments = [], packets = [];
  const targets = chapters.map(() => new Float32Array(count * 6));
  for (let b = 0; b < bands; b++) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= steps; i++) {
        const vertex = index(b, j, i);
        const u = i / steps, v = j / rows;
        coordinates.set([u, v, b], vertex * 3);
        if (i < steps) filaments.push(vertex, vertex + 1);
        if (i < steps && j < rows) {
          const next = vertex + steps + 1;
          triangles.push(vertex, next, vertex + 1, vertex + 1, next, next + 1);
        }
        if (j === 1 || j === rows - 1) packets.push(vertex);
        targets.forEach((data, chapter) => {
          const p = surface(chapter, b, u, v);
          const h = surface(chapter, b, u + 0.0001, v);
          const k = surface(chapter, b, u, v + 0.0001);
          const dx = h[0]-p[0], dy = h[1]-p[1], dz = h[2]-p[2];
          const ex = k[0]-p[0], ey = k[1]-p[1], ez = k[2]-p[2];
          const nx = dy*ez-dz*ey, ny = dz*ex-dx*ez, nz = dx*ey-dy*ex;
          const len = Math.hypot(nx, ny, nz) || 1;
          data.set([p[0], p[1], p[2], nx/len, ny/len, nz/len], vertex * 6);
        });
      }
    }
  }

  // These much larger trajectories traverse the viewport independently of the sculpture.
  function trajectory(ch, track, t) {
    const a = t * tau, n = track / 7, r = 3.6 + n * 2.7;
    if (ch === 1 || ch === 4) {
      const turn = Math.max(0, Math.min(2.35, t * 16 - 7 + n * 2.7));
      return [(t-0.5)*20, -2.9+n*1.4+turn, -2.4+n*3.1];
    }
    if (ch === 3) return [Math.cos(a*1.2+n)*r, (t-0.5)*13, Math.sin(a*1.2+n)*r*0.6];
    if (ch === 2) return [(n-0.5)*13, 1.6*Math.cos(a+n)-1.2, (t-0.5)*16];
    return [Math.cos(a+n*0.32)*r*1.46, Math.sin(a)*r*(ch === 5 ? 0.85 : 0.42),
      Math.sin(a+n)*r*0.77-1.6];
  }

  window.portfolioGeometry = {chapters, bands, rows, steps, index, coordinates, targets, trajectory, surface,
    triangles: new Uint16Array(triangles), filaments: new Uint16Array(filaments), packets: new Uint16Array(packets)};
})();
