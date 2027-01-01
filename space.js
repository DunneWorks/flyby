/* Flyby's sky. One pass on the graphics chip draws the stars and every world with real
 * light: a day side and a night side, cloud bands, rings that cast a shadow and are
 * shadowed in turn. It is drawn once for each system and then holds still.
 *
 * Nothing here affects play: a world's edge is still exactly its circle. If the chip
 * can't do it, FlybySpace.ok is false and app.js draws flat discs on a dark ground. */
(function (root) {
  'use strict';
  var MAX = 6;
  var glc = document.createElement('canvas'), gl = null, prog = null, loc = {}, ok = false;
  var soft = document.createElement('canvas'), glow = document.createElement('canvas'), wide = document.createElement('canvas');
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uDpr; uniform float uSeed; uniform vec3 uL; uniform vec3 uG;',
    'uniform vec4 uB[6]; uniform vec4 uP[6];',
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }',
    'float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }',
    'float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(hash(vec2(i, 3.7)), hash(vec2(i + 1., 3.7)), f); }',

    // the sky: three layers of stars, most of them faint, and a dim band of unresolved ones
    'vec3 sky(vec2 px){',
    '  vec2 q0 = px / uRes; vec3 c = uG * (.46 + .5 * smoothstep(1.25, -.1, length(q0 - vec2(.28, .3)))) + vec3(.006, .007, .011);',
    '  vec2 q = px / uRes.y; float band = exp(-pow((q.y - .28 - q.x * .55 - .12 * sin(q.x * 3.)) / .26, 2.));',
    '  float dust = fbm(q * 3.2 + uSeed) * fbm(q * 9. - uSeed);',
    '  c += band * (vec3(.085, .08, .10) * dust * 1.2 + vec3(.012, .013, .02));',
    '  c -= band * .035 * smoothstep(.5, .75, fbm(q * 5.5 + 3. + uSeed));',
    '  for (int k = 0; k < 3; k++) {',
    '    float sc = (k == 0 ? 7. : (k == 1 ? 17. : 43.)) * uDpr;',
    '    vec2 g = px / sc + float(k) * 31.7 + uSeed, id = floor(g), f = fract(g);',
    '    float h = hash(id);',
    '    vec2 o = .15 + .7 * vec2(hash(id + 3.1), hash(id + 9.7));',
    '    float d = length(f - o) * sc / uDpr;',
    '    float mag = pow(h, k == 0 ? 44. : (k == 1 ? 30. : 15.)) * (k == 0 ? .8 : (k == 1 ? 1.1 : 1.5));',
    '    mag *= 1. + band * (k == 0 ? 1.6 : .3);',
    '    float rad = k == 2 ? .85 + .8 * h : .8;',
    '    vec3 tint = mix(vec3(.72, .82, 1.), vec3(1., .86, .7), hash(id + 5.5));',
    '    c += tint * mag * exp(-d * d / (rad * rad)) ;',
    '  }',
    '  return c;',
    '}',

    // how much ring there is at a distance from the centre (in world radii)
    'float ringAt(float rho, float seed){',
    '  float a = smoothstep(1.24, 1.30, rho) * .28 * (1. - smoothstep(1.50, 1.53, rho));',          // thin inner ring
    '  a += smoothstep(1.52, 1.56, rho) * (1. - smoothstep(1.93, 1.955, rho)) * .93;',               // the broad bright one
    '  a += smoothstep(2.015, 2.035, rho) * (1. - smoothstep(2.25, 2.275, rho)) * .7;',              // outer ring, past the gap
    '  a *= 1. - .85 * smoothstep(.012, .0, abs(rho - 2.19));',
    '  a *= .72 + .28 * n1(rho * 46. + seed) ; a *= .86 + .14 * n1(rho * 190. + seed);',
    '  return clamp(a, 0., 1.);',
    '}',

    'vec3 surface(vec3 n, float look, float seed, out float atmo, out vec3 air){',
    '  float lat = asin(clamp(n.y, -1., 1.)), lon = atan(n.x, n.z);',
    '  vec3 c; atmo = 1.; air = vec3(.6, .75, 1.);',
    '  if (look < .5) {',                                                                           // gold giant
    '    float w = fbm(vec2(lon * 1.6 + seed, lat * 5.)) - .5;',
    '    float v = lat * 7.5 + w * 1.1;',
    '    float b = .5 + .5 * sin(v * 2.) * .6 + .22 * sin(v * 5.3 + 1.) + .12 * (fbm(vec2(lon * 5. + seed, lat * 34.)) - .5);',
    '    c = mix(vec3(.60, .47, .30), vec3(.93, .82, .60), clamp(b, 0., 1.));',
    '    c = mix(c, vec3(.78, .70, .56), smoothstep(.9, 1.4, abs(lat)) * .7); air = vec3(1., .86, .62);',
    '  } else if (look < 1.5) {',                                                                   // banded giant with a storm
    '    float w = fbm(vec2(lon * 2.2 + seed, lat * 6.)) - .5;',
    '    float v = lat * 9. + w * 1.6 + .5 * (fbm(vec2(lon * 7. - seed, lat * 22.)) - .5);',
    '    float b = .5 + .42 * sin(v * 2.) + .2 * sin(v * 4.7 + 2.);',
    '    c = mix(vec3(.50, .30, .19), vec3(.90, .83, .72), clamp(b, 0., 1.));',
    '    c = mix(c, vec3(.74, .52, .36), .35 * fbm(vec2(lon * 9. + seed, lat * 60.)));',
    '    vec2 sp = vec2((lon - .25) * 1.0, (lat + .36) * 2.3); float spot = smoothstep(.24, .12, length(sp));',
    '    c = mix(c, vec3(.74, .30, .17), spot * .9); air = vec3(1., .82, .66);',
    '  } else if (look < 2.5) {',                                                                   // blue ice giant
    '    float w = fbm(vec2(lon * 1.5 + seed, lat * 4.));',
    '    c = mix(vec3(.10, .24, .62), vec3(.26, .50, .86), .5 + .5 * sin(lat * 6. + w * 2.));',
    '    c += vec3(.55, .62, .6) * smoothstep(.62, .8, fbm(vec2(lon * 3. + seed, lat * 26.))) * .32;',
    '    vec2 sp = vec2((lon + .3) * 1.1, (lat + .3) * 2.6); c = mix(c, vec3(.05, .12, .36), smoothstep(.2, .1, length(sp)) * .8);',
    '    air = vec3(.45, .65, 1.); atmo = 1.5;',
    '  } else if (look < 3.5) {',                                                                   // rust rock
    '    float h = fbm(n.xy * 2.6 + n.z * 1.3 + seed), h2 = fbm(n.xy * 9. - n.z * 4. + seed);',
    '    c = mix(vec3(.36, .17, .10), vec3(.80, .47, .28), h * 1.25) * (.78 + .44 * h2);',
    '    c = mix(c, vec3(.93, .90, .86), smoothstep(1.12, 1.3, abs(lat) + .25 * h2));',
    '    air = vec3(.95, .62, .42); atmo = .55;',
    '  } else if (look < 4.5) {',                                                                   // grey moon
    '    float h = fbm(n.xy * 3. + n.z * 2. + seed), h2 = fbm(n.xy * 14. + n.z * 6. + seed);',
    '    c = vec3(.56, .55, .53) * (.55 + .5 * h2) * (1. - .5 * smoothstep(.5, .62, h)); atmo = 0.;',
    '  } else {',                                                                                   // pale cyan giant
    '    c = mix(vec3(.52, .78, .80), vec3(.72, .90, .88), .5 + .5 * sin(lat * 3.2 + fbm(vec2(lon, lat * 3.) + seed)));',
    '    air = vec3(.6, .95, .95); atmo = 1.3;',
    '  }',
    '  return c;',
    '}',

    'void main(){',
    '  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  vec3 col = sky(px);',
    '  for (int i = 0; i < 6; i++) {',
    '    float r = uB[i].z * uDpr; if (r <= 0.) continue;',
    '    vec2 q = (px - uB[i].xy * uDpr) / r; q.y = -q.y;',
    '    float len = length(q); if (len > 2.6) continue;',
    '    float seed = uP[i].x, tilt = uP[i].y, ring = uP[i].z, look = uB[i].w;',
    '    float ct = cos(tilt), st = sin(tilt), inc = uP[i].w;',
    '    vec3 Nr = vec3(-st * cos(inc), ct * cos(inc), sin(inc));',                                   // the ring plane, which is also the equator
    '    vec3 ax = Nr, ex = normalize(vec3(ct, st, 0.)), ez = cross(ex, ax);',
    '    float zp = -(Nr.x * q.x + Nr.y * q.y) / Nr.z; vec3 rp = vec3(q, zp); float rho = length(rp);',
    '    float ra = ring > .5 ? ringAt(rho, seed) : 0.;',
    '    float edge = 2.6 * uDpr / r;',
    '    if (len < 1. + edge) {',
    '      float z = sqrt(max(1. - len * len, 0.)); vec3 n = vec3(q, z);',
    '      vec3 nl = vec3(dot(n, ex), dot(n, ax), dot(n, ez));',
    '      float atmo; vec3 air; vec3 c = surface(nl, look, seed, atmo, air);',
    '      float diff = dot(n, uL);',
    '      float lit = smoothstep(-.06 - .05 * atmo, .32, diff) * (.35 + .65 * max(diff, 0.));',
    '      lit *= mix(.72, 1., pow(max(z, 0.), .3));',                                               // darker toward the limb
    '      if (ring > .5) { float t = -dot(Nr, n) / dot(Nr, uL); if (t > 0.) { vec3 s = n + t * uL; lit *= 1. - .8 * ringAt(length(s), seed); } }',
    '      vec3 pc = c * lit * 1.12 + air * atmo * pow(1. - z, 2.6) * .5 * smoothstep(-.1, .5, diff);',
    '      pc = mix(pc, pc * vec3(1.08, .9, .78), atmo * .5 * smoothstep(.3, 0., diff) * smoothstep(-.2, .1, diff));',
    '      pc += c * .012;',
    '      float a = smoothstep(1. + edge * .35, 1. - edge * .65, len);',
    '      col = mix(col, pc, a);',
    '      if (zp < z) ra = 0.;',                                                                   // this bit of ring is behind the world
    '    }',
    '    if (len >= 1.) {',
    '      float atmo; vec3 air; vec3 nn = vec3(q / len, 0.); surface(nn, look, seed, atmo, air);',
    '      col += air * atmo * .5 * exp(-(len - 1.) * r / (2.2 * uDpr + r * .045)) * smoothstep(-.25, .45, dot(nn, uL));',
    '    }',
    '    if (ra > 0.) {',
    '      float proj = dot(rp, uL), perp = length(rp - proj * uL);',
    '      float sh = proj < 0. ? smoothstep(.93, 1.02, perp) : 1.;',
    '      vec3 rc = mix(vec3(.58, .50, .40), vec3(.93, .86, .72), n1(rho * 23. + seed)) * (.9 + .25 * smoothstep(1.5, 1.95, rho));',
    '      float side = sign(dot(Nr, uL)) * sign(Nr.z) > 0. ? 1. : .4;',
    '      col = mix(col, rc * side * (.06 + .94 * sh), ra * (.35 + .65 * sh) + ra * .0);',
    '    }',
    '  }',
    '  col += (noise(px / (1.7 * uDpr) + uSeed * 91.) - .5) * .05 * (.35 + col.g * 1.4);',                                                // film grain
    '  vec2 v = px / uRes - .5; col *= 1. - .45 * dot(v, v);',
    '  gl_FragColor = vec4(pow(max(col, 0.), vec3(.92)), 1.);',
    '}'
  ].join('\n');
  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

  function compile(type, text) {
    var s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function setup() {
    gl = glc.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    if (!hp || hp.precision < 23) return false;                 // the star field needs full floats
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uDpr', 'uSeed', 'uL', 'uG', 'uB[0]', 'uP[0]'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
    return true;
  }
  try { ok = setup(); } catch (err) { ok = false; }
  glc.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); api.ok = false; });
  glc.addEventListener('webglcontextrestored', function () {
    try { api.ok = setup(); } catch (err) { api.ok = false; }
    if (api.ok) window.dispatchEvent(new Event('flyby-sky'));
  });

  function frac(x) { return x - Math.floor(x); }
  // Which kind of world to paint for one of the chart's bodies. The same body always gets the same face.
  function face(b) {
    var seed = frac(Math.sin(b.x * 12.9898 + b.y * 78.233) * 43758.5453), t = (b.tint || 0) % 3, look;
    if (b.kind === 1) look = [0, 5, 0][t];
    else if (b.kind === 2) look = [1, 0, 5][t];
    else if (b.kind === 3) look = t === 1 ? 4 : 3;
    else look = [2, 3, 5][t];
    // A gas giant brings its own rings (core.js): the way they run and how flat they look are part of the level, because the probe crashes in them.
    if (b.giant) return { look: look, seed: 1 + seed * 9, tilt: Math.atan2(-b.ty, b.tx), ring: true, inc: Math.asin(b.tk) };   // the painter counts the tilt the other way round from the chart, whose y runs down
    return { look: look, seed: 1 + seed * 9, tilt: (seed - 0.5) * 0.9, ring: b.kind === 1, inc: 0.26 + frac(seed * 7.3) * 0.2 };
  }

  /* Paint the sky and these worlds over the whole of a 2D canvas. bodies are in that
   * canvas's CSS pixels: {x, y, r, kind, tint}. dpr is device pixels per CSS pixel. */
  function paint(g, w, h, dpr, bodies, seed, ground) {
    if (!api.ok) return false;
    var W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (glc.width !== W || glc.height !== H) { glc.width = W; glc.height = H; }
    var B = new Float32Array(MAX * 4), P = new Float32Array(MAX * 4), n = Math.min(bodies.length, MAX), i, b, f;
    for (i = 0; i < n; i++) {
      b = bodies[i]; f = face(b);
      B.set([b.x, b.y, b.r, f.look], i * 4);
      P.set([f.seed, f.tilt, f.ring ? 1 : 0, f.inc], i * 4);
    }
    var L = [-0.78, 0.4, 0.36], m = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
    gl.viewport(0, 0, W, H);
    gl.uniform2f(loc.uRes, W, H);
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform1f(loc.uSeed, 1 + (seed % 97) * 0.37);
    gl.uniform3f(loc.uL, L[0] / m, L[1] / m, L[2] / m);
    // the colour of the sky's ground, as [r, g, b] from 0 to 1; near black if none is given
    var G = ground || [0.01, 0.012, 0.02];
    gl.uniform3f(loc.uG, G[0], G[1], G[2]);
    gl.uniform4fv(loc['uB[0]'], B);
    gl.uniform4fv(loc['uP[0]'], P);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    var cw = g.canvas.width, ch = g.canvas.height;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(glc, 0, 0, W, H, 0, 0, cw, ch);
    // A lens, not a ruler: lay a softened copy back over the sharp one, then let the
    // bright parts spill a little light, as they do on film.
    soft.width = Math.max(2, Math.round(cw / 2)); soft.height = Math.max(2, Math.round(ch / 2));
    var sg = soft.getContext('2d'); sg.imageSmoothingEnabled = true; sg.drawImage(glc, 0, 0, W, H, 0, 0, soft.width, soft.height);
    glow.width = Math.max(2, Math.round(cw / 7)); glow.height = Math.max(2, Math.round(ch / 7));
    var gg = glow.getContext('2d'); gg.imageSmoothingEnabled = true; gg.drawImage(soft, 0, 0, glow.width, glow.height);
    wide.width = Math.max(2, Math.round(cw / 20)); wide.height = Math.max(2, Math.round(ch / 20));
    var wg = wide.getContext('2d'); wg.imageSmoothingEnabled = true; wg.drawImage(glow, 0, 0, wide.width, wide.height);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalAlpha = 0.62; g.drawImage(soft, 0, 0, cw, ch);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.34; g.drawImage(glow, 0, 0, cw, ch);
    g.globalAlpha = 0.3; g.drawImage(wide, 0, 0, cw, ch);
    g.restore();
    return true;
  }

  var api = { ok: ok, paint: paint, max: MAX, face: face };
  root.FlybySpace = api;
})(typeof self !== 'undefined' ? self : this);
