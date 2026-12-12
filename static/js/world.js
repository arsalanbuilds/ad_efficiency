import * as T from '../vendor/three/three.module.min.js';
import { AD_KEYS, sceneState, deliveryProgress, cameraShot } from './world-state.mjs';
import { batchScene } from './scene-batch.mjs';

// All meshes are constructed locally; no remote models, textures or telemetry.
export function createWorld(host, { onSelect, onFailure }) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, host.clientWidth < 500 ? 1.25 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'Interactive 3D decision studio. Drag horizontally or use arrow keys to rotate. Home resets the view.');
  canvas.tabIndex = 0;
  host.append(canvas);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-8, 8, 6, -6, .1, 80);
  const root = new T.Group(); scene.add(root);
  scene.add(new T.HemisphereLight(0xfff4e5, 0xa4a9bf, 1.7));
  const sun = new T.DirectionalLight(0xffe8cf, 3.5);
  sun.position.set(-3, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -8, near: .5, far: 30 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .025;
  scene.add(sun);
  const fill = new T.DirectionalLight(0xe5efff, 1.6); fill.position.set(6, 5, -4); scene.add(fill);
  const materials = new Map(), geometries = new Map(), textures = [];
  function material(color) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .72 }));
    return materials.get(color);
  }
  function mesh(geo, mat, parent, x, y, z) {
    const m = new T.Mesh(geo, typeof mat === 'number' ? material(mat) : mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function roundedGeometry(w, h, d, r) {
    const key = `${w}/${h}/${d}/${r}`;
    if (geometries.has(key)) return geometries.get(key);
    const s = new T.Shape(), x = -w / 2 + r, y = -h / 2 + r, a = w - 2 * r, b = h - 2 * r;
    s.moveTo(x, y); s.lineTo(x + a, y); s.lineTo(x + a, y + b); s.lineTo(x, y + b); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(.005, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, steps: 1, curveSegments: 4 });
    g.translate(0, 0, -d / 2 + r); g.computeVertexNormals(); geometries.set(key, g); return g;
  }
  function box(p, w, h, d, color, x = 0, y = 0, z = 0, radius = .06) {
    return mesh(roundedGeometry(w, h, d, Math.min(radius, w / 3, h / 3, d / 3)), color, p, x, y, z);
  }
  const sphereGeo = new T.SphereGeometry(1, 20, 14);
  function ball(p, sx, sy, sz, color, x, y, z) {
    const m = mesh(sphereGeo, color, p, x, y, z); m.scale.set(sx, sy, sz); return m;
  }
  function cylinder(p, r, h, color, x, y, z, r2 = r) {
    const key = `c${r}/${r2}/${h}`;
    if (!geometries.has(key)) geometries.set(key, new T.CylinderGeometry(r, r2, h, 24));
    return mesh(geometries.get(key), color, p, x, y, z);
  }
  function group(parent, x = 0, y = 0, z = 0) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  function articulated(g) { g.userData.articulated = true; return g; }
  const C = { ivory: 0xfff4e6, wood: 0xdfaa72, peach: 0xeecdb5, blue: 0x2869e8, navy: 0x34445d, skin: 0xdca374, coral: 0xe97659, yellow: 0xeeb843, green: 0x819650 };
  material(C.navy).roughness = .44;
  material(C.wood).roughness = .62;
  material(C.blue).roughness = .52;
  material(C.ivory).roughness = .63;

  // Soft contact shading grounds small props without expensive post-processing.
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 64;
  const shadowContext = shadowCanvas.getContext('2d'), gradient = shadowContext.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(72,45,28,.23)'); gradient.addColorStop(.45, 'rgba(72,45,28,.10)'); gradient.addColorStop(1, 'rgba(72,45,28,0)');
  shadowContext.fillStyle = gradient; shadowContext.fillRect(0, 0, 64, 64);
  const contactTexture = new T.CanvasTexture(shadowCanvas); textures.push(contactTexture);
  const contactMaterial = new T.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  function contact(x, z, w, d, y = .075) { const s = mesh(new T.PlaneGeometry(w, d), contactMaterial, root, x, y, z); s.rotation.x = -Math.PI / 2; s.castShadow = false; return s; }

  // A shallow open room, with physical floor tiles, furniture and soft shadows.
  box(root, 13.2, .38, 7, C.ivory, 0, -.24, 0, .18);
  box(root, 12.8, .10, 6.6, 0xf1ddc9, 0, -.01, 0);
  box(root, 12.9, 2.8, .2, 0xf5dfcd, 0, 1.35, -3.25);
  box(root, .2, 1.7, 5.9, 0xf5dfcd, -6.4, .8, -.3);
  box(root, 12.6, .12, .09, C.ivory, 0, .17, -3.10, .025);
  box(root, .09, .12, 5.7, C.ivory, -6.25, .17, -.3, .025);
  for (let x = -5.6; x < 6.4; x += .8) box(root, .012, .007, 6.4, 0xe5cbb5, x, .047, 0, .002);
  for (let z = -2.8; z < 3.2; z += .8) box(root, 12.5, .007, .012, 0xe5cbb5, 0, .049, z, .002);
  const floorShadow = new T.Mesh(new T.PlaneGeometry(100, 100), new T.ShadowMaterial({ color: 0x6e5038, opacity: .13 }));
  floorShadow.rotation.x = -Math.PI / 2; floorShadow.position.y = -.45; floorShadow.receiveShadow = true; scene.add(floorShadow);

  const leaves = [];
  function plant(x, z, scale = 1, y = .08) {
    const p = group(root, x, y, z); p.scale.setScalar(scale);
    cylinder(p, .22, .46, C.ivory, 0, .23, 0, .28);
    cylinder(p, .19, .025, 0x74573c, 0, .47, 0);
    const foliage = articulated(group(p, 0, .47, 0)); leaves.push(foliage);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, height = .55 + (i % 3) * .16;
      const leaf = ball(foliage, .13, height / 2, .055, i % 2 ? 0x91a851 : 0x6d8f48, Math.cos(a) * .18, height / 2, Math.sin(a) * .18);
      leaf.rotation.z = Math.cos(a) * -.45; leaf.rotation.x = Math.sin(a) * .45;
      cylinder(foliage, .012, height * .65, 0x627d3d, Math.cos(a) * .07, height * .24, Math.sin(a) * .07);
    }
  }
  plant(-5.8, 1.1, 1.5); plant(5.75, -.6, 1.7); plant(1.8, -2.5, 1.05);
  contact(-5.8, 1.1, 1.4, 1.4); contact(5.75, -.6, 1.6, 1.6);
  // Bookcase with individual books and storage boxes.
  const shelf = group(root, -3.6, 0, -2.85);
  box(shelf, 2.5, 2.25, .14, C.ivory, 0, 1.2, -.25);
  for (const x of [-1.25, 0, 1.25]) box(shelf, .10, 2.25, .52, C.ivory, x, 1.2, 0);
  for (const y of [.12, .83, 1.54, 2.25]) box(shelf, 2.6, .10, .62, C.ivory, 0, y, 0);
  for (let i = 0; i < 9; i++) box(shelf, .12, .49 + (i % 3) * .035, .3, [C.blue, C.yellow, C.coral, C.ivory][i % 4], -.99 + i * .23, 1.84, .02, .025);
  for (const x of [-.63, .64]) { box(shelf, .8, .45, .38, 0xd9bc9c, x, .39, .06); box(shelf, .18, .035, .012, C.navy, x, .47, .26, .01); }
  for (let i = 0; i < 6; i++) { const b = box(shelf, .12, .47 + (i % 2) * .07, .34, [C.ivory, C.navy, C.wood][i % 3], .22 + i * .15, 1.10, .02, .02); b.rotation.z = i === 5 ? -.16 : 0; }
  plant(-4.5, -2.8, .7, 2.3);
  const cabinet = group(root, 3.3, 0, -2.7);
  box(cabinet, 2.3, .88, .65, C.wood, 0, .52, 0);
  for (const x of [-.56, .56]) { box(cabinet, 1.05, .68, .07, 0xedc99e, x, .55, .37); cylinder(cabinet, .035, .12, C.navy, x, .66, .44).rotation.x = Math.PI / 2; }
  for (let i = 0; i < 4; i++) box(cabinet, .13, .48, .3, [C.blue, C.ivory, C.yellow, C.coral][i], -.7 + i * .17, 1.2, 0, .02);
  // Framed geometric artwork and a floor lamp.
  box(root, .95, 1.05, .10, C.wood, 3.5, 2.05, -3.05);
  box(root, .8, .9, .03, C.ivory, 3.5, 2.05, -2.98);
  ball(root, .24, .24, .025, C.coral, 3.5, 2.13, -2.94);
  box(root, .5, .16, .02, C.yellow, 3.5, 1.85, -2.92);
  cylinder(root, .28, .08, C.navy, 1.65, .09, -2.4);
  cylinder(root, .035, 2.4, C.navy, 1.65, 1.3, -2.4);
  cylinder(root, .18, .35, C.ivory, 1.65, 2.55, -2.4, .48);
  const lampGlow = new T.MeshStandardMaterial({ color: 0xffe4a2, emissive: 0xffcf7e, emissiveIntensity: .65, roughness: .7 });
  ball(root, .16, .08, .16, lampGlow, 1.65, 2.38, -2.4);

  function screen(parent, x, y, z, w, h, kind = 'visitor') {
    const g = group(parent, x, y, z);
    box(g, w, h, .14, C.navy);
    const c = document.createElement('canvas'); c.width = 768; c.height = 480;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; textures.push(tex);
    const m = new T.MeshBasicMaterial({ map: tex });
    mesh(new T.PlaneGeometry(w - .12, h - .12), m, g, 0, 0, .076).castShadow = false;
    box(g, .11, .4, .11, C.navy, 0, -h / 2 - .12, 0);
    box(g, .65, .07, .42, C.navy, 0, -h / 2 - .31, .07);
    return { group: g, ctx: c.getContext('2d'), texture: tex, kind };
  }
  function paint(s, title, value, subtitle, accent = '#3977ef') {
    const c = s.ctx; c.fillStyle = '#f9fafc'; c.fillRect(0, 0, 768, 480);
    c.fillStyle = accent; c.fillRect(0, 0, 768, 54);
    c.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(26 + i * 25, 27, 6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#606d85'; c.font = '600 29px Segoe UI, sans-serif'; c.fillText(title, 42, 115);
    c.fillStyle = '#233656'; c.font = '700 65px Segoe UI, sans-serif'; c.fillText(value, 42, 205);
    c.fillStyle = '#606d85'; c.font = '28px Segoe UI, sans-serif'; c.fillText(subtitle, 42, 258);
    if (s.kind === 'result' && state.stage >= 3) {
      const values = [state.budget / 100, state.ctr, state.impressions / 10];
      ['Budget left', 'Click rate', 'Progress'].forEach((label, i) => {
        const x = 48 + i * 235;
        c.fillStyle = '#e8edf5'; c.fillRect(x, 314, 198, 80);
        c.fillStyle = ['#3977ef', '#e98773', '#d9a344'][i]; c.fillRect(x, 394 - values[i] * 80, 198, values[i] * 80);
        c.fillStyle = '#58667a'; c.font = '24px Segoe UI, sans-serif'; c.fillText(label, x, 439);
      });
    } else {
      c.fillStyle = '#e3eafa'; c.beginPath(); c.roundRect(42, 305, 190, 127, 13); c.fill();
      c.fillStyle = accent; c.beginPath(); c.moveTo(57, 416); c.lineTo(115, 345); c.lineTo(150, 382); c.lineTo(178, 354); c.lineTo(217, 416); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(195, 330, 12, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#bac8de'; c.fillRect(264, 323, 420, 15); c.fillRect(264, 358, 350, 15); c.fillRect(264, 393, 270, 15);
    }
    s.texture.needsUpdate = true;
  }
  function desk(x, z, color) {
    const g = group(root, x, 0, z);
    contact(x, z + .25, 3.4, 2.7);
    box(g, 2.9, .035, 2.15, color, 0, .065, .4, .015);
    box(g, 2.35, .17, 1.05, C.wood, 0, 1.18, 0, .08);
    for (let i = 0; i < 10; i++) box(g, 2.16, .004, .009, i % 2 ? 0xd7a46f : 0xe9bc8b, 0, 1.268, -.44 + i * .094, .002);
    for (const a of [-1, 1]) for (const b of [-.36, .36]) box(g, .09, 1.1, .09, C.navy, a, .6, b, .02);
    box(g, .75, .045, .23, C.ivory, 0, 1.29, .29, .02);
    for (let i = 0; i < 5; i++) box(g, .025, .012, .14, 0xcec9c2, -.28 + i * .14, 1.318, .29, .003);
    cylinder(g, .085, .17, C.ivory, -.87, 1.36, .23);
    cylinder(g, .063, .008, 0x866443, -.87, 1.45, .23);
    const mugHandle = mesh(new T.TorusGeometry(.065, .018, 6, 16), C.ivory, g, -.76, 1.37, .23); mugHandle.rotation.y = Math.PI / 2;
    box(g, .38, .05, .45, C.blue, .76, 1.31, .08, .02);
    box(g, .34, .028, .42, C.ivory, .76, 1.35, .08, .01);
    box(g, .04, .04, .3, C.coral, .84, 1.39, .04, .01);
    box(g, .63, .09, .60, C.navy, 0, .61, 1);
    box(g, .66, .73, .12, color, 0, .97, 1.30);
    box(g, .54, .55, .09, color, 0, 1.02, 1.37, .04);
    for (const side of [-1, 1]) {
      box(g, .09, .34, .09, C.navy, side * .39, .75, 1.02, .025);
      box(g, .13, .07, .42, C.navy, side * .39, .94, .99, .03);
      for (const dz of [-.28, .28]) { const wheel = cylinder(g, .065, .08, C.navy, side * .30, .11, 1 + dz); wheel.rotation.z = Math.PI / 2; }
    }
    cylinder(g, .05, .55, C.navy, 0, .31, 1);
    box(g, .75, .07, .11, C.navy, 0, .12, 1); box(g, .11, .07, .75, C.navy, 0, .12, 1);
    return g;
  }
  const visitorDesk = desk(-3.95, -.1, 0xcbdcf5);
  const visitorScreen = screen(visitorDesk, 0, 1.94, -.32, 1.65, 1.08);
  const selectionDesk = desk(-.25, -.3, 0xe9c6b7);
  const selectionScreen = screen(selectionDesk, 0, 2.02, -.36, 2.15, 1.26, 'selection');
  const resultScreen = screen(root, 3.82, 2.05, -.5, 2.35, 1.52, 'result');
  contact(3.85, .1, 2.8, 2.2);
  box(root, 2.7, .035, 1.7, 0xd4dfcf, 3.8, .065, .25);
  for (const x of [2.95, 4.7]) { box(root, .08, 1.2, .08, C.ivory, x, .68, -.5); box(root, .45, .08, .7, C.ivory, x, .12, -.5); }
  plant(-4.92, -.4, .36, 1.28); plant(.7, -.6, .40, 1.28);

  // Articulated clay characters: pivots drive head, arm and walking movement.
  function person(x, z, shirt, { seated = false, cap = false, scale = 1, yaw = 0, bun = false } = {}) {
    const p = articulated(group(root, x, seated ? .55 : .09, z)); p.scale.setScalar(scale); p.rotation.y = yaw;
    const torso = articulated(group(p, 0, .62, 0));
    ball(torso, .29, .35, .22, shirt, 0, 0, 0);
    box(torso, .32, .035, .13, shirt, 0, -.20, .19, .015);
    box(torso, .018, .35, .015, C.ivory, 0, .03, .224, .005);
    cylinder(torso, .10, .08, C.ivory, 0, .30, 0);
    const head = articulated(group(torso, 0, .53, 0));
    ball(head, .285, .30, .265, C.skin, 0, 0, 0);
    ball(head, .29, .19, .27, cap ? C.coral : 0x49382d, 0, .15, -.035);
    if (cap) {
      box(head, .39, .065, .36, C.coral, 0, .13, .20);
      ball(head, .035, .03, .035, C.coral, 0, .34, -.035);
      box(head, .10, .07, .012, C.ivory, 0, .21, .232, .015);
    } else {
      ball(head, .16, .12, .16, 0x49382d, -.13, .19, .12);
      ball(head, .10, .19, .18, 0x49382d, -.23, .06, -.08);
      if (bun) ball(head, .15, .17, .15, 0x49382d, 0, .23, -.27);
    }
    ball(head, .065, .08, .055, C.skin, -.28, -.015, 0); ball(head, .065, .08, .055, C.skin, .28, -.015, 0);
    ball(head, .045, .05, .065, C.skin, 0, -.025, .257);
    for (const x of [-.095, .095]) {
      ball(head, .024, .031, .016, 0x352d2b, x, .035, .248);
      ball(head, .008, .010, .006, C.ivory, x - .006, .045, .263);
      const brow = box(head, .07, .018, .012, 0x49382d, x, .106, .247, .005); brow.rotation.z = x > 0 ? -.12 : .12;
      ball(head, .048, .022, .012, 0xd88d70, x * 1.5, -.055, .227);
    }
    const smile = mesh(new T.TorusGeometry(.045, .008, 5, 12, Math.PI), 0x945a47, head, 0, -.105, .246); smile.rotation.z = Math.PI;
    const arms = [], legs = [];
    for (const sign of [-1, 1]) {
      const arm = articulated(group(torso, sign * .29, .13, 0)); arms.push(arm);
      ball(arm, .13, .22, .13, shirt, 0, -.14, 0);
      cylinder(arm, .108, .06, shirt, 0, -.32, .01);
      ball(arm, .087, .16, .087, C.skin, 0, -.39, .015);
      ball(arm, .095, .095, .095, C.skin, 0, -.52, .025);
      arm.rotation.z = sign * .15; arm.rotation.x = seated ? -1.0 : -.1;
      const leg = articulated(group(p, sign * .14, .40, 0)); legs.push(leg);
      if (seated) {
        ball(leg, .115, .12, .25, C.navy, 0, -.02, .18);
        ball(leg, .105, .25, .11, C.navy, 0, -.23, .36);
        box(leg, .23, .14, .35, C.ivory, 0, -.48, .42);
      } else {
        ball(leg, .115, .29, .12, C.navy, 0, -.17, 0);
        box(leg, .23, .14, .35, C.ivory, 0, -.42, .07);
        box(leg, .23, .035, .35, 0xe4d9ce, 0, -.48, .07, .012);
      }
    }
    return { group: p, torso, head, arms, legs, seated };
  }
  const visitor = person(-3.95, .85, C.blue, { seated: true, yaw: Math.PI + .35 });
  const operator = person(-.25, .65, C.ivory, { seated: true, cap: true, yaw: Math.PI - .3 });
  const analyst = person(4.25, 1.1, C.yellow, { yaw: Math.PI - .65, scale: 1.12, bun: true });
  const walker = person(-3, 2.5, C.coral, { scale: 1.03, yaw: Math.PI / 2 });
  box(walker.torso, .33, .38, .15, C.blue, 0, -.02, -.22);
  const people = [visitor, operator, analyst, walker];
  // Foreground planter frames the walking lane.
  box(root, 2.4, .5, .6, C.ivory, .2, .3, 3);
  for (const x of [-.6, 0, .6]) plant(x + .2, 3, .6, .54);

  // Three tangible cards, with geometry icons and a raised selected state.
  const cards = [], cardColors = [C.blue, C.coral, C.yellow];
  function card(parent, type) {
    const g = group(parent); g.userData.noBatch = true; const body = box(g, .62, .78, .12, C.ivory);
    box(g, .53, .68, .025, cardColors[type], 0, 0, .075);
    if (type === 0) { box(g, .34, .25, .025, C.navy, 0, .04, .10); box(g, .28, .19, .012, 0xdbeaff, 0, .04, .12); box(g, .4, .035, .04, C.navy, 0, -.12, .12); }
    if (type === 1) { box(g, .30, .30, .04, C.ivory, 0, -.03, .11); const handle = mesh(new T.TorusGeometry(.08, .018, 6, 16, Math.PI), C.navy, g, 0, .12, .14); handle.rotation.z = 0; }
    if (type === 2) { ball(g, .12, .12, .025, C.ivory, 0, .04, .12); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; const r = box(g, .025, .07, .02, C.ivory, Math.cos(a) * .19, .04 + Math.sin(a) * .19, .12, .008); r.rotation.z = a - Math.PI / 2; } }
    body.userData.ad = type; return g;
  }
  for (let i = 0; i < 3; i++) { const c = card(root, i); c.position.set(-1.05 + i * .8, 2.55, .15); cards.push(c); }
  const cardOutlines = cards.map(c => box(c, .72, .88, .06, new T.MeshStandardMaterial({ color: 0x457ff1, emissive: 0x2465ef, emissiveIntensity: .14, roughness: .4 }), 0, 0, -.05));
  const parcels = AD_KEYS.map((_, i) => { const p = card(root, i); p.scale.setScalar(.8); p.visible = false; return p; });
  // A curved physical path through the studio, with travelling signal dots.
  const path = new T.CatmullRomCurve3([new T.Vector3(-3.95, 1.85, .2), new T.Vector3(-2.3, 1.65, .8), new T.Vector3(-.25, 1.9, .2), new T.Vector3(1.8, 1.65, .5), new T.Vector3(3.8, 1.7, .15)]);
  const tube = mesh(new T.TubeGeometry(path, 60, .025, 8, false), new T.MeshStandardMaterial({ color: 0x8eb9ff, emissive: 0x347cff, emissiveIntensity: .5, roughness: .4 }), root, 0, 0, 0); tube.castShadow = false;
  const dots = Array.from({ length: 4 }, () => ball(root, .065, .065, .065, 0x3977ef, 0, 0, 0));
  const flight = new T.CubicBezierCurve3(new T.Vector3(-.25, 2.85, .28), new T.Vector3(-1.3, 4.0, 1.1), new T.Vector3(-3.7, 3.3, 1.1), new T.Vector3(-3.95, 2, -.02));
  const coins = Array.from({ length: 6 }, (_, i) => cylinder(root, .15, .06, C.yellow, .9, 1.4 + i * .07, .05));
  const bars = [0, 1, 2].map(i => box(root, .23, 1, .23, [C.blue, C.coral, C.yellow][i], 3.15 + i * .44, .6, .75));
  const ringMaterial = new T.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: .55, side: T.DoubleSide });
  const ring = mesh(new T.RingGeometry(.43, .48, 48), ringMaterial, root, -3.95, .09, .85); ring.rotation.x = -Math.PI / 2; ring.castShadow = false;
  const outcomeBadge = group(root, -3.95, 2.9, .35); outcomeBadge.userData.noBatch = true;
  ball(outcomeBadge, .29, .29, .075, C.ivory, 0, 0, 0);
  const checkGlyph = group(outcomeBadge);
  const tickA = box(checkGlyph, .065, .16, .025, 0x4c8a69, -.07, -.015, .08, .015); tickA.rotation.z = .75;
  const tickB = box(checkGlyph, .065, .29, .025, 0x4c8a69, .055, .025, .08, .015); tickB.rotation.z = -.6;
  const noClickGlyph = box(outcomeBadge, .23, .055, .025, C.navy, 0, 0, .08, .015);
  [...dots, ...coins, ...bars, ring].forEach(m => { m.userData.noBatch = true; });
  const batchStats = batchScene(root);

  let state = sceneState(), stageTime = 0, time = 0, last = 0, yaw = .30, targetYaw = .30;
  let following = true, focusX = 0, focusY = 1.1, viewZoom = 1, compact = host.clientWidth < 500;
  let frameCount = 0, frameSeconds = 0;
  let disposed = false, visible = true, contextLost = false, userPaused = false, lastScreenKey = '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.getElementById('world-motion');
  const followButton = document.getElementById('world-follow');
  const status = document.getElementById('world-status');
  const controls = document.getElementById('world-controls');
  const motionOff = () => reduced.matches || userPaused;
  const num = v => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
  function updateScreens() {
    const arrived = state.stage !== 3 || stageTime >= 1.65 || motionOff();
    const key = JSON.stringify([state, arrived]);
    if (key === lastScreenKey) return;
    lastScreenKey = key;
    paint(visitorScreen, 'FICTIONAL VISITOR', state.stage >= 3 ? (arrived ? (state.clicked ? 'Clicked' : 'No click') : 'Ad arriving…') : 'Browsing', state.stage >= 3 ? 'Simulated response' : 'A little curiosity. A new page.');
    paint(selectionScreen, state.stage === 2 ? 'SIMULATION BID' : 'YOUR AD CHOICE', state.stage === 2 ? `${num(state.bid)} units` : ['Technology', 'Shopping', 'General'][state.selected], 'You choose. The environment responds.', '#de9970');
    paint(resultScreen, state.stage >= 3 ? 'EPISODE RESULT' : 'RESULT STUDIO', state.stage >= 3 ? `${num(state.budget)} units` : 'What happens?', state.stage >= 3 ? `${state.impressions} shown  /  ${Math.round(state.ctr * 100)}% clicks` : 'One decision at a time.', '#829a6b');
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const nextCompact = w < 500;
    if (compact !== nextCompact) { frameCount = 0; frameSeconds = 0; last = 0; }
    compact = nextCompact;
    renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.25 : 1.5));
    renderer.setSize(w, h, false);
    const aspect = w / h, span = Math.max(10.5, 16 / aspect);
    camera.left = -span * aspect / 2; camera.right = span * aspect / 2; camera.top = span / 2; camera.bottom = -span / 2; camera.updateProjectionMatrix();
    draw(0);
  }
  function draw(dt) {
    if (disposed || contextLost) return;
    const still = reduced.matches;
    if (!motionOff()) { time += dt; stageTime += dt; }
    const shot = following ? cameraShot(state.stage, compact) : { x: 0, y: 1.1, yaw: targetYaw, zoom: 1 };
    const blend = (from, to) => motionOff() ? to : T.MathUtils.damp(from, to, 3.5, dt || .016);
    yaw = blend(yaw, shot.yaw); focusX = blend(focusX, shot.x); focusY = blend(focusY, shot.y); viewZoom = blend(viewZoom, shot.zoom);
    camera.zoom = viewZoom; camera.updateProjectionMatrix();
    camera.position.set(focusX + Math.sin(yaw) * 19, 12, Math.cos(yaw) * 19); camera.lookAt(focusX, focusY, 0);
    updateScreens();
    for (let i = 0; i < people.length; i++) {
      const p = people[i], wave = Math.sin(time * 1.7 + i);
      p.torso.rotation.z = still ? 0 : wave * .025;
      p.head.rotation.y = still ? 0 : Math.sin(time * .7 + i) * .15;
      if (p.seated) p.arms.forEach((a, j) => { a.rotation.x = -1.05 + (still ? 0 : Math.sin(time * 7 + j * Math.PI) * .09); });
    }
    // A slow passer-by walks in both directions without teleporting at the ends.
    const walk = Math.sin(time * .24);
    walker.group.position.x = still ? -2.7 : walk * 3.6;
    const walkingYaw = Math.PI / 2 * Math.tanh(Math.cos(time * .24) * 8);
    walker.group.rotation.y = still ? Math.PI / 2 : walkingYaw;
    walker.legs.forEach((l, i) => { l.rotation.x = still ? 0 : Math.sin(time * 5 + i * Math.PI) * .37; });
    walker.arms.forEach((a, i) => { a.rotation.x = still ? -.1 : Math.sin(time * 5 + i * Math.PI) * -.33; });
    const arrived = state.stage >= 3 && (state.stage === 4 || motionOff() || stageTime >= 1.65);
    analyst.arms[1].rotation.x = arrived && state.clicked ? -2.2 + (still ? 0 : Math.sin(time * 4) * .12) : -.4;
    visitor.head.rotation.x = arrived && state.clicked && !still ? Math.sin(Math.min(Math.max(stageTime - 1.65, 0), .8) / .8 * Math.PI) * .18 : 0;
    outcomeBadge.visible = arrived;
    checkGlyph.visible = state.clicked === true; noClickGlyph.visible = state.clicked === false;
    outcomeBadge.rotation.y = yaw;
    outcomeBadge.position.y = 2.92 + (still ? 0 : Math.sin(time * 1.8) * .035);
    leaves.forEach((l, i) => { l.rotation.z = still ? 0 : Math.sin(time * 1.2 + i) * .025; });
    cards.forEach((c, i) => {
      const active = i === state.selected;
      cardOutlines[i].visible = active;
      const target = 2.5 + (active ? .23 : 0);
      c.position.y = still ? target : T.MathUtils.damp(c.position.y, target + Math.sin(time * 2 + i) * .035, 6, dt || .016);
      c.rotation.y = active && !still ? Math.sin(time * .8) * .08 : 0;
      c.scale.setScalar(active ? 1.1 : .88);
    });
    const stageProgress = still ? 1 : Math.min(stageTime / 1.1, 1);
    ring.position.x = [-3.95, -.25, -.25, -3.95, 4.25][state.stage];
    ring.position.z = state.stage === 4 ? 1.1 : .85;
    ring.scale.setScalar(still ? 1 : 1 + Math.sin(time * 2) * .1);
    const pathEnd = state.stage === 0 ? .35 : state.stage < 3 ? .58 : 1;
    dots.forEach((dot, i) => { path.getPoint(((still ? i / 4 : (time * .12 + i / 4) % 1)) * pathEnd, dot.position); });
    coins.forEach((coin, i) => { coin.visible = state.stage === 2 && i < Math.ceil(state.bid / 20); coin.position.y = 1.4 + i * .09 + (still ? 0 : Math.sin(time * 2 + i * .4) * .06); });
    const progress = deliveryProgress(stageTime, still);
    parcels.forEach((parcel, i) => {
      parcel.visible = i === state.selected && state.stage === 3 && progress < 1;
      if (parcel.visible) { flight.getPoint(progress, parcel.position); parcel.rotation.y = Math.sin(progress * Math.PI) * .6; parcel.rotation.z = Math.sin(progress * Math.PI * 2) * .16; }
    });
    bars.forEach((bar, i) => { bar.visible = state.stage === 4; const value = [state.budget / 100, state.ctr, state.impressions / 10][i]; const h = Math.max(.06, value * 1.25) * (still ? 1 : .05 + .95 * stageProgress); bar.scale.y = h; bar.position.y = .1 + h / 2; });
    renderer.render(scene, camera);
  }
  function frame(timestamp) {
    const elapsed = last ? (timestamp - last) / 1000 : 0;
    if (last && elapsed < (compact ? 1 / 30 : 1 / 60) - .002) return;
    last = timestamp;
    if (elapsed > 0 && elapsed < .25) { frameCount++; frameSeconds += elapsed; }
    draw(Math.min(elapsed, .1));
  }
  function updateFollow() { followButton?.setAttribute('aria-pressed', String(following)); }
  function loop() {
    renderer.setAnimationLoop(null); last = 0;
    if (disposed || contextLost) return;
    motionButton.disabled = reduced.matches;
    motionButton.textContent = reduced.matches ? 'Reduced motion' : userPaused ? 'Resume motion' : 'Pause motion';
    motionButton.setAttribute('aria-pressed', String(motionOff()));
    updateFollow();
    status.textContent = motionOff() ? '3D · motion paused' : 'Live 3D · drag to explore';
    draw(0);
    if (visible && !document.hidden && !motionOff()) renderer.setAnimationLoop(frame);
  }
  function setState(next) { const s = sceneState(next); if (s.stage !== state.stage || s.committed !== state.committed) stageTime = motionOff() ? 2 : 0; state = s; updateScreens(); draw(0); }
  function rotate(delta) { targetYaw = T.MathUtils.clamp((following ? yaw : targetYaw) + delta, -.5, .95); following = false; updateFollow(); draw(0); }
  function overview() { following = false; targetYaw = .3; updateFollow(); draw(0); }
  const events = new AbortController(), signal = events.signal;
  const listen = (target, name, fn) => target.addEventListener(name, fn, { signal });
  listen(motionButton, 'click', () => { userPaused = !userPaused; loop(); });
  listen(document.getElementById('world-left'), 'click', () => rotate(-.18));
  listen(document.getElementById('world-right'), 'click', () => rotate(.18));
  listen(document.getElementById('world-reset'), 'click', overview);
  if (followButton) listen(followButton, 'click', () => { following = !following; if (!following) targetYaw = yaw; updateFollow(); draw(0); });
  listen(canvas, 'keydown', e => { if (['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) { e.preventDefault(); if (e.key === 'Home') overview(); else rotate(e.key === 'ArrowLeft' ? -.18 : .18); } });
  let down = null;
  listen(canvas, 'pointerdown', e => { if (!e.isPrimary || e.button !== 0) return; down = { x: e.clientX, y: e.clientY, yaw }; canvas.setPointerCapture(e.pointerId); });
  listen(canvas, 'pointermove', e => { if (down && Math.abs(e.clientX - down.x) > 6) { following = false; updateFollow(); targetYaw = T.MathUtils.clamp(down.yaw - (e.clientX - down.x) * .004, -.5, .95); draw(0); } });
  listen(canvas, 'pointercancel', () => { down = null; });
  const ray = new T.Raycaster();
  listen(canvas, 'pointerup', e => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && state.stage === 1 && !state.committed) {
      const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
      const hit = ray.intersectObjects(cards, true).find(h => h.object.userData.ad !== undefined);
      if (hit) onSelect(AD_KEYS[hit.object.userData.ad]);
    }
    down = null;
  });
  listen(document, 'visibilitychange', loop);
  listen(reduced, 'change', loop);
  listen(canvas, 'webglcontextlost', e => { e.preventDefault(); contextLost = true; renderer.setAnimationLoop(null); onFailure('3D view paused because graphics became unavailable. The simulation still works.'); });
  listen(canvas, 'webglcontextrestored', () => { contextLost = false; host.closest('.world').classList.add('has-3d'); controls.hidden = false; loop(); });
  const observer = new ResizeObserver(resize); observer.observe(host);
  const intersection = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; loop(); }); intersection.observe(host);
  function dispose() {
    disposed = true; events.abort(); observer.disconnect(); intersection.disconnect(); renderer.setAnimationLoop(null);
    const gs = new Set(), ms = new Set(); scene.traverse(o => { if (o.geometry) gs.add(o.geometry); if (o.material) ms.add(o.material); });
    geometries.forEach(g => gs.add(g)); gs.add(sphereGeo);
    gs.forEach(g => g.dispose()); ms.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); renderer.dispose(); canvas.remove();
  }
  listen(window, 'pagehide', e => { if (!e.persisted) dispose(); else renderer.setAnimationLoop(null); });
  listen(window, 'pageshow', loop);
  updateScreens(); resize(); loop();
  host.closest('.world').classList.add('has-3d'); controls.hidden = false;
  // Read-only measurements for the local renderer fixture; never displayed as product claims.
  const diagnostics = () => ({ ...batchStats, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, averageFps: frameSeconds ? frameCount / frameSeconds : 0, compact, following, camera: { x: focusX, y: focusY, yaw, zoom: viewZoom } });
  return { setState, dispose, diagnostics };
}
