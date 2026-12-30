/* Flyby worlds. Each world is a lit sphere worked out per pixel on the graphics
 * chip: it has a surface that turns, a day side and a night side, and a small
 * gloss where the light lands. The colours are still the chart's own inks, in
 * flat steps, so a world looks printed rather than photographed.
 *
 * Nothing here affects play: a world's edge is still exactly its circle.
 * If the chip can't do it, FlybyPlanets.ok is false and app.js draws flat discs. */
(function (root) {
  'use strict';

  var CELL = 384, COLS = 3, ROWS = 2;
  var glc = document.createElement('canvas');
  glc.width = CELL * COLS; glc.height = CELL * ROWS;
  var gl = null, prog = null, loc = {};
  try {
    gl = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  } catch (err) { gl = null; }

  var VERT = [
    'attribute vec2 aPos;',
    'uniform float uM;',
    'varying vec2 vP;',
    'void main() { vP = vec2(aPos.x, -aPos.y) * uM; gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var FRAG = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec2 vP;',
    'uniform float uTime, uSeed, uKind, uPx, uKey;',
    'uniform vec3 uBase, uInk, uPaper;',
    '',
    'float hash(vec3 p) {',
    '  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));',
    '  p *= 17.0;',
    '  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));',
    '}',
    'float noise(vec3 x) {',
    '  vec3 i = floor(x), f = fract(x);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),',
    '             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);',
    '}',
    'float fbm(vec3 p) {',
    '  float a = 0.5, s = 0.0;',
    '  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec3(11.3, 4.1, 7.7); a *= 0.5; }',
    '  return s;',
    '}',
    '// Distance to the nearest of a scatter of points: where the craters go.',
    'vec2 pits(vec3 p) {',
    '  vec3 i = floor(p), f = fract(p);',
    '  float best = 9.0, size = 0.0;',
    '  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {',
    '    vec3 c = vec3(float(x), float(y), float(z));',
    '    vec3 o = vec3(hash(i + c), hash(i + c + 31.7), hash(i + c + 67.3));',
    '    float d = length(c + o - f);',
    '    if (d < best) { best = d; size = hash(i + c + 97.1); }',
    '  }',
    '  return vec2(best, size);',
    '}',
    '',
    'void main() {',
    '  vec2 p = vP;',
    '  float r = length(p), aa = 1.6 / uPx;',
    '  vec3 L = normalize(vec3(-0.52, -0.62, 0.58));',
    '  vec4 outc = vec4(0.0);',
    '',
    '  // A ringed world: the ring is a flat disc seen at a slant.',
    '  float ring = 0.0, front = 0.0;',
    '  vec3 ringCol = uPaper;',
    '  if (uKind > 0.5 && uKind < 1.5) {',
    '    vec2 e = vec2(p.x * 0.921 - p.y * 0.389, p.x * 0.389 + p.y * 0.921);',
    '    float rho = length(vec2(e.x, e.y * 3.4)), ra = aa * 2.2;',
    '    float inner = smoothstep(1.36, 1.36 + ra, rho) * (1.0 - smoothstep(1.66, 1.66 + ra, rho));',
    '    float outer = smoothstep(1.74, 1.74 + ra, rho) * (1.0 - smoothstep(1.92, 1.92 + ra, rho));',
    '    ring = max(inner, outer * 0.75);',
    '    ringCol = mix(uPaper, uBase, inner * 0.28 * step(0.5, fract(rho * 9.0)));',
    '    front = step(0.0, e.y);',
    '    outc = vec4(ringCol * ring, ring) * (1.0 - front);',
    '  }',
    '',
    '  float disc = 1.0 - smoothstep(1.0 - aa, 1.0, r);',
    '  if (disc > 0.0) {',
    '    float z = sqrt(max(0.0, 1.0 - r * r));',
    '    vec3 n = vec3(p, z);',
    '    // Lean the axis a little, then turn about it.',
    '    vec3 q = vec3(n.x * 0.94 - n.y * 0.342, n.x * 0.342 + n.y * 0.94, n.z);',
    '    float ang = uTime * 0.11 + uSeed * 6.2832, ca = cos(ang), sa = sin(ang);',
    '    vec3 s = vec3(q.x * ca + q.z * sa, q.y, -q.x * sa + q.z * ca);',
    '    vec3 o = vec3(uSeed * 17.0, uSeed * 5.0, uSeed * 29.0);',
    '    float dark = 0.0, light = 0.0, deep = 0.0;',
    '    float sx = 3.5 / uPx;   // how soft an edge on the surface is',
    '',
    '    if (uKind < 0.5) {',
    '      // Land and sea, and a pale cap at each pole.',
    '      float f = fbm(s * 2.1 + o);',
    '      dark = smoothstep(0.5, 0.5 + sx, f);',
    '      deep = smoothstep(0.62, 0.62 + sx, f);',
    '      light = smoothstep(0.78, 0.78 + sx * 2.0, abs(s.y) + (f - 0.5) * 0.25);',
    '      dark *= 1.0 - light;',
    '    } else if (uKind < 1.5) {',
    '      // Soft belts, as on a ringed giant.',
    '      float w = fbm(s * 2.4 + o);',
    '      float b = sin((s.y + (w - 0.5) * 0.22) * 8.5 + uSeed * 9.0);',
    '      dark = smoothstep(0.25, 0.25 + sx * 6.0, b);',
    '      light = smoothstep(0.55, 0.55 + sx * 6.0, -b) * 0.7;',
    '    } else if (uKind < 2.5) {',
    '      // Belts that wander, a narrow pale stripe, and one long storm.',
    '      float w2 = fbm(vec3(s.x * 2.2, s.y * 5.0, s.z * 2.2) + o);',
    '      float lat = s.y + (w2 - 0.5) * 0.3;',
    '      float b2 = sin(lat * 11.0 + uSeed * 9.0);',
    '      dark = smoothstep(0.1, 0.1 + sx * 8.0, b2);',
    '      deep = smoothstep(0.8, 0.8 + sx * 8.0, b2);',
    '      light = smoothstep(0.86, 0.86 + sx * 8.0, sin(lat * 11.0 + uSeed * 9.0 + 3.6));',
    '      vec2 st = vec2(atan(s.x, s.z) - 0.6, (s.y - 0.34) * 3.0);',
    '      float storm = 1.0 - smoothstep(0.3, 0.3 + sx * 3.0, length(st));',
    '      light = max(light, storm); dark *= 1.0 - storm; deep *= 1.0 - storm;',
    '    } else {',
    '      // Craters: a dark floor and a pale lip on the side the light catches.',
    '      vec2 c = pits(s * 2.6 + o);',
    '      float size = 0.16 + c.y * 0.2;',
    '      dark = 1.0 - smoothstep(size, size + sx * 2.6, c.x);',
    '      vec2 c2 = pits((s + L * 0.035) * 2.6 + o);',
    '      float lip = 1.0 - smoothstep(size + 0.05, size + 0.05 + sx * 2.6, c2.x);',
    '      light = clamp(lip - dark, 0.0, 1.0) * 0.8;',
    '      float m = fbm(s * 3.3 + o);',
    '      deep = smoothstep(0.6, 0.6 + sx, m) * (1.0 - dark) * 0.5;',
    '    }',
    '',
    '    vec3 col = uBase;',
    '    col = mix(col, uInk, 0.17 * dark + 0.12 * deep);',
    '    col = mix(col, uPaper, 0.42 * light);',
    '',
    '    // Day and night, in two flat steps, with the faintest halftone where they meet.',
    '    float ndl = dot(n, L);',
    '    float dots = (sin(gl_FragCoord.x * 1.9 + gl_FragCoord.y * 1.9) * sin(gl_FragCoord.x * 1.9 - gl_FragCoord.y * 1.9)) * 0.045;',
    '    float dusk = 1.0 - smoothstep(0.2 - aa, 0.2 + aa, ndl + dots);',
    '    float night = 1.0 - smoothstep(-0.16 - aa, -0.16 + aa, ndl + dots);',
    '    col = mix(col, uInk, 0.15 * dusk + 0.2 * night);',
    '',
    '    // A lit edge on the day side, and the gloss.',
    '    float edge = smoothstep(0.86, 0.98, r) * smoothstep(0.25, 0.6, ndl);',
    '    col = mix(col, uPaper, 0.22 * edge);',
    '    vec3 h = normalize(L + vec3(0.0, 0.0, 1.0));',
    '    float spec = pow(max(dot(n, h), 0.0), 46.0);',
    '    col = mix(col, uPaper, 0.46 * smoothstep(0.3, 0.95, spec));',
    '',
    '    // The paper keyline, so a world never hides in the ground.',
    '    float key = uKey * smoothstep(1.0 - aa - 3.0 / uPx, 1.0 - 3.0 / uPx, r);',
    '    col = mix(col, uPaper, key);',
    '',
    '    outc = vec4(col * disc, disc) + outc * (1.0 - disc);',
    '  }',
    '',
    '  // The near half of the ring passes in front.',
    '  if (ring > 0.0 && front > 0.5) outc = vec4(ringCol * ring, ring) + outc * (1.0 - ring);',
    '  gl_FragColor = outc;',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    return sh;
  }

  var ok = false;
  if (gl) {
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var at = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      ['uM', 'uTime', 'uSeed', 'uKind', 'uPx', 'uKey', 'uBase', 'uInk', 'uPaper'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      ok = true;
    } catch (err2) {
      ok = false;
      root.FlybyPlanetsError = String(err2 && err2.message || err2);
    }
    glc.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); api.ok = false; });
  }

  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function reach(b) { return b.kind === 1 ? 2.06 : 1.05; }   // how far past its radius a world is drawn

  /* Paint these worlds into a 2D context that is already in chart units.
   * seconds turns them; px is device pixels per chart unit, for sharpness. */
  function paint(g, bodies, e, seconds, px) {
    if (!api.ok) return false;
    var n = Math.min(bodies.length, COLS * ROWS), i, b, m, size, cx, cy, base;
    var ink = rgb(e.ink), paper = rgb(e.fg);
    gl.viewport(0, 0, glc.width, glc.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(loc.uInk, ink[0], ink[1], ink[2]);
    gl.uniform3f(loc.uPaper, paper[0], paper[1], paper[2]);
    gl.uniform1f(loc.uTime, seconds);
    var sizes = [];
    for (i = 0; i < n; i++) {
      b = bodies[i]; m = reach(b);
      size = Math.max(16, Math.min(CELL, Math.ceil(2 * m * b.r * px)));
      sizes.push(size);
      cx = (i % COLS) * CELL; cy = Math.floor(i / COLS) * CELL;
      base = rgb([e.fg, e.a, e.b][b.tint % 3]);
      gl.viewport(cx, cy, size, size);
      gl.uniform1f(loc.uM, m);
      gl.uniform1f(loc.uPx, size / (2 * m));
      gl.uniform1f(loc.uKind, b.kind);
      gl.uniform1f(loc.uKey, b.tint % 3 !== 0 ? 1 : 0);
      gl.uniform1f(loc.uSeed, ((b.x * 12.9898 + b.y * 78.233) % 1 + 1) % 1);
      gl.uniform3f(loc.uBase, base[0], base[1], base[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    for (i = 0; i < n; i++) {
      b = bodies[i]; m = reach(b); size = sizes[i];
      cx = (i % COLS) * CELL; cy = Math.floor(i / COLS) * CELL;
      g.drawImage(glc, cx, glc.height - cy - size, size, size, b.x - m * b.r, b.y - m * b.r, 2 * m * b.r, 2 * m * b.r);
    }
    return true;
  }

  var api = { ok: ok, paint: paint, max: COLS * ROWS };
  root.FlybyPlanets = api;
})(typeof self !== 'undefined' ? self : this);
