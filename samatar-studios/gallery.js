/* Samatar Studios · the gallery walk.
   Needs three.js (global THREE) and pictures.js (window.SAMATAR).
   This file is the source: edit it directly. */
(function () {
  'use strict';

  var THREE = window.THREE, DATA = window.SAMATAR;
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage');

  function webglOK() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }
  if (!THREE || !DATA || !webglOK()) { plainPage(); return; }

  /* ───────── numbers ───────── */
  var EYE = 1.62;            // eye height, metres
  var RH = 4.3;              // room height
  var INK = '#200603', RED = '#ff0000', PAPER = '#f4ede2';
  var ROOM_IDS = ['portraits', 'brands', 'travel'];
  var FOY = { W: 10, D: 8, doorX: [-2.9, 0, 2.9], doorW: 1.5, doorH: 2.62, wallT: 0.5 };
  var ENT = { W: 2.0, H: 2.8, T: 0.5 };
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeIO(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function damp(a, b, k, dt) { return a + (b - a) * (1 - Math.exp(-k * dt)); }
  function angDiff(a, b) { var d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function angLerp(a, b, t) { return a + angDiff(a, b) * t; }
  function V(x, y, z) { return new THREE.Vector3(x, y, z); }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ───────── renderer ───────── */
  var renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(new THREE.Color('#050102'), 1);
  var maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(50, 1, 0.05, 140);
  camera.rotation.order = 'YXZ';
  scene.add(new THREE.HemisphereLight(0xfff0e8, 0x2a0c10, 1.0));
  var keyLight = new THREE.DirectionalLight(0xfff4ea, 1.5);
  keyLight.position.set(1.5, 6, 4);
  scene.add(keyLight);

  var view = { w: 1, h: 1, aspect: 1, vfov: 50, tanV: 0, tanH: 0, narrow: false, small: false };

  /* ───────── canvases and textures ───────── */
  function cv(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
    return c;
  }
  function tex(c) {
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  var FONT = { display: 'Shrikhand, "Bitter", Georgia, serif', text: 'Bitter, Georgia, serif', mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace' };

  var NOISE = (function () {
    var c = cv(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256), r = rng(7);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = 128 + (r() - 0.5) * 80;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return c;
  })();

  /* a fine grain plus soft blotches, the way painted plaster catches light */
  function plaster(x, w, h, fine, coarse) {
    x.save();
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = fine;
    x.fillStyle = x.createPattern(NOISE, 'repeat');
    x.fillRect(0, 0, w, h);
    x.restore();
    if (coarse) mottle(x, w, h, coarse, Math.round(w * 3 + h));
  }
  /* soft uneven patches, so a big wall is never one flat colour */
  function mottle(x, w, h, amt, seed) {
    var r = rng(seed), n = Math.round(w * h / 7000);
    x.save(); x.globalCompositeOperation = 'soft-light';
    for (var i = 0; i < n; i++) {
      var cx = r() * w, cy = r() * h, rad = 40 + r() * 150, g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, r() < 0.5 ? 'rgba(0,0,0,' + (amt * 0.6).toFixed(3) + ')' : 'rgba(255,255,255,' + (amt * 0.45).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    x.restore();
  }
  /* an additive pool of light: stops are [offset, css colour] */
  function pool(x, cx, cy, rx, ry, stops) {
    x.save();
    x.translate(cx, cy); x.scale(1, ry / rx);
    var g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    x.fillStyle = g; x.globalCompositeOperation = 'lighter';
    x.beginPath(); x.arc(0, 0, rx, 0, Math.PI * 2); x.fill();
    x.restore();
  }
  function shade(x, x0, y0, x1, y1, stops, op) {
    x.save();
    var g = x.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    x.globalCompositeOperation = op || 'source-over';
    x.fillStyle = g; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    x.restore();
  }
  /* the dark that gathers where a floor meets its walls */
  function edgeDark(x, w, h, depth, a) {
    var c = 'rgba(4,1,2,' + a + ')', z = 'rgba(4,1,2,0)', g;
    x.save();
    g = x.createLinearGradient(0, 0, 0, depth); g.addColorStop(0, c); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, 0, w, depth);
    g = x.createLinearGradient(0, h, 0, h - depth); g.addColorStop(0, c); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, h - depth, w, depth);
    g = x.createLinearGradient(0, 0, depth, 0); g.addColorStop(0, c); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, 0, depth, h);
    g = x.createLinearGradient(w, 0, w - depth, 0); g.addColorStop(0, c); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(w - depth, 0, depth, h);
    x.restore();
  }
  function softShadow(x, cx, cy, w, h, blur, a) {
    x.save(); x.shadowColor = 'rgba(0,0,0,' + a + ')'; x.shadowBlur = blur; x.fillStyle = 'rgba(0,0,0,' + a + ')';
    x.fillRect(cx - w / 2, cy - h / 2, w, h); x.restore();
  }
  /* text with tracking, drawn glyph by glyph so it looks the same in every browser */
  function spaced(x, str, X, Y, track, align) {
    var w = 0, i;
    for (i = 0; i < str.length; i++) w += x.measureText(str[i]).width + (i < str.length - 1 ? track : 0);
    var cx = align === 'center' ? X - w / 2 : align === 'right' ? X - w : X;
    var keep = x.textAlign; x.textAlign = 'left';
    for (i = 0; i < str.length; i++) { x.fillText(str[i], cx, Y); cx += x.measureText(str[i]).width + track; }
    x.textAlign = keep;
    return w;
  }
  function fitFont(x, weight, family, str, maxW, start, min) {
    var s = start;
    do { x.font = weight + ' ' + s + 'px ' + family; if (x.measureText(str).width <= maxW) break; s -= 2; } while (s > min);
    return s;
  }

  var matTex = (function () {
    var c = cv(8, 128), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#f3ecdf'); g.addColorStop(0.55, '#e6ddce'); g.addColorStop(1, '#cfc5b4');
    x.fillStyle = g; x.fillRect(0, 0, 8, 128);
    return tex(c);
  })();
  var frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.42, metalness: 0.15 });
  var darkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#070304') });
  var woodMat = new THREE.MeshStandardMaterial({ color: 0x24140f, roughness: 0.62, metalness: 0.0 });
  var brassMat = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.3, metalness: 0.85 });
  var lampMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.5, metalness: 0.4 });
  var lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1dc') });
  var emptyTex = (function () { var c = cv(4, 4), x = c.getContext('2d'); x.fillStyle = '#12050a'; x.fillRect(0, 0, 4, 4); return tex(c); })();

  /* ───────── walls ─────────
     A wall has its own 2D frame, seen from inside the room:
     u runs to the viewer's right, v runs up, the normal points into the room.
     theta is also the camera yaw that faces the wall. */
  function Wall(origin, theta, L, H) {
    this.o = origin; this.theta = theta; this.L = L; this.H = H;
    this.ru = V(Math.cos(theta), 0, -Math.sin(theta));
    this.n = V(Math.sin(theta), 0, Math.cos(theta));
  }
  Wall.prototype.at = function (u, v, off) {
    return this.o.clone().addScaledVector(this.ru, u).add(V(0, v, 0)).addScaledVector(this.n, off || 0);
  };

  /* a canvas to paint a wall on, in metres */
  function sheet(L, H, ppm) {
    var c = cv(L * ppm, H * ppm), x = c.getContext('2d');
    return { c: c, x: x, ppm: ppm, L: L, H: H, w: c.width, h: c.height, X: function (u) { return u * ppm; }, Y: function (v) { return (H - v) * ppm; } };
  }

  function wallQuad(wall, u0, u1, v0, v1, mat, off) {
    var g = new THREE.PlaneGeometry(u1 - u0, v1 - v0), uv = g.attributes.uv;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * (u1 - u0)) / wall.L, (v0 + uv.getY(i) * (v1 - v0)) / wall.H);
    var m = new THREE.Mesh(g, mat);
    m.position.copy(wall.at((u0 + u1) / 2, (v0 + v1) / 2, off || 0));
    m.rotation.y = wall.theta;
    return m;
  }
  /* the wall as quads around its door openings: [{u0, u1, top}] */
  function wallMesh(group, wall, mat, openings) {
    var cur = 0;
    (openings || []).forEach(function (o) {
      if (o.u0 > cur) group.add(wallQuad(wall, cur, o.u0, 0, wall.H, mat));
      group.add(wallQuad(wall, o.u0, o.u1, o.top, wall.H, mat));
      cur = o.u1;
    });
    if (cur < wall.L) group.add(wallQuad(wall, cur, wall.L, 0, wall.H, mat));
  }
  /* a flat quad facing `normal` */
  function quadFacing(center, normal, up, w, h, mat) {
    var z = normal.clone().normalize(), y = up.clone().normalize(), xa = y.clone().cross(z).normalize();
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xa, y, z));
    m.position.copy(center);
    return m;
  }
  /* the inside faces of a doorway cut through a wall of thickness t */
  function reveal(group, wall, o, t, mat) {
    var up = V(0, 1, 0);
    group.add(quadFacing(wall.at(o.u0, o.top / 2, -t / 2), wall.ru, up, t, o.top, mat));
    group.add(quadFacing(wall.at(o.u1, o.top / 2, -t / 2), wall.ru.clone().negate(), up, t, o.top, mat));
    group.add(quadFacing(wall.at((o.u0 + o.u1) / 2, o.top, -t / 2), V(0, -1, 0), wall.n, o.u1 - o.u0, t, mat));
  }
  function floorMesh(W, D, mat, y, up) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat);
    m.rotation.x = up === false ? Math.PI / 2 : -Math.PI / 2;
    m.position.set(0, y || 0, -D / 2);
    return m;
  }

  /* ───────── picture materials ─────────
     The print itself: shown at its true colours, a touch brighter where the lamp hits.
     uEven takes the lamp's falloff away, so the picture you step up to is lit evenly from top to bottom. */
  var PHOTO_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var PHOTO_FS = [
    'uniform sampler2D map; uniform float uLight; uniform float uFade; uniform float uEven; uniform vec2 uScale; uniform vec2 uOffset; varying vec2 vUv;',
    'void main(){',
    '  vec3 c = texture2D(map, vUv * uScale + uOffset, -0.5).rgb;',
    '  float g = mix(mix(0.82, 1.0, smoothstep(0.0, 0.85, vUv.y)), 1.0, uEven);',
    '  c = mix(vec3(0.012, 0.004, 0.006), c, uFade) * g * uLight;',
    '  gl_FragColor = vec4(c, 1.0);',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');
  function photoMaterial(t) {
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, uLight: { value: 1 }, uFade: { value: 1 }, uEven: { value: 0 }, uScale: { value: new THREE.Vector2(1, 1) }, uOffset: { value: new THREE.Vector2(0, 0) } },
      vertexShader: PHOTO_VS, fragmentShader: PHOTO_FS
    });
  }
  /* its soft upside-down twin in the polished floor */
  var REFL_FS = [
    'uniform sampler2D map; uniform float uLight; uniform float uFade; uniform float uStrength; uniform float uBlur; uniform vec2 uScale; uniform vec2 uOffset; varying vec2 vUv;',
    'void main(){',
    '  vec2 uv = vec2(vUv.x, 1.0 - vUv.y) * uScale + uOffset;',
    '  vec4 t = texture2D(map, uv, uBlur);',
    '  vec3 c = t.rgb * uFade;',
    '  float a = pow(vUv.y, 2.4) * uStrength * uLight * t.a;',
    '  gl_FragColor = vec4(c, a);',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');
  function reflMaterial(t, strength, blur) {
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, uLight: { value: 1 }, uFade: { value: 1 }, uStrength: { value: strength }, uBlur: { value: blur }, uScale: { value: new THREE.Vector2(1, 1) }, uOffset: { value: new THREE.Vector2(0, 0) } },
      vertexShader: PHOTO_VS, fragmentShader: REFL_FS, transparent: true, depthWrite: false
    });
  }
  /* crop a texture to a frame of another shape, like a mat does */
  function coverUV(mat, texRatio, frameRatio) {
    var sx = 1, sy = 1;
    if (texRatio > frameRatio) sx = frameRatio / texRatio; else sy = texRatio / frameRatio;
    mat.uniforms.uScale.value.set(sx, sy);
    mat.uniforms.uOffset.value.set((1 - sx) / 2, (1 - sy) / 2);
  }

  /* ───────── what hangs in a frame before its photo does ─────────
     A name card in his red and his lettering. */
  function fileCode(file) { var m = /DSC\d{4,6}/i.exec(file || ''); return m ? m[0].toUpperCase() : ''; }
  function wrapWords(x, str, maxW) {
    var words = str.split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (cur && x.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function posterCanvas(pic, ratio) {
    var W = 560, H = Math.round(W / ratio), c = cv(W, H), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ff1206'); g.addColorStop(1, '#e60000');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    plaster(x, W, H, 0.03, 0.12);
    var m = Math.round(W * 0.085);
    x.fillStyle = INK; x.textBaseline = 'alphabetic';
    x.font = '600 ' + Math.round(W * 0.034) + 'px ' + FONT.text;
    spaced(x, 'SAMATAR STUDIOS', m, m + W * 0.03, W * 0.008, 'left');
    x.font = '500 ' + Math.round(W * 0.034) + 'px ' + FONT.mono;
    x.textAlign = 'right'; x.fillText(pic.counter, W - m, m + W * 0.03); x.textAlign = 'left';
    /* the name, as large as it fits */
    var title = pic.poster, size = Math.round(W * 0.27), lines;
    for (; size > 30; size -= 4) {
      x.font = '400 ' + size + 'px ' + FONT.display;
      lines = wrapWords(x, title, W - m * 2);
      var widest = 0; lines.forEach(function (l) { widest = Math.max(widest, x.measureText(l).width); });
      if (widest <= W - m * 2 && lines.length * size * 0.98 <= H * 0.56) break;
    }
    var y = H - m - W * 0.11 - (lines.length - 1) * size * 0.98;
    lines.forEach(function (l, i) { x.fillText(l, m - size * 0.03, y + i * size * 0.98); });
    x.fillRect(m, H - m - W * 0.062, W - m * 2, 2);
    x.font = '500 ' + Math.round(W * 0.03) + 'px ' + FONT.mono;
    x.fillText(pic.roomTitle, m, H - m);
    x.font = 'italic 400 ' + Math.round(W * 0.034) + 'px ' + FONT.text;
    x.textAlign = 'right'; x.fillText(pic.sub, W - m, H - m); x.textAlign = 'left';
    return c;
  }
  /* the small card beside a frame */
  function labelCanvas(pic) {
    var c = cv(400, 224), x = c.getContext('2d');
    x.fillStyle = '#efe8dc'; x.fillRect(0, 0, 400, 224);
    x.fillStyle = INK; x.textBaseline = 'alphabetic';
    var s = fitFont(x, '600', FONT.text, pic.title, 344, 40, 22);
    x.fillText(pic.title, 28, 48 + s);
    x.font = 'italic 400 24px ' + FONT.text;
    x.fillText(pic.roomTitle + ', ' + pic.counter.replace('/', ' of '), 28, 130);
    x.font = '400 22px ' + FONT.text;
    x.fillText('Samatar Studios', 28, 166);
    return c;
  }

  /* ───────── the three rooms ───────── */
  var unitBox = new THREE.BoxGeometry(1, 1, 1);
  var unitPlane = new THREE.PlaneGeometry(1, 1);
  var lampGeo = new THREE.CylinderGeometry(0.05, 0.042, 0.17, 14);
  var lensGeo = new THREE.CircleGeometry(0.036, 14);
  var WALL_PPM = 84, FLOOR_PPM = 48;
  var POOL = [[0, 'rgba(118,29,40,0.96)'], [0.28, 'rgba(100,24,34,0.72)'], [0.6, 'rgba(62,15,22,0.30)'], [1, 'rgba(0,0,0,0)']];
  var SPILL = [[0, 'rgba(88,22,30,0.55)'], [0.5, 'rgba(58,14,20,0.22)'], [1, 'rgba(0,0,0,0)']];

  /* what the picture list says, as rooms of pictures */
  function roomDef(idx) {
    var id = ROOM_IDS[idx], src = DATA.rooms[id], def = { id: id, idx: idx, title: id, pics: [], bays: null };
    function add(item, o) {
      o.item = item; o.n = def.pics.length; o.roomTitle = id; def.pics.push(o);
    }
    if (id === 'brands') {
      def.bays = [];
      src.forEach(function (shoot, s) {
        var bay = { title: shoot.title, pics: [] };
        shoot.pictures.forEach(function (item, j) {
          add(item, { key: 'brands-' + (s + 1) + '-' + (j + 1), title: shoot.title + ', no. ' + (j + 1), name: shoot.title, poster: shoot.title, counter: (j + 1) + '/' + shoot.pictures.length, count: pad2(j + 1) + ' / ' + pad2(shoot.pictures.length), sub: 'brand shoot', bay: s });
          bay.pics.push(def.pics.length - 1);
        });
        def.bays.push(bay);
      });
    } else {
      src.forEach(function (item, i) {
        var nn = pad2(i + 1), cnt = nn + '/' + pad2(src.length), count = nn + ' / ' + pad2(src.length);
        if (id === 'portraits') add(item, { key: 'portraits-' + nn, title: item.title, name: item.title, poster: item.title, counter: cnt, count: count, sub: 'portrait' });
        else add(item, { key: 'travel-' + nn, title: item.title || 'Travel no. ' + nn, name: item.title || '', poster: item.title || 'travel no. ' + (i + 1), counter: cnt, count: count, sub: 'travel' });
      });
    }
    return def;
  }

  function printSize(ratio, boxW, boxH) {
    if (ratio < boxW / boxH) return { w: boxH * ratio, h: boxH };
    return { w: boxW, h: boxW / ratio };
  }
  function split3(n) { var a = n >= 8 ? Math.round(n / 4) : 0; return [a, n - 2 * a, a]; }

  /* one row of prints around three walls */
  function planRow(def) {
    var n = def.pics.length, cnt = split3(n), s = 2.25, m = 2.0;
    var W = Math.max(13.5, 2 * m + (cnt[1] - 1) * s), D = Math.max(13.5, 2 * m + Math.max(0, cnt[0] - 1) * s);
    var hangs = [], stops = [], k = 0, style = { mat: 0.07, frame: 0.024, depth: 0.04, label: true };
    ['w', 'n', 'e'].forEach(function (wc, wi) {
      var L = wc === 'n' ? W : D, c = cnt[wi], u0 = (L - (c - 1) * s) / 2;
      for (var i = 0; i < c; i++, k++) {
        var pic = def.pics[k], sz = pic.item.ratio < 1 ? printSize(pic.item.ratio, 1.2, 1.5) : printSize(pic.item.ratio, 1.6, 1.2);
        var h = { wall: wc, u: u0 + i * s, v: 1.58, w: sz.w, h: sz.h, pic: k, style: style, lamp: true, poolR: [1.75, 2.3] };
        hangs.push(h);
        stops.push({ wall: wc, u: h.u, v: 1.58, w: sz.w + 0.19, h: sz.h + 0.19, pics: [k], mH: 0.3, mV: 0.7, drop: 0.26 });
      }
    });
    return { W: W, D: D, hangs: hangs, stops: stops, titles: [] };
  }

  /* each shoot as a block of six, two shoots to a wall */
  function planBays(def) {
    var nb = def.bays.length, per = Math.ceil(nb / 3), pitch = 7.0, m = 4.5;
    var W = Math.max(13.5, 2 * m + (per - 1) * pitch), D = W;
    var hangs = [], stops = [], titles = [], style = { mat: 0.035, frame: 0.016, depth: 0.03, label: false };
    var cw = 0.80, ch = 1.20, gap = 0.16, cols = 3, vc = 1.70;
    def.bays.forEach(function (bay, b) {
      var wc = ['w', 'n', 'e'][Math.min(2, Math.floor(b / per))], iw = b % per, L = wc === 'n' ? W : D;
      var u = (L - (per - 1) * pitch) / 2 + iw * pitch, rows = Math.ceil(bay.pics.length / cols);
      var bw = cols * cw + (cols - 1) * gap, bh = rows * ch + (rows - 1) * gap;
      bay.pics.forEach(function (k, j) {
        var pic = def.pics[k], col = j % cols, row = Math.floor(j / cols);
        var sz = printSize(pic.item.ratio, cw - 0.102, ch - 0.102);
        hangs.push({ wall: wc, u: u + (col - (cols - 1) / 2) * (cw + gap), v: vc + ((rows - 1) / 2 - row) * (ch + gap), w: sz.w, h: sz.h, pic: k, style: style, lamp: false, poolR: null });
      });
      hangs.push({ wall: wc, u: u, v: vc, poolOnly: true, poolR: [2.9, 2.75], lamps: [-0.75, 0.75] });
      var top = vc + bh / 2 + 0.56, bottom = vc - bh / 2;
      titles.push({ wall: wc, u: u, v: vc + bh / 2 + 0.34, w: bw, text: bay.title });
      stops.push({ wall: wc, u: u, v: (top + bottom) / 2, w: bw, h: top - bottom, pics: bay.pics.slice(), mH: 0.2, mV: 0.46, drop: 0.16, title: bay.title });
    });
    return { W: W, D: D, hangs: hangs, stops: stops, titles: titles };
  }

  function paintWall(wall, hangs) {
    var sh = sheet(wall.L, RH, WALL_PPM), x = sh.x, p = sh.ppm;
    x.fillStyle = '#35101a'; x.fillRect(0, 0, sh.w, sh.h);
    pool(x, sh.w / 2, sh.Y(2.2), sh.w * 0.7, 2.6 * p, [[0, 'rgba(34,9,14,0.5)'], [1, 'rgba(0,0,0,0)']]);
    hangs.forEach(function (h) { if (h.poolR) pool(x, sh.X(h.u), sh.Y(h.v + 0.3), h.poolR[0] * p, h.poolR[1] * p, POOL); });
    shade(x, 0, 0, 0, sh.h, [[0, 'rgba(8,2,4,0.7)'], [0.2, 'rgba(8,2,4,0.16)'], [0.55, 'rgba(8,2,4,0)'], [0.86, 'rgba(8,2,4,0.05)'], [1, 'rgba(8,2,4,0.36)']]);
    /* the soft shadow a frame throws under a lamp */
    hangs.forEach(function (h) {
      if (h.poolOnly) return;
      var st = h.style, w = h.w + 2 * (st.mat + st.frame), hh = h.h + 2 * (st.mat + st.frame);
      x.save();
      x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 0.11 * p; x.shadowOffsetY = 0.06 * p;
      x.fillStyle = '#12050a';
      x.fillRect(sh.X(h.u - w / 2), sh.Y(h.v + hh / 2), w * p, hh * p);
      x.restore();
    });
    plaster(x, sh.w, sh.h, 0.035, 0.3);
    return tex(sh.c);
  }

  function paintFloor(W, D, spills, hasTitle) {
    var p = FLOOR_PPM, c = cv(W * p, D * p), x = c.getContext('2d');
    var fx = function (lx) { return (lx + W / 2) * p; }, fz = function (lz) { return (lz + D) * p; };
    x.fillStyle = '#12060a'; x.fillRect(0, 0, c.width, c.height);
    spills.forEach(function (s) { pool(x, fx(s.x), fz(s.z), s.r * p, s.r * p, SPILL); });
    /* the red of the foyer coming through the door */
    pool(x, fx(0), fz(-0.2), 2.3 * p, 4.4 * p, [[0, 'rgba(255,28,14,0.34)'], [0.45, 'rgba(190,14,10,0.13)'], [1, 'rgba(0,0,0,0)']]);
    if (hasTitle) {
      pool(x, fx(0), fz(-5.1), 2.6 * p, 1.8 * p, [[0, 'rgba(230,18,12,0.22)'], [1, 'rgba(0,0,0,0)']]);
      softShadow(x, fx(0), fz(-6.2), 3.4 * p, 0.3 * p, 0.3 * p, 0.7);
      softShadow(x, fx(-1.9), fz(-7.7), 1.9 * p, 0.46 * p, 0.34 * p, 0.6);
      softShadow(x, fx(1.9), fz(-7.7), 1.9 * p, 0.46 * p, 0.34 * p, 0.6);
    }
    edgeDark(x, c.width, c.height, 0.7 * p, 0.5);
    plaster(x, c.width, c.height, 0.05, 0.34);
    return tex(c);
  }

  function titleCanvas(def) {
    var p = 230, W = Math.round(3.4 * p), H = Math.round(2.8 * p), c = cv(W, H), x = c.getContext('2d');
    x.fillStyle = '#bf0000'; x.fillRect(0, 0, W, H);
    pool(x, W / 2, H * 0.3, W * 0.72, H * 0.8, [[0, 'rgba(255,58,40,0.9)'], [0.5, 'rgba(120,10,6,0.35)'], [1, 'rgba(0,0,0,0)']]);
    shade(x, 0, 0, 0, H, [[0, 'rgba(40,0,0,0.25)'], [0.3, 'rgba(40,0,0,0)'], [1, 'rgba(40,0,0,0.42)']]);
    plaster(x, W, H, 0.03, 0.16);
    x.fillStyle = INK; x.textBaseline = 'alphabetic';
    var m = 64;
    x.font = '600 21px ' + FONT.text; spaced(x, 'SAMATAR STUDIOS', m, m + 14, 5, 'left');
    x.font = '500 21px ' + FONT.mono; x.textAlign = 'right'; x.fillText('room ' + (def.idx + 1) + ' of 3', W - m, m + 14); x.textAlign = 'left';
    var s = fitFont(x, '400', FONT.display, def.title, W - m * 2 + 10, 230, 80);
    x.fillText(def.title, m - s * 0.04, H * 0.63);
    x.fillRect(m, H * 0.72, W - m * 2, 3);
    return tex(c);
  }
  function bayTitleCanvas(t) {
    var p = 300, W = Math.round(t.w * p), H = Math.round(0.36 * p), c = cv(W, H), x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#f1e7d8'; x.textBaseline = 'alphabetic';
    var s = 56; x.font = '600 ' + s + 'px ' + FONT.text;
    while (s > 26 && x.measureText(t.text).width + t.text.length * 7 > W * 0.98) { s -= 2; x.font = '600 ' + s + 'px ' + FONT.text; }
    spaced(x, t.text, 2, H * 0.72, 7, 'left');
    return tex(c);
  }

  function buildRoom(idx) {
    var def = roomDef(idx), plan = def.bays ? planBays(def) : planRow(def), W = plan.W, D = plan.D;
    var g = new THREE.Group(), refl = new THREE.Group(), trash = [], dimMats = [];
    function dim(m) { m.userData.base = m.color.clone(); dimMats.push(m); return m; }
    var origin = V(FOY.doorX[idx], 0, -(FOY.D + FOY.wallT));
    g.position.copy(origin); g.add(refl);
    function keep(o) { trash.push(o); return o; }
    function world(v) { return v.clone().add(origin); }

    var walls = {
      w: new Wall(V(-W / 2, 0, 0), Math.PI / 2, D, RH),
      n: new Wall(V(-W / 2, 0, -D), 0, W, RH),
      e: new Wall(V(W / 2, 0, -D), -Math.PI / 2, D, RH),
      s: new Wall(V(W / 2, 0, 0), Math.PI, W, RH)
    };
    var door = { u0: W / 2 - FOY.doorW / 2, u1: W / 2 + FOY.doorW / 2, top: FOY.doorH };
    var spills = [];
    ['w', 'n', 'e', 's'].forEach(function (wc) {
      var wall = walls[wc], mine = plan.hangs.filter(function (h) { return h.wall === wc; });
      var t = keep(paintWall(wall, mine)), mat = dim(keep(new THREE.MeshBasicMaterial({ map: t })));
      wallMesh(g, wall, mat, wc === 's' ? [door] : null);
      mine.forEach(function (h) { if (h.poolR) { var q = wall.at(h.u, 0, 0.35); spills.push({ x: q.x, z: q.z, r: h.poolOnly ? 3.0 : 1.9 }); } });
      if (wc !== 's') {
        var rm = keep(reflMaterial(t, 0.85, 2.2)); rm.uniforms.uScale.value.set(1, 2.6 / RH);
        var q2 = new THREE.Mesh(keep(new THREE.PlaneGeometry(wall.L, 2.6)), rm);
        q2.position.copy(wall.at(wall.L / 2, -1.3, 0)); q2.rotation.y = wall.theta; q2.renderOrder = 1; refl.add(q2);
        dimMats.push({ refl: rm });
      }
      /* skirting */
      var segs = wc === 's' ? [[0, door.u0], [door.u1, wall.L]] : [[0, wall.L]];
      segs.forEach(function (sg) {
        var b = new THREE.Mesh(unitBox, darkMat); b.scale.set(sg[1] - sg[0], 0.09, 0.016);
        b.position.copy(wall.at((sg[0] + sg[1]) / 2, 0.045, 0.008)); b.rotation.y = wall.theta; g.add(b);
      });
      /* the lighting track */
      if (wc !== 's') {
        var rail = new THREE.Mesh(unitBox, darkMat); rail.scale.set(wall.L - 2.4, 0.05, 0.045);
        rail.position.copy(wall.at(wall.L / 2, RH - 0.03, 1.5)); rail.rotation.y = wall.theta; g.add(rail);
      }
    });

    var floorTex = keep(paintFloor(W, D, spills, true));
    var floorMat = keep(new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, opacity: 0.84 }));
    var floor = floorMesh(W, D, floorMat, 0); floor.renderOrder = 2; g.add(floor); dim(floorMat);
    var ceilMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#0c0406') }));
    g.add(floorMesh(W, D, ceilMat, RH, false)); dim(ceilMat);

    function lamp(wall, u, v) {
      var holder = new THREE.Group();
      holder.position.copy(wall.at(u, RH - 0.2, 1.5));
      holder.lookAt(wall.at(u, v, 0));
      var body = new THREE.Mesh(lampGeo, lampMat); body.rotation.x = Math.PI / 2; holder.add(body);
      var lens = new THREE.Mesh(lensGeo, lensMat); lens.position.z = 0.087; holder.add(lens);
      var stem = new THREE.Mesh(unitBox, lampMat); stem.scale.set(0.02, 0.16, 0.02); stem.position.copy(wall.at(u, RH - 0.1, 1.5)); g.add(stem);
      g.add(holder);
    }

    /* hang the prints */
    var pics = def.pics, targets = [];
    plan.hangs.forEach(function (h) {
      var wall = walls[h.wall];
      if (h.poolOnly) { h.lamps.forEach(function (dx) { lamp(wall, h.u + dx, h.v); }); return; }
      var pic = pics[h.pic], st = h.style, t = st.frame, d = st.depth;
      var Wi = h.w + 2 * st.mat, Hi = h.h + 2 * st.mat, Wo = Wi + 2 * t, Ho = Hi + 2 * t;
      var grp = new THREE.Group(); grp.position.copy(wall.at(h.u, h.v, 0)); grp.rotation.y = wall.theta;
      [[0, Hi / 2 + t / 2, Wo, t], [0, -Hi / 2 - t / 2, Wo, t], [-Wi / 2 - t / 2, 0, t, Hi], [Wi / 2 + t / 2, 0, t, Hi]].forEach(function (b) {
        var m = new THREE.Mesh(unitBox, frameMat); m.scale.set(b[2], b[3], d); m.position.set(b[0], b[1], d / 2); grp.add(m);
      });
      var pmat = keep(new THREE.MeshBasicMaterial({ map: matTex }));
      var mm = new THREE.Mesh(unitPlane, pmat); mm.scale.set(Wi, Hi, 1); mm.position.z = d * 0.45; mm.userData.pic = pic; grp.add(mm); targets.push(mm);
      var pm = keep(photoMaterial(emptyTex)); pm.uniforms.uFade.value = 0;
      var ph = new THREE.Mesh(unitPlane, pm); ph.scale.set(h.w, h.h, 1); ph.position.z = d * 0.45 + 0.003; grp.add(ph);
      if (st.label) {
        var lm = dim(keep(new THREE.MeshBasicMaterial({ map: keep(tex(labelCanvas(pic))) })));
        var lb = new THREE.Mesh(unitPlane, lm); lb.scale.set(0.2, 0.112, 1); lb.position.set(Wo / 2 + 0.19, 1.3 - h.v, 0.004); grp.add(lb);
      }
      g.add(grp);
      var rm = keep(reflMaterial(emptyTex, 0.8, 2.6)); rm.uniforms.uFade.value = 0;
      var rq = new THREE.Mesh(unitPlane, rm); rq.scale.set(h.w, h.h, 1); rq.position.copy(wall.at(h.u, -h.v, 0.03)); rq.rotation.y = wall.theta; rq.renderOrder = 1; refl.add(rq);
      if (h.lamp) lamp(wall, h.u, h.v);
      pic.grp = grp; pic.pm = pm; pic.rm = rm; pic.mm = pmat; pic.w = h.w; pic.h = h.h; pic.Wo = Wo; pic.Ho = Ho; pic.mat = st.mat;
      pic.center = world(wall.at(h.u, h.v, 0)); pic.normal = wall.n; pic.yaw = wall.theta; pic.fade = 0; pic.tex = null; pic.wall = h.wall;
    });

    plan.titles.forEach(function (t) {
      var wall = walls[t.wall], tm = dim(keep(new THREE.MeshBasicMaterial({ map: keep(bayTitleCanvas(t)), transparent: true })));
      var q = new THREE.Mesh(unitPlane, tm); q.scale.set(t.w, 0.36, 1); q.position.copy(wall.at(t.u, t.v, 0.006)); q.rotation.y = wall.theta; q.renderOrder = 3; g.add(q);
    });

    /* the title wall you meet when you walk in */
    var titleTex = keep(titleCanvas(def)), titleMat = keep(new THREE.MeshBasicMaterial({ map: titleTex }));
    var sideMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#1b070b') }));
    dim(titleMat); dim(sideMat);
    var tw = new THREE.Mesh(unitBox, [sideMat, sideMat, sideMat, sideMat, titleMat, sideMat]);
    tw.scale.set(3.4, 2.8, 0.28); tw.position.set(0, 1.4, -6.2); g.add(tw);
    var trm = keep(reflMaterial(titleTex, 0.8, 2.4));
    var trq = new THREE.Mesh(unitPlane, trm); trq.scale.set(3.4, 2.8, 1); trq.position.set(0, -1.4, -6.05); trq.renderOrder = 1; refl.add(trq);
    dimMats.push({ refl: trm });
    [-1.9, 1.9].forEach(function (bx) {
      var seat = new THREE.Mesh(unitBox, woodMat); seat.scale.set(1.9, 0.07, 0.46); seat.position.set(bx, 0.44, -7.7); g.add(seat);
      [-0.8, 0.8].forEach(function (lx) { var leg = new THREE.Mesh(unitBox, woodMat); leg.scale.set(0.06, 0.41, 0.4); leg.position.set(bx + lx, 0.205, -7.7); g.add(leg); });
    });

    var stops = plan.stops.map(function (s) {
      var wall = walls[s.wall];
      s.center = world(wall.at(s.u, s.v, 0)); s.normal = wall.n; s.yaw = wall.theta;
      s.maxD = s.wall === 'n' ? D - 8.5 : W / 2 - 2.3;
      s.pics.forEach(function (k) { pics[k].stop = plan.stops.indexOf(s); });
      return s;
    });
    var doorStop = { center: world(walls.s.at(W / 2, 1.55, 0)), normal: walls.s.n, yaw: Math.PI, w: FOY.doorW + 1.2, h: 3.3, mH: 0.3, mV: 0.1, drop: 0, pics: [], door: true, maxD: 4.8 };

    var room = {
      id: def.id, idx: idx, def: def, group: g, W: W, D: D, pics: pics, stops: stops.concat([doorStop]), targets: targets, origin: origin,
      light: 0, loading: 0, dead: false,
      inside: { p: world(V(0, EYE, -2.2)), yaw: 0, pitch: 0.0 },
      threshold: { p: world(V(0, EYE, -0.6)), yaw: 0, pitch: 0 },
      setLight: function (L, focusPic, fa, hot) {
        var Lw = L * (1 - 0.45 * fa);
        dimMats.forEach(function (m) { if (m.refl) m.refl.uniforms.uLight.value = Lw; else m.color.copy(m.userData.base).multiplyScalar(Lw); });
        pics.forEach(function (p) {
          var l = L * (p === focusPic ? 1 : 1 - 0.66 * fa) * (p === hot && !focusPic ? 1.09 : 1);
          p.mm.color.setScalar(l);
          p.pm.uniforms.uLight.value = l; p.pm.uniforms.uFade.value = p.fade; p.pm.uniforms.uEven.value = p === focusPic ? fa : 0;
          p.rm.uniforms.uLight.value = l; p.rm.uniforms.uFade.value = p.fade;
        });
      },
      /* send what is painted (walls, floor, labels) to the graphics card now, while the room is still out of sight */
      warm: function () { trash.forEach(function (o) { if (o && o.isTexture) renderer.initTexture(o); }); },
      dispose: function () {
        room.dead = true;
        scene.remove(g);
        pics.forEach(function (p) { if (p.tex && p.texOwn) p.tex.dispose(); p.tex = null; if (p.big) p.big.dispose(); p.big = null; });
        trash.forEach(function (o) { if (o && o.dispose) o.dispose(); });
      }
    };
    scene.add(g);
    return room;
  }

  /* how far back to stand so a thing of this size fits the screen */
  function fitDist(w, h, mH, mV, fracW, fracH) {
    return Math.max((h / 2 + mV) / (view.tanV * (fracH || 1)), (w / 2 + mH) / (view.tanH * (fracW || 1)));
  }
  function stopPose(s) {
    var d = Math.min(fitDist(s.w, s.h, s.mH, s.mV), s.maxD || 99);
    var p = s.center.clone().addScaledVector(s.normal, d); p.y = EYE;
    return { p: p, yaw: s.yaw, pitch: Math.atan2(s.center.y - (s.drop || 0) - EYE, d) };
  }
  function focusPose(pic) {
    var fw = 1 - ui.space.x / view.w, fh = 1 - ui.space.y / view.h, d, m;
    /* on a phone the print itself fills the screen, with a strip of its mat around it */
    if (view.phone) { m = Math.min(pic.mat * 0.6, 0.04); d = fitDist(pic.w, pic.h, m, m + 0.02, fw, fh); }
    else d = fitDist(pic.Wo, pic.Ho, 0.14, 0.26, fw, fh);
    d = Math.max(0.8, d);
    var p = pic.center.clone().addScaledVector(pic.normal, d);
    return { p: p, yaw: pic.yaw, pitch: 0 };
  }

  /* ───────── putting photos into frames ───────── */
  var loader = new THREE.TextureLoader();
  function printSource(pic) { var h = store.hung[pic.key]; return h ? h.url : (pic.item.src || ''); }
  function cover(mat, t, pic) { coverUV(mat, t.image && t.image.width ? t.image.width / t.image.height : pic.w / pic.h, pic.w / pic.h); }
  function showTex(pic, t) { pic.pm.uniforms.map.value = t; cover(pic.pm, t, pic); }
  function setPrint(room, pic, t, own, isPoster) {
    if (pic.tex && pic.texOwn && pic.tex !== t) pic.tex.dispose();
    pic.tex = t; pic.texOwn = own; pic.isPoster = !!isPoster;
    pic.rm.uniforms.map.value = t; cover(pic.rm, t, pic);       // the floor always mirrors the room copy
    if (pic.sharpOn) return;                                     // its sharp copy is up
    showTex(pic, t);
    pic.fade = 0;
  }
  function showPoster(room, pic) { pic.lite = false; setPrint(room, pic, tex(posterCanvas(pic, pic.w / pic.h)), true, true); }
  function loadPrint(room, pic) {
    var src = printSource(pic);
    if (pic.srcNow === src && pic.tex) return;
    if (pic.srcNow !== src) dull(pic);
    pic.srcNow = src;
    if (!src) { showPoster(room, pic); return; }
    var small = view.small && !store.hung[pic.key] && pic.item.small ? pic.item.small : '';
    room.loading++; ui.loading();
    function done() { room.loading--; ui.loading(); }
    function ok(lite) {
      return function (t) {
        done();
        if (room.dead || pic.srcNow !== src) { t.dispose(); return; }
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
        pic.lite = lite;
        setPrint(room, pic, t, true, false);
        warm(room, t);
      };
    }
    function fail() { done(); if (!room.dead && pic.srcNow === src) showPoster(room, pic); }
    if (small) loader.load(small, ok(true), undefined, function () { loader.load(src, ok(false), undefined, fail); });
    else loader.load(src, ok(false), undefined, fail);
  }
  function loadRoomPrints(room) { room.pics.forEach(function (p) { loadPrint(room, p); }); }
  /* A photo costs a moment when it first goes to the graphics card. Left alone that happens the instant it first comes into view,
     often a wall of them at once, mid-walk. So each one is unpacked off to the side and then handed over in turn, one a frame. */
  function warm(room, t) {
    var im = t.image, go = function () { if (!room.dead) warmQ.push([room, t]); };
    if (im && im.decode) im.decode().then(go, go); else go();
  }

  /* The frame you step up to gets the sharpest file there is: the large copy where the list has one,
     otherwise, on a phone, the full photo in place of the light room copy.
     `sharp` holds the few that are loaded; `up` the one or two that show theirs (the one in front, and the one you just left). */
  var sharp = [], up = [], warmQ = [];
  function sharpSource(pic) {
    if (store.hung[pic.key] || !pic.item.src) return '';
    var lite = pic.lite == null ? !!(view.small && pic.item.small) : pic.lite;
    return pic.item.large || (lite ? pic.item.src : '');
  }
  function sharpen(room, pic, then) {
    var src = sharpSource(pic);
    if (!src) { if (then) then(); return; }
    if (pic.bigSrc === src) { if (then && pic.big) then(); return; }
    pic.bigSrc = src;
    loader.load(src, function (t) {
      if (room.dead || pic.bigSrc !== src || pic.isPoster) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
      pic.big = t;
      sharp.push(pic);
      for (var i = 0; sharp.length > (view.small ? 3 : 5) && i < sharp.length;) { if (sharp[i] === S.focus || up.indexOf(sharp[i]) >= 0) i++; else dull(sharp[i]); }
      if (then) then();
    }, undefined, function () { if (pic.bigSrc === src) pic.bigSrc = null; });
  }
  function sharpUp(pic, on) {
    on = !!(on && pic.big);
    if (!!pic.sharpOn === on) return;
    pic.sharpOn = on;
    if (on) { showTex(pic, pic.big); if (!pic.tex) pic.fade = 0; } else if (pic.tex) showTex(pic, pic.tex);
  }
  function dull(pic) {
    var i = sharp.indexOf(pic); if (i >= 0) sharp.splice(i, 1);
    i = up.indexOf(pic); if (i >= 0) up.splice(i, 1);
    sharpUp(pic, false);
    pic.bigSrc = null;
    if (pic.big) { pic.big.dispose(); pic.big = null; }
  }
  /* each frame: the picture in front shows its sharp copy as soon as it has one; the rest go back once you have stepped away */
  function sharpTick() {
    var f = S.focus;
    if (f) { if (f.big && !f.sharpOn) { sharpUp(f, true); up.push(f); while (up.length > 2) sharpUp(up.shift(), false); } }
    else if (up.length && S.focusAmt < 0.05) while (up.length) sharpUp(up.shift(), false);
  }

  /* ───────── the street side, the front door and the red foyer ───────── */
  var RED_POOL = [[0, 'rgba(255,74,50,0.6)'], [0.5, 'rgba(130,16,8,0.26)'], [1, 'rgba(0,0,0,0)']];

  function paintRed(wall, pools, ppm) {
    var sh = sheet(wall.L, wall.H, ppm), x = sh.x, p = ppm;
    x.fillStyle = '#c40000'; x.fillRect(0, 0, sh.w, sh.h);
    pool(x, sh.w / 2, sh.Y(2.6), sh.w * 0.62, 3.2 * p, [[0, 'rgba(255,40,24,0.42)'], [1, 'rgba(0,0,0,0)']]);
    pools.forEach(function (q) { pool(x, sh.X(q[0]), sh.Y(q[1]), q[2] * p, q[3] * p, RED_POOL); });
    shade(x, 0, 0, 0, sh.h, [[0, 'rgba(48,0,0,0.5)'], [0.24, 'rgba(48,0,0,0.05)'], [0.72, 'rgba(48,0,0,0)'], [1, 'rgba(48,0,0,0.4)']]);
    shade(x, 0, 0, sh.w, 0, [[0, 'rgba(44,0,0,0.34)'], [0.14, 'rgba(44,0,0,0)'], [0.86, 'rgba(44,0,0,0)'], [1, 'rgba(44,0,0,0.34)']]);
    plaster(x, sh.w, sh.h, 0.03, 0.2);
    return tex(sh.c);
  }
  function wordCanvas(word, wM, hM) {
    var p = 250, c = cv(wM * p, hM * p), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'center';
    var s = fitFont(x, '400', FONT.display, word, c.width * 0.96, Math.round(c.height * 0.74), 40);
    x.fillText(word, c.width / 2, c.height * 0.5 + s * 0.32);
    return tex(c);
  }
  function doorCanvas(base, line, hi) {
    var c = cv(300, 524), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 300, 524);
    g.addColorStop(0, hi); g.addColorStop(0.5, base); g.addColorStop(1, base);
    x.fillStyle = g; x.fillRect(0, 0, 300, 524);
    x.strokeStyle = line; x.lineWidth = 3;
    x.strokeRect(34, 36, 232, 250); x.strokeRect(34, 318, 232, 170);
    x.globalAlpha = 0.35; x.strokeStyle = '#000'; x.lineWidth = 2;
    x.strokeRect(37, 39, 232, 250); x.strokeRect(37, 321, 232, 170);
    x.globalAlpha = 1;
    plaster(x, 300, 524, 0.04, 0.12);
    return tex(c);
  }
  function leaf(w, h, frontMat, edgeMat, handleSide) {
    var hinge = new THREE.Group();
    var m = new THREE.Mesh(unitBox, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, frontMat]);
    m.scale.set(w, h, 0.05); m.position.set(handleSide * w / 2, h / 2, 0); hinge.add(m);
    return hinge;
  }

  function buildFoyer() {
    var g = new THREE.Group(), refl = new THREE.Group(); g.add(refl);
    var W = FOY.W, D = FOY.D;
    var walls = {
      w: new Wall(V(-W / 2, 0, 0), Math.PI / 2, D, RH),
      n: new Wall(V(-W / 2, 0, -D), 0, W, RH),
      e: new Wall(V(W / 2, 0, -D), -Math.PI / 2, D, RH),
      s: new Wall(V(W / 2, 0, 0), Math.PI, W, RH)
    };
    var opens = FOY.doorX.map(function (dx) { return { u0: dx + W / 2 - FOY.doorW / 2, u1: dx + W / 2 + FOY.doorW / 2, top: FOY.doorH }; });
    var ent = { u0: W / 2 - ENT.W / 2, u1: W / 2 + ENT.W / 2, top: ENT.H };
    var revealMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#4a0000') });
    var texN = paintRed(walls.n, FOY.doorX.map(function (dx) { return [dx + W / 2, 3.2, 1.7, 1.5]; }), 110);
    var texSide = paintRed(walls.w, [[D / 2, 2.6, 3.4, 2.4]], 80);
    var texS = paintRed(walls.s, [[W / 2, 2.8, 2.6, 2.0]], 80);
    wallMesh(g, walls.n, new THREE.MeshBasicMaterial({ map: texN }), opens);
    wallMesh(g, walls.w, new THREE.MeshBasicMaterial({ map: texSide }), null);
    wallMesh(g, walls.e, new THREE.MeshBasicMaterial({ map: texSide }), null);
    wallMesh(g, walls.s, new THREE.MeshBasicMaterial({ map: texS }), [ent]);
    opens.forEach(function (o) { reveal(g, walls.n, o, FOY.wallT, revealMat); });
    reveal(g, walls.s, ent, ENT.T, revealMat);
    [['n', texN], ['w', texSide], ['e', texSide]].forEach(function (r) {
      var wall = walls[r[0]], rm = reflMaterial(r[1], 0.95, 1.8); rm.uniforms.uScale.value.set(1, 2.8 / RH);
      var q = new THREE.Mesh(new THREE.PlaneGeometry(wall.L, 2.8), rm);
      q.position.copy(wall.at(wall.L / 2, -1.4, 0)); q.rotation.y = wall.theta; q.renderOrder = 1; refl.add(q);
    });

    /* floor, ceiling, two strip lights */
    var p = 56, fc = cv(W * p, D * p), fx = fc.getContext('2d');
    fx.fillStyle = '#2c0000'; fx.fillRect(0, 0, fc.width, fc.height);
    pool(fx, fc.width / 2, fc.height * 0.48, 5.2 * p, 4.2 * p, [[0, 'rgba(190,14,8,0.5)'], [1, 'rgba(0,0,0,0)']]);
    [2.6, 5.6].forEach(function (z) { pool(fx, fc.width / 2, (D - z) * p, 2.4 * p, 0.5 * p, [[0, 'rgba(255,150,120,0.34)'], [1, 'rgba(0,0,0,0)']]); });
    edgeDark(fx, fc.width, fc.height, 0.8 * p, 0.45);
    plaster(fx, fc.width, fc.height, 0.04, 0.3);
    var floor = floorMesh(W, D, new THREE.MeshBasicMaterial({ map: tex(fc), transparent: true, opacity: 0.8 }), 0); floor.renderOrder = 2; g.add(floor);
    g.add(floorMesh(W, D, new THREE.MeshBasicMaterial({ color: new THREE.Color('#560000') }), RH, false));
    [2.6, 5.6].forEach(function (z) {
      var strip = new THREE.Mesh(unitBox, lensMat); strip.scale.set(3.2, 0.03, 0.2); strip.position.set(0, RH - 0.016, -z); g.add(strip);
      var hood = new THREE.Mesh(unitBox, darkMat); hood.scale.set(3.3, 0.02, 0.3); hood.position.set(0, RH - 0.005, -z); g.add(hood);
    });
    var sill = new THREE.MeshBasicMaterial({ color: new THREE.Color('#1a0205') });
    FOY.doorX.forEach(function (dx) { var q = floorMesh(FOY.doorW, FOY.wallT, sill, 0.002); q.position.set(dx, 0.002, -D - FOY.wallT / 2); g.add(q); });
    var q0 = floorMesh(ENT.W, ENT.T, sill, 0.002); q0.position.set(0, 0.002, ENT.T / 2); g.add(q0);

    /* the three doors and the three words */
    var inkDoor = new THREE.MeshBasicMaterial({ map: doorCanvas('#1c0604', '#4a110b', '#32100a') });
    var inkEdge = new THREE.MeshBasicMaterial({ color: new THREE.Color('#120302') });
    var glowC = cv(64, 128), gx = glowC.getContext('2d');
    gx.fillStyle = '#16050a'; gx.fillRect(0, 0, 64, 128);
    pool(gx, 32, 50, 60, 80, [[0, 'rgba(190,60,70,0.95)'], [0.5, 'rgba(110,26,40,0.5)'], [1, 'rgba(0,0,0,0)']]);
    var glowTex = tex(glowC), doors = [], hits = [];
    FOY.doorX.forEach(function (dx, k) {
      var o = opens[k];
      var hinge = leaf(FOY.doorW - 0.03, FOY.doorH - 0.015, inkDoor, inkEdge, 1);
      hinge.position.copy(walls.n.at(o.u0 + 0.015, 0, -0.14)); g.add(hinge);
      [0.032, -0.032].forEach(function (z) { var hd = new THREE.Mesh(unitBox, brassMat); hd.scale.set(0.13, 0.022, 0.022); hd.position.set(FOY.doorW - 0.16, 1.06, z * 1.4); hinge.add(hd); });
      var glowMat = new THREE.MeshBasicMaterial({ map: glowTex });
      var glow = new THREE.Mesh(unitPlane, glowMat); glow.scale.set(FOY.doorW, FOY.doorH, 1); glow.position.copy(walls.n.at((o.u0 + o.u1) / 2, FOY.doorH / 2, -FOY.wallT + 0.04)); g.add(glow);
      var wm = new THREE.MeshBasicMaterial({ map: wordCanvas(ROOM_IDS[k], 2.7, 0.78), transparent: true, color: new THREE.Color(INK) });
      var word = new THREE.Mesh(unitPlane, wm); word.scale.set(2.7, 0.78, 1); word.position.copy(walls.n.at((o.u0 + o.u1) / 2, 3.3, 0.012)); word.renderOrder = 3; g.add(word);
      var hit = new THREE.Mesh(unitBox, darkMat); hit.visible = false; hit.scale.set(FOY.doorW + 1.0, 3.9, 0.5); hit.position.set(dx, 1.95, -D + 0.1); hit.userData.door = k; g.add(hit); hits.push(hit);
      doors.push({ hinge: hinge, glow: glow, word: wm, angle: 0, target: 0, hot: 0 });
    });

    /* the street side */
    var fac = new Wall(V(-9, 0, ENT.T), 0, 18, 6.6), fs = sheet(18, 6.6, 80), x = fs.x;
    x.fillStyle = '#0f0405'; x.fillRect(0, 0, fs.w, fs.h);
    pool(x, fs.X(9), fs.Y(3.7), 6.4 * 80, 3.6 * 80, [[0, 'rgba(150,16,16,0.72)'], [0.5, 'rgba(70,9,11,0.32)'], [1, 'rgba(0,0,0,0)']]);
    shade(x, 0, 0, 0, fs.h, [[0, 'rgba(0,0,0,0)'], [0.8, 'rgba(0,0,0,0)'], [0.93, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0.5)']]);
    pool(x, fs.X(9), fs.Y(2.4), 2.0 * 80, 1.9 * 80, [[0, 'rgba(255,96,60,0.2)'], [1, 'rgba(0,0,0,0)']]);
    plaster(x, fs.w, fs.h, 0.06, 0.5);
    var facTex = tex(fs.c), facOpen = { u0: 9 - ENT.W / 2, u1: 9 + ENT.W / 2, top: ENT.H };
    wallMesh(g, fac, new THREE.MeshBasicMaterial({ map: facTex }), [facOpen]);
    var sc = cv(4.6 * 190, 2.4 * 190), sx = sc.getContext('2d');
    sx.textAlign = 'center'; sx.textBaseline = 'alphabetic';
    sx.font = '400 172px ' + FONT.display;
    [[34, 'rgba(255,0,0,0.85)'], [10, 'rgba(255,60,40,0.9)'], [0, 'rgba(0,0,0,0)']].forEach(function (pass) {
      sx.shadowColor = pass[1]; sx.shadowBlur = pass[0]; sx.fillStyle = '#ff1c0c';
      sx.fillText('Samatar', sc.width / 2, 168); sx.fillText('Studios', sc.width / 2, 330);
    });
    sx.shadowBlur = 0;
    var signTex = tex(sc), sign = new THREE.Mesh(unitPlane, new THREE.MeshBasicMaterial({ map: signTex, transparent: true }));
    sign.scale.set(4.2, 2.19, 1); sign.position.set(0, 4.28, ENT.T + 0.02); sign.renderOrder = 3; g.add(sign);
    /* a stone surround and a step, so the door belongs to a building */
    var stone = new THREE.MeshStandardMaterial({ color: 0x2a1214, roughness: 0.85, metalness: 0 });
    [[-ENT.W / 2 - 0.09, ENT.H / 2, 0.18, ENT.H], [ENT.W / 2 + 0.09, ENT.H / 2, 0.18, ENT.H], [0, ENT.H + 0.09, ENT.W + 0.36, 0.18]].forEach(function (b) {
      var m = new THREE.Mesh(unitBox, stone); m.scale.set(b[2], b[3], 0.1); m.position.set(b[0], b[1], ENT.T + 0.05); g.add(m);
    });
    var step = new THREE.Mesh(unitBox, stone); step.scale.set(ENT.W + 1.0, 0.07, 0.7); step.position.set(0, 0.035, ENT.T + 0.35); g.add(step);
    var gp = 48, gc = cv(18 * gp, 13 * gp), gx2 = gc.getContext('2d');
    gx2.fillStyle = '#060203'; gx2.fillRect(0, 0, gc.width, gc.height);
    pool(gx2, gc.width / 2, 0.2 * gp, 4.6 * gp, 3.0 * gp, [[0, 'rgba(150,10,10,0.3)'], [1, 'rgba(0,0,0,0)']]);
    pool(gx2, gc.width / 2, 0.1 * gp, 1.3 * gp, 4.2 * gp, [[0, 'rgba(255,26,14,0.34)'], [1, 'rgba(0,0,0,0)']]);
    plaster(gx2, gc.width, gc.height, 0.08, 0.5);
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(18, 13), new THREE.MeshBasicMaterial({ map: tex(gc), transparent: true, opacity: 0.72 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, ENT.T + 6.5); ground.renderOrder = 2; g.add(ground);
    var frm = reflMaterial(facTex, 0.9, 2.2); frm.uniforms.uScale.value.set(1, 3.4 / 6.6);
    var fq = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.4), frm); fq.position.set(0, -1.7, ENT.T); fq.renderOrder = 1; refl.add(fq);
    var srm = reflMaterial(signTex, 0.9, 2.0);
    var sq = new THREE.Mesh(unitPlane, srm); sq.scale.set(4.2, 2.19, 1); sq.position.set(0, -4.28, ENT.T + 0.02); sq.renderOrder = 1; refl.add(sq);
    /* the red front door, two leaves */
    var redDoor = new THREE.MeshBasicMaterial({ map: doorCanvas('#c40000', '#ff4a30', '#ff2a18') });
    var redEdge = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7a0000') });
    var lw = ENT.W / 2 - 0.012;
    var L = leaf(lw, ENT.H - 0.015, redDoor, redEdge, 1), R = leaf(lw, ENT.H - 0.015, redDoor, redEdge, -1);
    L.position.set(-ENT.W / 2 + 0.006, 0, ENT.T * 0.6); R.position.set(ENT.W / 2 - 0.006, 0, ENT.T * 0.6); g.add(L); g.add(R);
    [[L, 1], [R, -1]].forEach(function (d) {
      [0.05, -0.05].forEach(function (z) { var bar = new THREE.Mesh(unitBox, brassMat); bar.scale.set(0.024, 0.62, 0.024); bar.position.set(d[1] * (lw - 0.09), 1.15, z); d[0].add(bar); });
    });
    var entHit = new THREE.Mesh(unitBox, darkMat); entHit.visible = false; entHit.scale.set(ENT.W + 0.8, ENT.H + 2.6, 0.4); entHit.position.set(0, 2.6, ENT.T + 0.2); g.add(entHit);
    var lampBox = new THREE.Mesh(unitBox, lampMat); lampBox.scale.set(0.5, 0.05, 0.16); lampBox.position.set(0, 3.12, ENT.T + 0.16); g.add(lampBox);
    var lampLens = new THREE.Mesh(unitBox, lensMat); lampLens.scale.set(0.44, 0.012, 0.1); lampLens.position.set(0, 3.09, ENT.T + 0.17); g.add(lampLens);

    scene.add(g);
    return {
      group: g, doors: doors, hits: hits, entHit: entHit, ent: { L: L, R: R, angle: 0, target: 0 },
      update: function (dt) {
        var e = this.ent;
        e.angle = damp(e.angle, e.target, 3.2, dt); e.L.rotation.y = e.angle; e.R.rotation.y = -e.angle;
        doors.forEach(function (d) {
          d.angle = damp(d.angle, d.target, d.target > 1 ? 2.6 : 5, dt); d.hinge.rotation.y = d.angle;
          d.hot = damp(d.hot, d.target > 0.05 ? 1 : 0, 8, dt);
          d.word.color.set(INK).lerp(WHITE, d.hot);
        });
      }
    };
  }
  var WHITE = new THREE.Color('#fff6ea');

  /* where the camera rests outside and in the foyer */
  function introPose() {
    var d = Math.max(fitDist(4.2, 6.2, 0.35, 0.12), 5.6);
    return { p: V(0, 1.7, ENT.T + d), yaw: 0, pitch: Math.atan2(2.3 - 1.7, d) };
  }
  function foyerPose(sel) {
    if (!view.narrow) {
      var d = clamp(5.2 / view.tanH, 5.6, 7.3);         // far enough back to see all three doors and the corners
      return { p: V(0, EYE, -FOY.D + d), yaw: -(sel - 1) * 0.045, pitch: 0.04 };
    }
    var px = FOY.doorX[sel] * 0.42, pz = -0.9, dx = FOY.doorX[sel] - px, dz = -FOY.D - pz;
    return { p: V(px, EYE, pz), yaw: Math.atan2(-dx, -dz), pitch: 0.07 };
  }

  /* ───────── walking: where the camera is and how it gets there ───────── */
  var S = { mode: 'boot', sel: 1, room: null, scroll: 0, target: 0, focus: null, focusPic: null, focusAmt: 0, rail: null, lastInput: 0, acc: 0, accT: 0, cool: 0, keys: false, stopNow: -1, busy: false, next: null, doorT: 0 };
  var pose = { p: V(0, 1.7, 8), yaw: 0, pitch: 0 };
  var look = { x: 0, y: 0, tx: 0, ty: 0, lead: 0 };
  var shift = { x: 0, y: 0 };
  var gait = { phase: 0, amp: 0, last: V(0, 0, 0), prevScroll: 0 };
  var foyer = null;
  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

  function copyPose(a) { return { p: a.p.clone(), yaw: a.yaw, pitch: a.pitch }; }
  function setMode(m) { S.mode = m; ui.mode(); }

  /* a rail is a camera move through key poses; key times follow the distance walked (a key's `pace` stretches the stretch that ends at it).
     opt.ease shapes the pace of the whole move (default: ease in and out). opt.step runs every frame of the move.
     opt.follow = [a, b, far]: from key a to key b the walk flows. The pace changes smoothly from one stretch to the next,
     and you look at the spot `far` metres ahead on your path, the way a person looks into a turn before walking it. */
  function easeWalk(t) {            // up to pace, a steady walk, down to rest
    t = clamp(t, 0, 1);
    var a = 0.12, b = 0.2, v = 1 / (1 - (a + b) / 2), q = 1 - t;
    return t < a ? v * t * t / (2 * a) : t > 1 - b ? 1 - v * q * q / (2 * b) : v * (t - a / 2);
  }
  function startRail(keys, speed, minDur, done, opt) {
    var len = [0], total = 0, i, fol = opt && opt.follow;
    for (i = 1; i < keys.length; i++) {
      total += Math.max(0.6, keys[i].p.distanceTo(keys[i - 1].p)) * (keys[i].pace || 1) + (fol && i > fol[0] && i <= fol[1] ? 0 : Math.abs(angDiff(keys[i - 1].yaw, keys[i].yaw)) * 1.1) + (keys[i].wait || 0);
      len.push(total);
    }
    keys.forEach(function (k, j) { k.t = len[j] / total; });
    S.rail = {
      keys: keys, curve: new THREE.CatmullRomCurve3(keys.map(function (k) { return k.p; }), false, 'centripetal'),
      dur: REDUCED ? 0.01 : Math.max(minDur, isFinite(total) ? total / speed : minDur), t: 0, done: done, hurry: 1,
      ease: (opt && opt.ease) || easeIO, follow: fol, step: opt && opt.step, gaze: opt && opt.gaze
    };
    if (REDUCED) ui.blink();
  }
  function sampleRail(r, e) {
    var k = r.keys, i = 0;
    while (i < k.length - 2 && e > k[i + 1].t) i++;
    var h = Math.max(1e-6, k[i + 1].t - k[i].t), f = clamp((e - k[i].t) / h, 0, 1), sf = smooth(f), n = k.length - 1, g = f;
    if (r.follow) {              // the pace carries over each key instead of changing step there
      var m0 = paceAt(k, i), m1 = paceAt(k, i + 1), f2 = f * f, f3 = f2 * f;
      g = (f3 - 2 * f2 + f) * h * m0 + (3 * f2 - 2 * f3) + (f3 - f2) * h * m1;
    }
    var u = (i + g) / n;
    pose.p.copy(r.curve.getPoint(u));
    if (r.follow && i >= r.follow[0] && i < r.follow[1]) {
      var far = lookAhead(r, u); pose.yaw = Math.atan2(-(far.x - pose.p.x), -(far.z - pose.p.z));
      if (r.gaze) pose.yaw = r.gaze(pose.yaw);
    } else pose.yaw = angLerp(k[i].yaw, k[i + 1].yaw, sf);
    pose.pitch = lerp(k[i].pitch, k[i + 1].pitch, sf);
  }
  /* how fast the walk passes key j, in keys per unit of time: the harmonic mean of the two stretches that meet there */
  function paceAt(k, j) {
    var a = j > 0 ? 1 / Math.max(1e-6, k[j].t - k[j - 1].t) : 0, b = j < k.length - 1 ? 1 / Math.max(1e-6, k[j + 1].t - k[j].t) : 0;
    return !a ? b : !b ? a : 2 * a * b / (a + b);
  }
  /* the spot on the path a set distance ahead of the camera; past the end of the flowing stretch it runs straight on */
  function lookAhead(r, u) {
    var n = r.keys.length - 1, end = r.follow[1] / n, dist = r.follow[2] || 2, a = pose.p, da = 0, b, db, uu = u;
    for (var j = 0; j < 80; j++) {
      uu = Math.min(end, uu + 0.02);
      b = r.curve.getPoint(uu); db = b.distanceTo(pose.p);
      if (db >= dist) return a.clone().lerp(b, (dist - da) / Math.max(1e-6, db - da));
      if (uu >= end) return b.addScaledVector(r.curve.getTangent(end), dist - db);
      a = b; da = db;
    }
    return b;
  }

  function enterGallery() {
    if (S.mode !== 'intro' || S.rail) return;
    foyer.ent.target = Math.PI / 2;
    setMode('toFoyer');
    startRail([copyPose(pose), { p: V(0, EYE, ENT.T + 2.2), yaw: 0, pitch: 0.04 }, { p: V(0, EYE, -0.8), yaw: 0, pitch: 0.06 }, foyerPose(S.sel)], 2.5, 3.4, function () { setMode('foyer'); });
  }

  function openRoom(idx) {
    var room = buildRoom(idx);
    room.poses = room.stops.map(stopPose);
    S.room = room; S.sel = idx; S.scroll = S.target = 0; S.stopNow = -1; gait.prevScroll = 0;
    foyer.doors[idx].glow.visible = false;
    loadRoomPrints(room);
    return room;
  }
  /* The room after this one is built ahead, out of sight, while you stand at the end door: its walls painted, its photos fetched
     and sent to the graphics card. Then the walk to it has nothing left to wait for. */
  function prepare(n) {
    var B = buildRoom(n);
    B.group.visible = false; B.arriving = true; B.warm();
    loadRoomPrints(B);
    return B;
  }
  function dropNext() { if (S.next) { S.next.dispose(); S.next = null; } }
  function closeRoom() {
    var room = S.room; if (!room) return;
    dropNext();
    foyer.doors[room.idx].glow.visible = true;
    room.dispose(); S.room = null; S.focus = S.focusPic = null; S.focusAmt = 0; sharp.length = 0; up.length = 0;
    ui.panel(null);
  }

  function walkIn(idx) {
    var xk = FOY.doorX[idx], room = openRoom(idx);
    foyer.doors.forEach(function (d, k) { d.target = k === idx ? Math.PI / 2 : 0; });
    setMode('entering');
    startRail([
      copyPose(pose),
      { p: V(xk, EYE, -FOY.D + 2.9), yaw: 0, pitch: 0.03 },
      { p: V(xk, EYE, -FOY.D + 0.9), yaw: 0, pitch: 0.02 },
      copyPose(room.threshold),
      { p: room.inside.p.clone(), yaw: 0, pitch: room.inside.pitch, wait: 1.6 },
      copyPose(room.poses[0])
    ], 3.6, 4.4, function () { setMode('room'); });
  }

  function walkOut(then) {
    var room = S.room; if (!room) { if (then) then(); return; }
    unfocus();
    var idx = room.idx, xk = FOY.doorX[idx], keys = [copyPose(pose)], lz = pose.p.z - room.origin.z, lx = pose.p.x - room.origin.x;
    /* looking at the door already: walk on out through it and turn round in the foyer. Otherwise back out, eyes on the room. */
    var ahead = Math.abs(angDiff(pose.yaw, Math.PI)) < 1.1, y = ahead ? Math.PI : 0, end = foyerPose(idx);
    if (lz < -5.8) keys.push({ p: V(room.origin.x + (lx >= 0 ? 2.9 : -2.9), EYE, room.origin.z - 6.2), yaw: y, pitch: 0 });   // round the title wall
    keys.push({ p: room.inside.p.clone(), yaw: y, pitch: 0 }, { p: room.threshold.p.clone(), yaw: y, pitch: 0 }, { p: V(xk, EYE, -FOY.D + 1.4), yaw: y, pitch: 0.03 });
    if (ahead) keys.push({ p: V((xk + end.p.x) / 2, EYE, (-FOY.D + 1.4 + end.p.z) / 2), yaw: xk > 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0.03 });   // the turn goes by the middle of the foyer, not the near wall
    keys.push(end);
    S.sel = idx;
    setMode('leaving');
    startRail(keys, 3.6, 2.6, function () {
      foyer.doors[idx].target = 0;
      setMode('foyer');
      S.busy = true;
      setTimeout(function () { S.busy = false; if (S.room === room) closeRoom(); if (then) then(); }, REDUCED ? 30 : 650);
    });
  }

  /* go to a room from wherever you are. Inside another room, the screen dips and you start at its door. */
  function goRoom(idx) {
    if (S.rail || S.busy) return;
    if (S.mode === 'intro') { foyer.ent.target = Math.PI / 2; ui.cut(function () { pose = copyPose(foyerPose(idx)); S.sel = idx; setMode('foyer'); walkIn(idx); }); return; }
    if (S.room && S.room.idx === idx) { if (S.mode === 'room') jumpStop(0); return; }
    if (S.room) {
      ui.cut(function () {
        foyer.doors.forEach(function (d) { d.angle = d.target = 0; });
        closeRoom(); pose = copyPose(foyerPose(idx)); S.sel = idx; setMode('foyer'); walkIn(idx);
      });
      return;
    }
    walkIn(idx);
  }
  function goFoyer() {
    if (S.rail || S.busy) return;
    if (S.mode === 'intro') enterGallery();
    else if (S.room) walkOut();
  }
  /* At the end of a room you stand facing its door. Next room is one unbroken walk: straight on through that door,
     round through the foyer in a half circle to the next door as it swings open, in, past the title wall, to the first picture.
     Rooms share the same ground, so only one can be seen at a time. The next one stands ready out of sight (see prepare),
     and the two change places just after you step into the foyer, when every door is behind your back. */
  function nextRoom() {
    var A = S.room;
    if (!A || S.rail || S.busy) return;
    var n = (A.idx + 1) % 3, xa = FOY.doorX[A.idx], xb = FOY.doorX[n], dir = xb > xa ? 1 : -1, r = Math.abs(xb - xa) / 2, z0 = -FOY.D + 1.6, PI = Math.PI;   // z0: how far into the foyer the turn begins and ends, so you meet the next door head on
    unfocus();
    while (sharp.length) dull(sharp[0]);
    var B = S.next && S.next.idx === n && !S.next.dead ? S.next : prepare(n);      // ready and waiting, unless you were quicker than the builders
    S.next = null;
    B.poses = B.stops.map(stopPose);
    var turn = r < 2 ? 1.25 : 0.85;                       // the tight turn to the door next to yours is walked a little slower than the wide one across the foyer
    var first = copyPose(B.poses[0]); first.pace = first.p.distanceTo(B.inside.p) > 6 ? 0.7 : 0.8;   // and the last stretch, along the room to its first picture, a little quicker
    function arc(deg) { var t = deg * PI / 180; return { p: V(xa + dir * r * (1 - Math.cos(t)), EYE, z0 + r * Math.sin(t)), yaw: 0, pitch: 0.03, pace: turn }; }
    var swapped = false, opened = false;
    function swap() {
      swapped = true;
      foyer.doors[A.idx].target = 0;                      // the door you came through falls shut behind you
      closeRoom();
      S.room = B; S.sel = n; S.scroll = S.target = 0; S.stopNow = -1; gait.prevScroll = 0;
      B.group.visible = true; foyer.doors[n].glow.visible = false;
      ui.loading();
    }
    function open() { opened = true; foyer.doors[n].target = PI / 2; }
    setMode('through');
    startRail([
      copyPose(pose),
      { p: V(xa, EYE, A.origin.z - 2.0), yaw: PI, pitch: 0 },
      { p: V(xa, EYE, z0), yaw: PI, pitch: 0.02, pace: 0.9 },
      arc(45), arc(90), arc(135),
      { p: V(xb, EYE, z0), yaw: 0, pitch: 0.02, pace: turn },
      copyPose(B.threshold),
      { p: B.inside.p.clone(), yaw: 0, pitch: B.inside.pitch, wait: 1.3 },
      first
    ], 3.1, 6, function () {
      if (!swapped) swap();
      if (!opened) open();
      B.arriving = false; B.lit = true;
      setMode('room');
    }, {
      ease: easeWalk, follow: [1, 7, Math.min(1.5 * r, 3.2)],
      /* in the second half of the turn the eyes go to the door you are walking to */
      gaze: function (yaw) {
        var w = smooth((dir * (pose.p.x - xa) / (2 * r) - 0.4) / 0.4);
        return w > 0 ? angLerp(yaw, Math.atan2(-(xb - pose.p.x), -(-FOY.D - 1.5 - pose.p.z)), w) : yaw;
      },
      step: function () {
        if (!swapped && pose.p.z > -FOY.D + 0.3) swap();
        if (swapped && !opened && Math.abs(pose.p.x - xb) < 2.2) open();     // coming round to it: the next door opens, so it is swinging as it comes into view
        if (opened && !B.lit && Math.abs(pose.p.x - xb) < 0.6) B.lit = true;   // and its lights come up as you walk towards it
      }
    });
  }
  /* the name top left: back out to the front door */
  function goStreet() {
    if (S.rail || S.busy || S.mode === 'intro') return;
    unfocus();
    ui.cut(function () {
      foyer.doors.forEach(function (d) { d.angle = d.target = 0; });
      closeRoom();
      foyer.ent.angle = foyer.ent.target = 0;
      pose = copyPose(introPose()); gait.last.copy(pose.p);
      setMode('intro'); setHash('');
    });
  }

  function roomPose(room, sc) {
    var n = room.poses.length, i = clamp(Math.floor(sc), 0, n - 2), f = clamp(sc - i, 0, 1);
    var A = room.poses[i], B = room.poses[i + 1], sf = A.yaw === B.yaw ? f : smooth(f);
    return { p: A.p.clone().lerp(B.p, sf), yaw: angLerp(A.yaw, B.yaw, sf), pitch: lerp(A.pitch, B.pitch, sf) };
  }
  function focusOn(pic) {
    if (!S.room || S.mode !== 'room') return;
    S.focus = S.focusPic = pic;
    if (pic.stop != null) S.target = pic.stop;
    ui.panel(pic);
    var room = S.room, i = room.pics.indexOf(pic);
    sharpen(room, pic, function () {            // then the two beside it, so stepping on stays sharp
      if (S.focus !== pic) return;
      [i + 1, i - 1].forEach(function (j) { if (room.pics[j]) sharpen(room, room.pics[j]); });
    });
  }
  function unfocus() { if (!S.focus) return; S.focus = null; ui.panel(null); }
  function stepFocus(dir) {
    var pics = S.room.pics, i = pics.indexOf(S.focus) + dir;
    if (i >= 0 && i < pics.length) focusOn(pics[i]);
  }
  /* a long jump goes through a blink, so the camera never flies through the title wall */
  function jumpStop(i) {
    if (!S.room || S.rail || S.busy) return;
    unfocus();
    i = clamp(i, 0, S.room.stops.length - 1);
    if (Math.abs(i - S.scroll) <= 1.5) { S.target = i; S.lastInput = performance.now(); return; }
    ui.cut(function () { if (!S.room) return; S.target = S.scroll = gait.prevScroll = i; pose = copyPose(S.room.poses[i]); });
  }
  function stepStop(dir) {
    if (!S.room) return;
    S.target = clamp(Math.round(S.target) + dir, 0, S.room.stops.length - 1); S.lastInput = performance.now();
  }

  /* ───────── the frame ───────── */
  var lastT = 0, fps = { v: 60 };
  function tick(now) {
    requestAnimationFrame(tick);
    var raw = (now - lastT) / 1000 || 0.016, dt = Math.min(0.05, raw); lastT = now;
    if (raw > 0 && raw < 1) fps.v = fps.v * 0.95 + (1 / raw) * 0.05;
    var room = S.room, a;

    if (S.rail) {
      var r = S.rail; r.hurry = damp(r.hurry, 1, 1.2, dt);
      r.t += dt / r.dur * r.hurry;
      sampleRail(r, r.ease(Math.min(1, r.t)));
      if (r.follow && !REDUCED) { r.yaw = r.yaw == null ? pose.yaw : angLerp(r.yaw, pose.yaw, 1 - Math.exp(-9 * dt * r.hurry)); pose.yaw = r.yaw; }   // the head eases into each turn
      if (r.step) r.step();
      if (r.t >= 1) { S.rail = null; if (r.done) r.done(); }
      room = S.room;                                   // a walk into the next room changes rooms on the way
    } else if (S.mode === 'intro' || S.mode === 'foyer') {
      var tp = S.mode === 'intro' ? introPose() : foyerPose(S.sel);
      a = 1 - Math.exp(-4 * dt);
      pose.p.lerp(tp.p, a); pose.yaw = angLerp(pose.yaw, tp.yaw, a); pose.pitch = lerp(pose.pitch, tp.pitch, a);
    } else if (S.mode === 'room' && room) {
      if (!ptr.down && now - S.lastInput > 150) S.target = Math.round(S.target);
      S.scroll = damp(S.scroll, S.target, 5.2, dt);
      var want = S.focus ? focusPose(S.focus) : roomPose(room, S.scroll);
      a = 1 - Math.exp(-(S.focus || S.focusAmt > 0.03 ? 4.6 : 16) * dt);
      pose.p.lerp(want.p, a); pose.yaw = angLerp(pose.yaw, want.yaw, a); pose.pitch = lerp(pose.pitch, want.pitch, a);
      var sn = Math.round(S.scroll);
      if (sn !== S.stopNow) { S.stopNow = sn; ui.caption(); }
      /* half a second at the end door and the next room starts to get ready; walk back into the room and it is let go again */
      var endDoor = room.stops[sn] && room.stops[sn].door && Math.abs(S.scroll - sn) < 0.08 && !S.focus;
      S.doorT = endDoor ? (S.doorT || 0) + dt : 0;
      if (endDoor && S.doorT > 0.5 && !S.next) S.next = prepare((room.idx + 1) % 3);
      else if (S.next && sn < room.stops.length - 2) dropNext();
    }

    S.focusAmt = damp(S.focusAmt, S.focus ? 1 : 0, 4.5, dt);
    if (!S.focus && S.focusAmt < 0.01) S.focusPic = null;
    sharpTick();
    if (room) {
      var lit = S.mode === 'leaving' ? 0.25 : S.mode === 'through' ? (room.arriving ? (room.lit ? 1 : 0) : 0.25) : (S.mode === 'entering' && S.rail && S.rail.t < 0.3) ? 0 : 1;
      room.light = damp(room.light, lit, 1.5, dt);
      room.pics.forEach(function (p) { if (p.tex && p.fade < 1) p.fade = Math.min(1, p.fade + dt * 1.5); });
      room.setLight(0.14 + 0.86 * smooth(room.light), S.focusPic, smooth(S.focusAmt), hover.pic);
    }
    foyer.update(dt);
    if (!S.rail && (S.mode === 'foyer' || S.mode === 'intro')) {
      foyer.doors.forEach(function (d, k) {
        var ajar = S.mode === 'foyer' && !S.room && (hover.door === k || ((view.narrow || S.keys) && k === S.sel));
        d.target = ajar ? 0.5 : 0;
      });
    }
    foyer.ent.target = S.mode === 'intro' ? (hover.ent ? 0.1 : 0) : Math.PI / 2;

    if (!isFinite(pose.p.x + pose.p.y + pose.p.z + pose.yaw + pose.pitch)) {     // never let one bad number black out the room
      var safe = room && room.poses ? room.poses[clamp(Math.round(S.scroll) || 0, 0, room.poses.length - 1)] : S.mode === 'intro' ? introPose() : foyerPose(S.sel);
      pose = copyPose(safe); gait.last.copy(pose.p);
      if (S.rail) { var rr = S.rail; S.rail = null; if (rr.done) rr.done(); }
    }
    /* the head: a small lean with the mouse, a glance ahead while walking, a footstep */
    var k = S.focus ? 0.3 : 1;
    look.x = damp(look.x, look.tx * k, 4, dt); look.y = damp(look.y, look.ty * k, 4, dt);
    var vel = (S.scroll - gait.prevScroll) / dt; gait.prevScroll = S.scroll;
    look.lead = damp(look.lead, S.mode === 'room' && !S.focus ? clamp(vel * 0.07, -0.16, 0.16) : 0, 5, dt);
    var moved = pose.p.distanceTo(gait.last); gait.last.copy(pose.p);
    gait.phase += moved; gait.amp = damp(gait.amp, REDUCED ? 0 : clamp(moved / dt / 1.3, 0, 1), 5, dt);
    camera.position.copy(pose.p); camera.position.y += Math.sin(gait.phase * 4.4) * 0.011 * gait.amp;
    camera.rotation.set(pose.pitch + look.y, pose.yaw + look.x - look.lead, 0);

    var sx = S.focus ? ui.space.x / 2 : 0, sy = S.focus ? -ui.space.y / 2 : 0;
    shift.x = damp(shift.x, sx, 4.5, dt); shift.y = damp(shift.y, sy, 4.5, dt);
    if (Math.abs(shift.x) > 0.5 || Math.abs(shift.y) > 0.5) camera.setViewOffset(view.w, view.h, -shift.x, -shift.y, view.w, view.h);
    else if (camera.view) camera.clearViewOffset();

    if (hover.dirty) { hover.dirty = false; doHover(); }
    while (warmQ.length && warmQ[0][0].dead) warmQ.shift();
    if (warmQ.length && raw < Math.max(0.05, 1.6 / fps.v)) renderer.initTexture(warmQ.shift()[1]);   // one a frame, and not right after a frame that ran long
    renderer.render(scene, camera);

    /* a phone draws at its full sharpness; one that cannot keep up at that goes back to the lighter picture */
    if (view.sharp && raw < 0.25 && S.mode === 'room' && room && !room.loading && !S.rail) {
      view.lag = fps.v < 38 ? (view.lag || 0) + raw : Math.max(0, (view.lag || 0) - raw * 0.5);
      if (view.lag > 4) { view.slow = true; layout(true); }
    }
  }

  /* ───────── size ───────── */
  function layout(force) {
    var w = stage.clientWidth || window.innerWidth || 0, h = stage.clientHeight || window.innerHeight || 0;
    /* a page that is loaded out of sight has no size yet: work with a stand-in until the real one arrives */
    if (w < 16 || h < 16) { if (view.w >= 16) return; w = 1280; h = 720; }
    if (force !== true && w === view.w && h === view.h && view.dpr === (window.devicePixelRatio || 1)) return;
    view.dpr = window.devicePixelRatio || 1;
    view.w = w; view.h = h; view.aspect = w / h;
    view.vfov = view.aspect >= 1 ? 50 : lerp(64, 50, clamp((view.aspect - 0.5) / 0.5, 0, 1));
    view.tanV = Math.tan(view.vfov * Math.PI / 360); view.tanH = view.tanV * view.aspect;
    view.narrow = 4.4 / view.tanH > 7.3;
    view.small = Math.min(w, h) < 560;
    view.phone = w < 760;                                  // the same line the page's styles draw
    /* phones have the densest screens and the smallest pictures: let them draw every pixel they have, up to 3× */
    view.sharp = view.small && !view.slow && view.dpr > 2;
    renderer.setPixelRatio(Math.min(view.dpr, view.sharp ? 3 : 2));
    renderer.setSize(w, h, false);
    camera.fov = view.vfov; camera.aspect = view.aspect; camera.updateProjectionMatrix();
    document.body.classList.toggle('narrow', view.narrow);
    ui.measure();
    if (S.room) S.room.poses = S.room.stops.map(stopPose);
  }

  /* ───────── hands: wheel, drag, click, keys ───────── */
  var ptr = { down: false, x: 0, y: 0, x0: 0, y0: 0, t0: 0, moved: false, vx: 0 };
  var hover = { x: 0, y: 0, dirty: false, door: -1, ent: false, pic: null, on: false };

  function pick(cx, cy, list) {
    var r = stage.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height * 2 - 1));
    ray.setFromCamera(ndc, camera);
    var hit = ray.intersectObjects(list, false);
    return hit.length ? hit[0].object : null;
  }
  function doHover() {
    var d = -1, e = false, p = null, o;
    if (hover.on && !S.rail) {
      if (S.mode === 'foyer') { o = pick(hover.x, hover.y, foyer.hits); if (o) d = o.userData.door; }
      else if (S.mode === 'intro') e = !!pick(hover.x, hover.y, [foyer.entHit]);
      else if (S.mode === 'room' && S.room) { o = pick(hover.x, hover.y, S.room.targets); if (o) p = o.userData.pic; }
    }
    if (d >= 0 && d !== hover.door) { S.sel = d; S.keys = false; ui.sel(); }
    hover.door = d; hover.ent = e; hover.pic = p;
    stage.style.cursor = d >= 0 || e || (p && p !== S.focus) ? 'pointer' : '';
  }
  function click(cx, cy) {
    if (S.rail) { S.rail.hurry = 3; return; }
    var o;
    if (S.mode === 'intro') { if (pick(cx, cy, [foyer.entHit])) enterGallery(); return; }
    if (S.mode === 'foyer') { o = pick(cx, cy, foyer.hits); if (o) goRoom(o.userData.door); return; }
    if (S.mode === 'room' && S.room) {
      o = pick(cx, cy, S.room.targets);
      if (o && o.userData.pic !== S.focus) focusOn(o.userData.pic); else if (S.focus) unfocus();
    }
  }
  function wheel(d) {
    var now = performance.now();
    if (now - S.accT > 320) S.acc = 0;
    S.accT = now;
    if (S.rail) { S.rail.hurry = 2.6; return; }
    if (S.mode === 'intro') { S.acc += d; if (S.acc > 50) { S.acc = 0; enterGallery(); } return; }
    if (S.mode === 'foyer') { S.acc += d; if (Math.abs(S.acc) > 90) { S.sel = clamp(S.sel + (S.acc > 0 ? 1 : -1), 0, 2); S.acc = 0; S.keys = true; ui.sel(); } return; }
    if (S.mode === 'room' && S.room) {
      if (S.focus) { if (now < S.cool) return; S.acc += d; if (Math.abs(S.acc) > 80) { stepFocus(S.acc > 0 ? 1 : -1); S.acc = 0; S.cool = now + 320; } return; }
      S.target = clamp(S.target + d / 250, 0, S.room.stops.length - 1); S.lastInput = now;
    }
  }
  window.addEventListener('wheel', function (e) {
    if (e.target.closest && e.target.closest('.sheet')) return;
    e.preventDefault();
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    wheel(d * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 500 : 1));
  }, { passive: false });

  stage.addEventListener('pointerdown', function (e) {
    ptr.down = true; ptr.x = ptr.x0 = e.clientX; ptr.y = ptr.y0 = e.clientY; ptr.t0 = performance.now(); ptr.moved = false; ptr.vx = 0;
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  });
  stage.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') {
      hover.on = true; hover.x = e.clientX; hover.y = e.clientY; hover.dirty = true;
      look.tx = -(e.clientX / view.w * 2 - 1) * 0.075; look.ty = -(e.clientY / view.h * 2 - 1) * 0.045;
    }
    if (!ptr.down) return;
    var dx = e.clientX - ptr.x, dy = e.clientY - ptr.y; ptr.x = e.clientX; ptr.y = e.clientY;
    if (Math.abs(ptr.x - ptr.x0) + Math.abs(ptr.y - ptr.y0) > 8) ptr.moved = true;
    if (ptr.moved && S.mode === 'room' && S.room && !S.focus && !S.rail) {
      var step = (-dx - dy * 0.8) / Math.min(460, view.w * 0.62);
      S.target = clamp(S.target + step, 0, S.room.stops.length - 1); S.lastInput = performance.now();
      ptr.vx = ptr.vx * 0.6 + step * 0.4;
    }
  });
  function pointerEnd(e) {
    if (!ptr.down) return; ptr.down = false;
    var dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, quick = performance.now() - ptr.t0 < 600;
    if (!ptr.moved) { if (quick && e.type === 'pointerup') click(e.clientX, e.clientY); return; }
    var swipe = Math.abs(dx) > Math.abs(dy) ? dx : dy * 0.9;
    if (S.mode === 'room' && S.room && !S.focus) { S.target = clamp(S.target + clamp(ptr.vx * 7, -1.4, 1.4), 0, S.room.stops.length - 1); S.lastInput = performance.now() - 100; }
    else if (S.mode === 'room' && S.focus && Math.abs(swipe) > 44) stepFocus(swipe < 0 ? 1 : -1);
    else if (S.mode === 'foyer' && Math.abs(swipe) > 40) { S.sel = clamp(S.sel + (swipe < 0 ? 1 : -1), 0, 2); S.keys = true; ui.sel(); }
    else if (S.mode === 'intro' && dy < -50) enterGallery();
  }
  stage.addEventListener('pointerup', pointerEnd);
  stage.addEventListener('pointercancel', pointerEnd);
  stage.addEventListener('pointerleave', function () { hover.on = false; hover.dirty = true; look.tx = look.ty = 0; });

  window.addEventListener('keydown', function (e) {
    var t = e.target, tag = t && t.tagName;
    if (e.metaKey || e.ctrlKey || e.altKey || tag === 'INPUT' || tag === 'TEXTAREA') return;
    var onButton = tag === 'BUTTON' || tag === 'A', key = e.key, fwd = key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown', back = key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp';
    var go = (key === 'Enter' || key === ' ') && !onButton;
    if (key === 'Escape') { if (ui.closeSheets()) return; if (S.focus) unfocus(); else if (S.mode === 'room') goFoyer(); return; }
    if (S.rail) { if (go || fwd) S.rail.hurry = 3; return; }
    if (S.mode === 'intro') { if (go || fwd) { e.preventDefault(); enterGallery(); } return; }
    if (S.mode === 'foyer') {
      if (fwd || back) { e.preventDefault(); S.sel = clamp(S.sel + (fwd ? 1 : -1), 0, 2); S.keys = true; ui.sel(); }
      else if (go) { e.preventDefault(); goRoom(S.sel); }
      return;
    }
    if (S.mode === 'room' && S.room) {
      if (fwd || back) { e.preventDefault(); if (S.focus) stepFocus(fwd ? 1 : -1); else stepStop(fwd ? 1 : -1); }
      else if (key === 'Home') jumpStop(0);
      else if (key === 'End') jumpStop(S.room.stops.length - 1);
      else if (go) { e.preventDefault(); var st = S.room.stops[Math.round(S.scroll)]; if (S.focus) unfocus(); else if (st && st.pics.length) focusOn(S.room.pics[st.pics[0]]); }
    }
  });
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) { try { new ResizeObserver(layout).observe(stage); } catch (e) {} }

  /* ───────── the page around the stage ───────── */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function copyText(text, btn) {
    var done = function () { var t = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = t; }, 1600); };
    try { navigator.clipboard.writeText(text).then(done, function () { selectIn(btn.previousElementSibling); }); } catch (e) { selectIn(btn.previousElementSibling); }
  }
  function selectIn(node) { try { var r = document.createRange(); r.selectNodeContents(node); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} }

  var ui = {
    space: { x: 0, y: 0 }, ticksFor: null,

    mode: function () {
      var m = S.mode, inRoom = m === 'room';
      document.body.setAttribute('data-mode', m);
      $('intro').hidden = m !== 'intro';
      $('foyerUi').hidden = m !== 'foyer' || !!S.room;
      $('roomUi').hidden = !inRoom;
      $('foyerHint').textContent = view.narrow ? 'Swipe to look, tap a door' : 'Choose a door';
      if (inRoom) { ui.ticks(); ui.caption(); setHash(S.room.id); }
      else if (m === 'foyer') setHash('foyer');
      ui.sel(); ui.tools();
    },

    sel: function () {
      [].forEach.call(document.querySelectorAll('#chips [data-room]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-room') === S.sel)); });
    },

    ticks: function () {
      var room = S.room, box = $('ticks');
      if (!room || ui.ticksFor === room) return;
      ui.ticksFor = room; box.textContent = '';
      room.stops.forEach(function (s, i) {
        var b = el('button', s.door ? 'tick door' : 'tick');
        b.type = 'button';
        b.setAttribute('aria-label', s.door ? 'The door' : (s.title || room.pics[s.pics[0]].title));
        b.addEventListener('click', function () { jumpStop(i); });
        box.appendChild(b);
      });
    },

    caption: function () {
      var room = S.room; if (!room || S.mode !== 'room') return;
      var i = clamp(S.stopNow < 0 ? 0 : S.stopNow, 0, room.stops.length - 1), s = room.stops[i], n = room.stops.length - 1;
      $('doorUi').hidden = !s.door;
      $('count').textContent = s.door ? 'end of ' + room.id : pad2(i + 1) + ' / ' + pad2(n);
      $('capTitle').textContent = s.door ? 'The door' : (s.title || room.pics[s.pics[0]].title);
      if (s.door) $('nextRoom').textContent = 'Next room: ' + ROOM_IDS[(room.idx + 1) % 3];
      [].forEach.call($('ticks').children, function (b, k) { b.setAttribute('aria-current', String(k === i)); });
    },

    /* the card for one picture: who it is, its number, the room. Nothing else. */
    panel: function (pic) {
      var p = $('panel');
      if (!pic) { p.hidden = true; ui.space.x = ui.space.y = 0; document.body.classList.remove('focused'); return; }
      var room = S.room, body = $('panelBody'), num = $('panelCount'), more = [pic.item.place, pic.item.year].filter(Boolean).join(', ');
      body.textContent = ''; num.textContent = '';
      if (pic.name) body.appendChild(el('p', 'eyebrow', room.id));          // a travel picture has no name: the room is its title
      body.appendChild(el('h2', '', pic.name || cap(room.id)));
      if (more) body.appendChild(el('p', 'note', more));
      if (pic.item.note) body.appendChild(el('p', 'note', pic.item.note));
      if (store.can) body.appendChild(store.tools(pic));
      if (pic.name) num.appendChild(el('span', 'proom', room.id + ' · '));   // on a phone the room sits in front of the number
      num.appendChild(document.createTextNode(pic.count));

      p.hidden = false; document.body.classList.add('focused');
      p.scrollTop = 0;
      ui.measure();
    },

    measure: function () {
      var p = $('panel');
      if (!p || p.hidden) { ui.space.x = ui.space.y = 0; return; }
      var r = p.getBoundingClientRect();
      if (view.phone) { ui.space.x = 0; ui.space.y = Math.min(r.height, view.h * 0.4); }
      else { ui.space.x = Math.min(r.right + 6, view.w * 0.5); ui.space.y = 0; }
    },

    loading: function () { $('loadbar').hidden = !(S.room && S.room.loading > 0); },
    cut: function (fn) {
      var v = $('veil'), lift = function () { v.classList.remove('on'); };
      v.classList.add('on'); S.busy = true;
      setTimeout(function () {
        S.busy = false;
        try { fn(); } finally { requestAnimationFrame(lift); setTimeout(lift, 400); }   // a page that is out of sight gets no frames, so a timer backs the frame up
      }, 280);
    },
    blink: function () { var v = $('veil'); v.classList.add('on'); setTimeout(function () { v.classList.remove('on'); }, 160); },
    closeSheets: function () {
      var any = false;
      ['contact', 'curator'].forEach(function (id) { if (!$(id).hidden) { $(id).hidden = true; any = true; } });
      if (any) toStage();
      return any;
    },
    tools: function () { $('addBtn').hidden = !(store.can && S.mode === 'room'); },
    say: function (msg) { var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(ui.sayT); ui.sayT = setTimeout(function () { t.hidden = true; }, 4200); }
  };

  /* Shown full screen inside the studio's own site (samatarstudios.com loads this page in a frame, with ?site in the address):
     tell that page which room you are in, so its address can follow, and take a room from it when its address changes. */
  var FRAMED = window.parent !== window && /[?&]site\b/.test(location.search);
  function setHash(name) {
    try { if (location.hash.replace('#', '') !== name) history.replaceState(null, '', name ? '#' + name : location.pathname + location.search); } catch (e) {}
    if (FRAMED) try { window.parent.postMessage({ samatar: 'hash', hash: name }, '*'); } catch (e) {}
  }
  if (FRAMED) window.addEventListener('message', function (e) {
    var d = e.data;
    if (d && d.samatar === 'go' && /^#(foyer|portraits|brands|travel|contact)$/.test(d.hash)) location.hash = d.hash;
  });
  function route() {
    var name = (location.hash || '').replace('#', ''), idx = ROOM_IDS.indexOf(name);
    if (idx >= 0) goRoom(idx);
    else if (name === 'foyer' && S.mode === 'intro') enterGallery();
    else if (name === 'contact') {           /* a link to the contact details: the card opens where you are, and the address goes back to that place */
      $('contact').hidden = false;
      setHash(S.mode === 'intro' ? '' : S.room ? S.room.id : 'foyer');
    }
  }

  /* after a button has done its job, the keys go back to walking */
  function toStage() { try { stage.focus({ preventScroll: true }); } catch (e) {} }
  function bindUi() {
    function act(id, fn) { $(id).addEventListener('click', function () { fn(); toStage(); }); }
    act('enter', enterGallery); act('home', goStreet); act('back', goFoyer); act('toFoyer', goFoyer); act('nextRoom', nextRoom);
    [].forEach.call(document.querySelectorAll('[data-room]'), function (b) { b.addEventListener('click', function () { goRoom(+b.getAttribute('data-room')); toStage(); }); });
    act('panelClose', unfocus);
    $('prev').addEventListener('click', function () { stepFocus(-1); });
    $('next').addEventListener('click', function () { stepFocus(1); });
    $('contactBtn').addEventListener('click', function () { $('contact').hidden = false; });
    [].forEach.call(document.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { $(b.getAttribute('data-close')).hidden = true; toStage(); }); });
    $('mail').textContent = DATA.studio.email; $('mail').href = 'mailto:' + DATA.studio.email;
    $('mailCopy').addEventListener('click', function () { copyText(DATA.studio.email, $('mailCopy')); });
    $('instaName').textContent = DATA.studio.instagram;
    $('insta').href = 'https://instagram.com/' + DATA.studio.instagram;
    $('insta').setAttribute('aria-label', 'Instagram: @' + DATA.studio.instagram);
    $('addBtn').addEventListener('click', function () { store.open(); });
    window.addEventListener('hashchange', route);
  }

  /* without WebGL: the same pictures as a plain page */
  function plainPage() {
    var box = document.getElementById('plain'), data = window.SAMATAR;
    if (!box) return;
    document.body.setAttribute('data-mode', 'plain');
    ['intro', 'foyerUi', 'roomUi'].forEach(function (id) { var n = document.getElementById(id); if (n) n.hidden = true; });
    box.hidden = false;
    if (!data) return;
    function section(title) { var s = document.createElement('section'); var h = document.createElement('h2'); h.textContent = title; s.appendChild(h); box.appendChild(s); return s; }
    function list(sec, names) { var ul = document.createElement('ul'); names.forEach(function (n) { var li = document.createElement('li'); li.textContent = n; ul.appendChild(li); }); sec.appendChild(ul); }
    /* photos where there are photos, names where there are none yet */
    function grid(sec, items, alt, caption) {
      var g = document.createElement('div'); g.className = 'plain-grid';
      items.forEach(function (t, i) {
        if (!t.src) return;
        var f = document.createElement('figure'), im = document.createElement('img');
        im.src = t.small || t.src; im.alt = alt(t, i); im.loading = 'lazy'; f.appendChild(im);
        if (caption && t.title) { var c = document.createElement('figcaption'); c.textContent = t.title; f.appendChild(c); }
        g.appendChild(f);
      });
      sec.appendChild(g);
    }
    function has(items) { return items.some(function (t) { return !!t.src; }); }
    var po = section('portraits');
    if (has(data.rooms.portraits)) grid(po, data.rooms.portraits, function (t) { return 'Portrait: ' + t.title; }, true);
    else list(po, data.rooms.portraits.map(function (p) { return p.title; }));
    var br = section('brands');
    if (data.rooms.brands.some(function (b) { return has(b.pictures); })) {
      data.rooms.brands.forEach(function (b) {
        var h = document.createElement('h3'); h.textContent = b.title; br.appendChild(h);
        grid(br, b.pictures, function (t, i) { return b.title + ', picture ' + (i + 1); }, false);
      });
    } else list(br, data.rooms.brands.map(function (b) { return b.title; }));
    grid(section('travel'), data.rooms.travel, function (t, i) { return 'Travel picture ' + (i + 1); }, false);
  }

  /* ───────── hanging photos without touching code ─────────
     Inside a Claude preview, people who can edit it can hang a photo in any frame.
     The file goes to the preview's own storage, and a small record says which frame it hangs in.
     Anywhere else (a normal web address) this part stays switched off and pictures.js is the list. */
  var store = {
    hung: {}, can: false, db: null, assets: null, busy: false,

    init: function () {
      if (!window.claude || typeof window.claude.use !== 'function') return;
      Promise.all([window.claude.use('db'), window.claude.use('assets')]).then(function (r) {
        store.db = r[0]; store.assets = r[1];
        if (store.db) {
          try {
            store.db.collection('hung').onSnapshot(function (snap) {
              var map = {};
              snap.docs.forEach(function (d) {
                var v = d.data();
                if (v && typeof v.asset === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(v.asset)) map[d.id] = { url: '/_blob/' + v.asset, asset: v.asset };
              });
              store.hung = map;
              if (S.room) { loadRoomPrints(S.room); if (S.focus) ui.panel(S.focus); }
            }, function () {});
          } catch (e) {}
        }
        store.can = !!(store.db && store.assets);
        ui.tools();
      }, function () {});
    },

    /* make a photo a sensible size before it is stored */
    shrink: function (file) {
      function draw(src, w, h) {
        var k = Math.min(1, 1800 / Math.max(w, h)), c = cv(w * k, h * k);
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        return new Promise(function (res, rej) { c.toBlob(function (b) { if (b) res({ blob: b, w: c.width, h: c.height }); else rej(new Error('encode')); }, 'image/jpeg', 0.88); });
      }
      if (window.createImageBitmap) {
        return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bm) { return draw(bm, bm.width, bm.height); });
      }
      return new Promise(function (res, rej) {
        var im = new Image(), u = URL.createObjectURL(file);
        im.onload = function () { draw(im, im.naturalWidth, im.naturalHeight).then(res, rej); URL.revokeObjectURL(u); };
        im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); };
        im.src = u;
      });
    },

    hang: function (pic, file) {
      var old = store.hung[pic.key];
      return store.shrink(file).then(function (s) {
        return store.assets.upload(s.blob, { type: 'image/jpeg' }).then(function (up) {
          return store.db.doc('hung/' + pic.key).set({ asset: up.id, w: s.w, h: s.h, at: Date.now() }).then(function () {
            if (old && old.asset !== up.id) store.assets.delete(old.asset).catch(function () {});
          });
        });
      });
    },
    takeDown: function (pic) {
      var old = store.hung[pic.key]; if (!old) return Promise.resolve();
      return store.db.doc('hung/' + pic.key).delete().then(function () { return store.assets.delete(old.asset).catch(function () {}); });
    },
    why: function (e) {
      var c = e && e.code;
      if (c === 'too_large') return 'That file is too large to store.';
      if (c === 'unsupported_type') return 'That file type cannot be stored. Use a JPEG or PNG.';
      if (c === 'not_granted' || c === 'not_writer') return 'Only people who can edit this preview can hang photos.';
      if (c === 'quota_exceeded') return 'The storage for this preview is full.';
      return 'That did not save. Check the connection and try again.';
    },

    /* the two buttons on a picture card */
    tools: function (pic) {
      var box = el('div', 'curate'), hung = !!store.hung[pic.key];
      var lab = el('label', 'btn ghost', hung || !pic.isPoster ? 'Replace this photo' : 'Hang a photo here');
      var inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.id = 'hangOne'; inp.className = 'sr';
      lab.appendChild(inp); box.appendChild(lab);
      var msg = el('p', 'small');
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        msg.textContent = 'Hanging…';
        store.hang(pic, f).then(function () { msg.textContent = 'Hung.'; }, function (e) { msg.textContent = store.why(e); });
      });
      if (hung) {
        var down = el('button', 'btn ghost', 'Take it down'); down.type = 'button';
        down.addEventListener('click', function () { msg.textContent = 'Taking it down…'; store.takeDown(pic).then(function () { msg.textContent = 'Taken down.'; }, function (e) { msg.textContent = store.why(e); }); });
        box.appendChild(down);
      }
      box.appendChild(msg);
      return box;
    },

    /* many photos at once: a file named like a frame goes to that frame, the rest fill the empty ones in order */
    norm: function (s) { return String(s).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/-min\b/g, '').replace(/[^a-z0-9]+/g, ''); },
    open: function () {
      if (!S.room) return;
      $('curTitle').textContent = 'Hang pictures in ' + S.room.id;
      $('curStatus').textContent = '';
      $('curator').hidden = false;
    },
    many: function (files) {
      var room = S.room; if (!room || store.busy) return;
      var list = [].slice.call(files).filter(function (f) { return /^image\//.test(f.type); });
      list.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
      var taken = {}, jobs = [], status = $('curStatus');
      list.forEach(function (f) {
        var n = store.norm(f.name), code = (fileCode(f.name) || '').toLowerCase();
        var pic = room.pics.filter(function (p) {
          if (taken[p.key]) return false;
          var pn = store.norm(p.item.file), pc = (fileCode(p.item.file) || '').toLowerCase();
          return pn === n || (code && pc === code) || (p.item.title && store.norm(p.item.title) === n);
        })[0];
        if (pic) { taken[pic.key] = 1; jobs.push([pic, f]); } else jobs.push([null, f]);
      });
      jobs.forEach(function (j) {
        if (j[0]) return;
        var free = room.pics.filter(function (p) { return !taken[p.key] && p.isPoster && !store.hung[p.key]; })[0];
        if (free) { taken[free.key] = 1; j[0] = free; }
      });
      jobs = jobs.filter(function (j) { return j[0]; });
      if (!jobs.length) { status.textContent = list.length ? 'Every frame in this room already has a photo.' : 'Choose image files.'; return; }
      store.busy = true;
      var done = 0, failed = 0;
      (function nextJob(i) {
        if (i >= jobs.length || room.dead) {
          store.busy = false;
          status.textContent = done + ' hung' + (failed ? ', ' + failed + ' did not save' : '') + (list.length > jobs.length ? '. ' + (list.length - jobs.length) + ' left over: no empty frame.' : '.');
          return;
        }
        status.textContent = 'Hanging ' + (i + 1) + ' of ' + jobs.length + ': ' + jobs[i][0].title;
        store.hang(jobs[i][0], jobs[i][1]).then(function () { done++; }, function (e) { failed++; status.textContent = store.why(e); }).then(function () { nextJob(i + 1); });
      })(0);
    }
  };

  /* ───────── start ───────── */
  /* film grain: real per-pixel noise, which also hides banding in the dark gradients */
  function grain() {
    var c = cv(200, 200), x = c.getContext('2d'), d = x.createImageData(200, 200), r = rng(31);
    for (var i = 0; i < d.data.length; i += 4) { var v = r() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.round(r() * 20); }
    x.putImageData(d, 0, 0);
    try {
      document.documentElement.style.setProperty('--grain', 'url(' + c.toDataURL('image/png') + ')');
      document.documentElement.style.setProperty('--grain-size', Math.round(200 / Math.min(2, window.devicePixelRatio || 1)) + 'px');
    } catch (e) {}
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) $('roomHint').textContent = 'Swipe to walk · tap a picture';
  }
  function start() {
    bindUi(); grain();
    $('curFiles').addEventListener('change', function () { store.many(this.files); this.value = ''; });
    layout();
    foyer = buildFoyer();
    pose = copyPose(introPose());
    gait.last.copy(pose.p);
    setMode('intro');
    document.body.classList.add('ready');
    route();
    store.init();
    requestAnimationFrame(tick);
  }
  window.__gallery = {
    state: function () { return { warm: warmQ.length, next: S.next ? S.next.id + ':' + S.next.loading : null, mode: S.mode, room: S.room && S.room.id, scroll: S.scroll, target: S.target, focus: S.focus && S.focus.key, rail: !!S.rail, dur: S.rail ? +S.rail.dur.toFixed(2) : 0, busy: S.busy, loading: S.room ? S.room.loading : 0, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, fps: Math.round(fps.v), px: renderer.getPixelRatio(), sharp: sharp.map(function (p) { return p.key + ':' + (p.big && p.big.image ? p.big.image.width : 0) + (p.sharpOn ? '*' : ''); }) }; },
    skip: function () { if (S.rail) S.rail.t = 0.9999; },
    room: goRoom, enter: enterGallery, foyer: goFoyer, street: goStreet, next: nextRoom,
    stop: function (i) { unfocus(); S.target = S.scroll = i; S.lastInput = performance.now(); if (S.room && i === Math.round(i)) pose = copyPose(S.room.poses[i]); },
    pose: function () { return [pose.p.x, pose.p.y, pose.p.z, pose.yaw, pose.pitch].map(function (n) { return +n.toFixed(2); }); },
    focus: function (i) { if (S.room) focusOn(S.room.pics[i]); },
    unfocus: unfocus,
    /* where the print you stepped up to sits on the screen: left, top, right, bottom */
    rect: function () {
      var p = S.focus; if (!p) return null;
      var ru = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      var a = p.center.clone().addScaledVector(ru, -p.w / 2).add(V(0, p.h / 2, 0)).project(camera), b = p.center.clone().addScaledVector(ru, p.w / 2).add(V(0, -p.h / 2, 0)).project(camera);
      return [(a.x + 1) / 2 * view.w, (1 - a.y) / 2 * view.h, (b.x + 1) / 2 * view.w, (1 - b.y) / 2 * view.h].map(Math.round);
    }
  };
  var fonts = document.fonts && document.fonts.load ? Promise.all([
    document.fonts.load('400 80px Shrikhand'), document.fonts.load('600 24px Bitter'), document.fonts.load('italic 400 24px Bitter'),
    document.fonts.load('400 24px Bitter'), document.fonts.load('500 20px "IBM Plex Mono"')
  ]).catch(function () {}) : Promise.resolve();
  Promise.race([fonts, new Promise(function (r) { setTimeout(r, 2600); })]).then(start);
})();
