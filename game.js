(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const K_PROG = 'storyProgress', K_DONE = 'storyCompleted', K_SAVE = 'walkWithHim_save', K_MUTE = 'walkWithHim_muted', K_VOL = 'walkWithHim_volume';
  const readSave = () => { try { return JSON.parse(localStorage.getItem(K_SAVE) || 'null'); } catch (e) { return null; } };
  const initSave = readSave();
  const hasSave = () => localStorage.getItem(K_SAVE) !== null || localStorage.getItem(K_PROG) !== null || localStorage.getItem(K_DONE) !== null;
  const save = {
    prog: Math.max(0, Math.min(5, parseInt(localStorage.getItem(K_PROG), 10) || 0)),
    done: localStorage.getItem(K_DONE) === 'true',
    chap: initSave && Number.isFinite(initSave.chapterId) ? Math.max(0, Math.min(5, initSave.chapterId)) : 0,
    beat: initSave && initSave.edenBeat ? initSave.edenBeat : 'sculpt_adam'
  };
  const prefs = { muted: localStorage.getItem(K_MUTE) === 'true', vol: Number.isFinite(+localStorage.getItem(K_VOL)) ? Math.max(0, Math.min(1, +localStorage.getItem(K_VOL))) : 0.65 };

  /* Web Audio: Ambient Synth + Filtered Noise Water Splashes, Rustles, Thunder */
  const sfx = (() => {
    let ctx, master, amb, del, noise, on = false, ci = 0;
    const CHORDS = [[130.81, 196, 246.94, 329.63], [174.61, 220, 261.63, 329.63], [146.83, 220, 261.63, 392], [196, 246.94, 293.66, 392]];
    const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66], voices = [];
    const boot = () => {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = prefs.muted ? 0 : prefs.vol; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, (ctx.sampleRate * 1.5) | 0, ctx.sampleRate);
      for (let i = 0, d = noise.getChannelData(0); i < d.length; i++) d[i] = Math.random() * 2 - 1;
      del = ctx.createDelay(1); del.delayTime.value = 0.42;
      const fb = ctx.createGain(), lp = ctx.createBiquadFilter(); fb.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1650;
      del.connect(lp); lp.connect(fb); fb.connect(del); lp.connect(master);
      amb = ctx.createGain(); amb.gain.value = 1e-4; amb.connect(master);
    };
    const tone = (f, pk = 0.11, dur = 1.9, tp = 'sine') => {
      boot(); if (!ctx || prefs.muted) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), h = ctx.createOscillator(), g = ctx.createGain(), hg = ctx.createGain(), ds = ctx.createGain();
      o.type = tp; o.frequency.value = f; h.type = 'sine'; h.frequency.value = f * 2; hg.gain.value = 0.15;
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + 0.03); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      o.connect(g); h.connect(hg); hg.connect(g); g.connect(master); ds.gain.value = 0.42; g.connect(ds); ds.connect(del);
      o.start(t); h.start(t); o.stop(t + dur + 0.05); h.stop(t + dur + 0.05);
    };
    const startAmb = () => {
      boot(); if (!ctx || on) return; on = true;
      const t = ctx.currentTime, pf = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      amb.gain.setValueAtTime(1e-4, t); amb.gain.exponentialRampToValueAtTime(0.24, t + 2.6);
      pf.type = 'lowpass'; pf.frequency.value = 540; pf.connect(amb);
      lfo.frequency.value = 0.07; lg.gain.value = 180; lfo.connect(lg); lg.connect(pf.frequency); lfo.start();
      CHORDS[0].forEach((f, i) => {
        const o = ctx.createOscillator(), vg = ctx.createGain(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4.5;
        vg.gain.value = i ? 0.14 : 0.24; o.connect(vg); vg.connect(pf); o.start(); voices.push(o);
      });
      setInterval(() => { if (ctx && ctx.state === 'running') { ci = (ci + 1) % 4; voices.forEach((o, i) => o.frequency.setTargetAtTime(CHORDS[ci][i], ctx.currentTime, 2.2)); } }, 11000);
      (function loop() { setTimeout(() => { if (ctx && ctx.state === 'running' && !prefs.muted) tone(NOTES[(Math.random() * 7) | 0], 0.08, 2.6); loop(); }, 2600 + Math.random() * 3200); })();
    };
    const fNoise = (tp, f0, f1, pk, dur, q = 1.4, loop = false) => {
      boot(); if (!ctx || !noise || prefs.muted || (!loop && ctx.state !== 'running')) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = loop; fl.type = tp; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + 0.02); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      s.connect(fl); fl.connect(g); g.connect(master); s.start(t, loop ? 0 : Math.random() * 0.4, loop ? undefined : dur + 0.06); if (loop) s.stop(t + dur + 0.1);
    };
    return {
      start: () => { startAmb(); [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => tone(f, 0.12, 2.4), i * 140)); },
      awaken: () => [392, 523.25, 659.25].forEach((f, i) => setTimeout(() => tone(f, 0.11, 2.2, i ? 'sine' : 'triangle'), i * 160)),
      complete: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => tone(f, 0.12, 2.1), i * 120)),
      travel: () => { tone(587.33, 0.1, 1.5); setTimeout(() => tone(880, 0.09, 1.8), 110); },
      splash: () => {
        fNoise('bandpass', 1800, 620, 0.14, 0.28, 1.2);
        boot(); if (!ctx || prefs.muted || ctx.state !== 'running') return;
        for (let k = 0; k < 2; k++) {
          const t = ctx.currentTime + k * 0.045, o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.setValueAtTime(680 + Math.random() * 240, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.09);
          g.gain.setValueAtTime(0.055, t); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.1); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.11);
        }
      },
      rub: () => fNoise('lowpass', 720, 420, 0.045, 0.14, 0.8),
      rustle: () => fNoise('bandpass', 2400, 1900, 0.035, 0.85, 1.2),
      thunder: () => fNoise('lowpass', 145, 55, 0.32, 2.6, 0.7, true),
      gain: () => { if (ctx && master) master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.vol, ctx.currentTime, 0.06); }
    };
  })();

  /* Renderer, Scene, Sky & Lights */
  const renderer = new THREE.WebGLRenderer({ canvas: $('game-canvas'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.88;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xd9ecff, 0.0038);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 420);
  const skyU = { topColor: { value: new THREE.Color(0x8ecaff) }, midColor: { value: new THREE.Color(0xd7ecff) }, horizonColor: { value: new THREE.Color(0xffe6d4) }, bottomColor: { value: new THREE.Color(0xc9d7f5) } };
  const skyTgt = { top: new THREE.Color(), mid: new THREE.Color(), horizon: new THREE.Color(), bottom: new THREE.Color(), fog: new THREE.Color() };
  scene.add(new THREE.Mesh(new THREE.SphereBufferGeometry(250, 26, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 topColor,midColor,horizonColor,bottomColor;varying vec3 vW;void main(){float h=normalize(vW).y;gl_FragColor=vec4(h>0.?mix(mix(horizonColor,midColor,smoothstep(0.,.32,h)),topColor,smoothstep(.28,.95,h)):mix(horizonColor,bottomColor,smoothstep(0.,-.55,h)),1.);}'
  })));

  const hemi = new THREE.HemisphereLight(0xfff5ea, 0x7cb89b, 0.92), sun = new THREE.DirectionalLight(0xfff0d4, 1.38), rim = new THREE.DirectionalLight(0xbcd8ff, 0.45);
  sun.position.set(28, 42, 22); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.near = 5; sun.shadow.camera.far = 120; sun.shadow.bias = -0.0008;
  rim.position.set(-28, 16, -24); scene.add(hemi, sun, sun.target, rim);

  const clouds = [], cloudMat = new THREE.MeshStandardMaterial({ color: 0xfff8f2, roughness: 0.95, flatShading: true, transparent: true, opacity: 0.84 });
  for (let i = 0, pg = new THREE.IcosahedronBufferGeometry(1, 1); i < 18; i++) {
    const g = new THREE.Group(), a = (i / 18) * 6.28 + Math.random() * 0.3, d = 42 + Math.random() * 64, y = -16 + Math.random() * 28;
    for (let p = 0; p < 3; p++) { const m = new THREE.Mesh(pg, cloudMat), s = 2.2 + Math.random() * 2; m.scale.set(s * 1.4, s * 0.65, s); m.position.set((p - 1) * 2.4, (Math.random() - 0.5) * 0.7, 0); g.add(m); }
    g.position.set(Math.cos(a) * d, y, Math.sin(a) * d); g.rotation.y = Math.random() * 6.28; g.userData = { y, spd: 0.14 + Math.random() * 0.2, ph: Math.random() * 6.28, a, d };
    scene.add(g); clouds.push(g);
  }

  /* Helpers & Procedural Geometry */
  const UP = new THREE.Vector3(0, 1, 0);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const adiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const mat = (hex, rough = 0.82, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, flatShading: true, ...extra });
  const place = (o, dir, r, sink = 0.08) => { o.position.copy(dir).multiplyScalar(r - sink); o.quaternion.setFromUnitVectors(UP, dir); };

  function tube(pts, ts, rs, r0, r1) {
    const c = new THREE.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(ts, false), pos = [], idx = [], P = new THREE.Vector3();
    for (let i = 0; i <= ts; i++) {
      const t = i / ts, fl = t < 0.15 ? 1 + (1 - t / 0.15) * 0.28 : 1, rad = (r0 + (r1 - r0) * Math.pow(t, 0.85)) * fl;
      c.getPointAt(t, P); const N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j <= rs; j++) { const a = (j / rs) * 6.28318, sn = Math.sin(a), cs = -Math.cos(a); pos.push(P.x + rad * (cs * N.x + sn * B.x), P.y + rad * (cs * N.y + sn * B.y), P.z + rad * (cs * N.z + sn * B.z)); }
    }
    for (let i = 0; i < ts; i++) for (let j = 0; j < rs; j++) { const a = (rs + 1) * i + j, b = a + rs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  function seamMesh(rTop, rBot, seg, getR, getTop, getRim, depth, jag, topCol, botCol) {
    const pos = [], col = [], tot = rTop + rBot, gx = [], gy = [], gz = [], cm = new THREE.Color();
    for (let ri = 0; ri <= tot; ri++) {
      gx[ri] = []; gy[ri] = []; gz[ri] = [];
      for (let s = 0; s < seg; s++) {
        const a = (s / seg) * 6.28318, R = getR(a), ry = getRim(a);
        if (ri < rTop) { const u = ri / rTop; gx[ri][s] = Math.cos(a) * R * u; gz[ri][s] = Math.sin(a) * R * u; gy[ri][s] = getTop(gx[ri][s], gz[ri][s]); }
        else if (ri === rTop) { gx[ri][s] = Math.cos(a) * R; gz[ri][s] = Math.sin(a) * R; gy[ri][s] = ry; }
        else {
          const v = (ri - rTop) / rBot, cr = (Math.sin(a * 9 + v * 7.5) * 0.58 + Math.cos(a * 14 - v * 11.2) * 0.42) * jag * (1 - v * 0.65), rd = Math.max(0.05, R * Math.pow(1 - v, 0.72) + cr * (1 - v));
          gx[ri][s] = Math.cos(a) * rd + Math.sin(jag * 3.1) * v; gz[ri][s] = Math.sin(a) * rd + Math.cos(jag * 2.7) * v;
          gy[ri][s] = ry - Math.pow(v, 1.12) * depth + (Math.sin(a * 11 + v * 9) * 0.5 + Math.cos(a * 17 - v * 13) * 0.35) * jag * 0.42 * Math.sin(v * Math.PI);
        }
      }
    }
    const tri = (x1, y1, z1, x2, y2, z2, x3, y3, z3, top, f) => {
      pos.push(x1, y1, z1, x2, y2, z2, x3, y3, z3); (top ? topCol : botCol)((x1 + x2 + x3) / 3, (y1 + y2 + y3) / 3, (z1 + z2 + z3) / 3, f, cm);
      col.push(cm.r, cm.g, cm.b, cm.r, cm.g, cm.b, cm.r, cm.g, cm.b);
    };
    for (let ri = 0; ri < tot; ri++) for (let s = 0; s < seg; s++) {
      const sn = (s + 1) % seg, top = ri < rTop, f = top ? ri / rTop : (ri - rTop) / rBot;
      if (ri === 0) tri(gx[0][s], gy[0][s], gz[0][s], gx[1][sn], gy[1][sn], gz[1][sn], gx[1][s], gy[1][s], gz[1][s], top, f);
      else if (ri === tot - 1) tri(gx[ri][s], gy[ri][s], gz[ri][s], gx[ri][sn], gy[ri][sn], gz[ri][sn], gx[ri + 1][s], gy[ri + 1][s], gz[ri + 1][s], top, f);
      else { tri(gx[ri][s], gy[ri][s], gz[ri][s], gx[ri][sn], gy[ri][sn], gz[ri][sn], gx[ri + 1][sn], gy[ri + 1][sn], gz[ri + 1][sn], top, f); tri(gx[ri][s], gy[ri][s], gz[ri][s], gx[ri + 1][sn], gy[ri + 1][sn], gz[ri + 1][sn], gx[ri + 1][s], gy[ri + 1][s], gz[ri + 1][s], top, f); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true })); m.castShadow = m.receiveShadow = true; return m;
  }

  const waterU = { value: 0 };
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { uT: waterU, uB: { value: new THREE.Color(0x38cfff) }, uH: { value: new THREE.Color(0xb2f2ff) }, uD: { value: new THREE.Color(0x18a9de) } },
    vertexShader: 'varying vec2 vU;varying vec3 vN;void main(){vU=uv;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uT;uniform vec3 uB,uH,uD;varying vec2 vU;varying vec3 vN;void main(){float f=vU.y*16.-uT*3.9,r=smoothstep(.32,.9,(sin(f+sin(vU.x*9.)*1.3)+cos(f*1.7-vU.x*11.))*.5+.36),e=smoothstep(.35,.5,abs(vU.x-.5));vec3 n=length(vN)>.001?normalize(vN):vec3(0.,1.,0.);gl_FragColor=vec4(mix(mix(uD,uB,.7),uH,r*.56+e*.42)*(dot(n,normalize(vec3(.4,1.,.3)))*.18+.86),.93);}'
  });

  /* Eden Shallow-River Terrain + Chapters Registry */
  const RINGS = [0.65, 1.95, 3.15, 4.35, 5.55], RIVERS = RINGS.slice(0, 4);
  const GROVE = new THREE.Vector3(14.8, 0, -1.2), GLADE = new THREE.Vector3(-2.6, 0, 11.4), MEADOW = new THREE.Vector3(5.2, 0, 4.0);
  const edenR = a => {
    let r = 24.8 + 2 * Math.sin(a * 3 + 0.4) + 1.2 * Math.cos(a * 5 - 0.8) + 0.65 * Math.sin(a * 7 + 1.1);
    RIVERS.forEach(ra => { const da = Math.abs(adiff(a, ra)); if (da < 0.2) r -= 1.1 * Math.cos((da / 0.2) * 1.57); });
    return r;
  };
  const rivAng = (r, ba, i) => ba + (i % 2 ? -1 : 1) * 0.14 * Math.sin(r * 0.24 - 0.4) * smooth(2, 12, r);
  const streamDist = (x, z) => {
    const r = Math.hypot(x, z); if (r < 1.8) return 99;
    let md = 99, a = Math.atan2(z, x);
    for (let i = 0; i < 4; i++) md = Math.min(md, Math.abs(adiff(a, rivAng(r, RIVERS[i], i))) * r);
    return md;
  };
  const edenRim = a => {
    let y = -0.35 + 0.48 * Math.sin(a * 4 + 0.3) + 0.28 * Math.cos(a * 6);
    RIVERS.forEach(ra => { const da = Math.abs(adiff(a, ra)); if (da < 0.18) y -= 0.42 * Math.cos((da / 0.18) * 1.57); });
    return y;
  };
  const edenY = (x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), t = Math.min(1, r / edenR(a)), dx = x - GROVE.x, dz = z - GROVE.z;
    const h0 = 2.35 * Math.exp((-r * r) / 42) + 1.1 * Math.exp(-(dx * dx + dz * dz) / 28) + 1.2 * Math.sin(x * 0.145 + 0.4) * Math.cos(z * 0.135 - 0.25) + 0.65 * Math.sin((x + z) * 0.21 + 0.9) + 0.35 * Math.cos((x - z) * 0.27);
    let y = edenRim(a) + (0.95 + h0) * (1 - Math.pow(t, 2.8));
    /* Shallow flush riverbeds (not deep trenches!) */
    if (r > 2) y -= 0.24 * Math.exp(-Math.pow(streamDist(x, z), 2) / 2.6) * smooth(1.9, 4.0, r);
    return y;
  };

  const CHAPTERS = [
    { id: 0, p: false, name: 'Garden of Eden', title: 'Chapter 0 • Garden of Eden', c: new THREE.Vector3(), sky: [0x8ecaff, 0xd7ecff, 0xffe6d4, 0xc9d7f5, 0xd9ecff], lt: [0xfff5ea, 0x7cb89b, 0xfff0d4, 1.38], obj: GROVE, td: 4.5, lbl: 'Speak Beneath the Tree' },
    { id: 1, p: true, name: 'Coral Planetoid', title: 'Chapter 1 • Coral Planetoid', ra: RINGS[0], sd: 56, sy: 4.5, pr: 9.2, pal: { hA: 0xf4a993, hB: 0xfac8b4, rA: 0x704a48, rB: 0x523534, tr: 0x6e473b, ca: [0xff6f69, 0xff9a8b, 0xffb79e], fl: [0xfff4e6, 0xff7b72, 0xffd166] }, sky: [0x89bdf2, 0xffd7c8, 0xffe4c4, 0xd8c3d8, 0xf3dfd6], lt: [0xfff0e2, 0xb67d70, 0xffe5c2, 1.34], sDir: [0, 0.74, 0.67], oDir: [0.22, 0.94, -0.25], td: 2.9, lbl: 'Examine Stone Altar', st: ['Chapter 1 • The First Covenant', 'The Altar of Fieldstones', 'Here He walks beside you for the first time outside the garden. Atop this quiet coral world stands an unhewn cairn of hillside stones—reminding us that every pilgrimage begins in trust and remembrance.', '“Build an altar of earth or unhewn stone, and walk before Me in peace.”'] },
    { id: 2, p: true, name: 'Lavender Planetoid', title: 'Chapter 2 • Lavender Planetoid', ra: RINGS[1], sd: 58, sy: 7.2, pr: 9.6, pal: { hA: 0xc8b2f0, hB: 0xe0d1f9, rA: 0x594d70, rB: 0x413754, tr: 0x5d4a66, ca: [0x9f6bff, 0xc77dff, 0xe0aaff], fl: [0xf8f0ff, 0xffa6c9, 0xb892ff] }, sky: [0x87a9eb, 0xdad2fb, 0xf7dfea, 0xc3b9de, 0xe3dcf5], lt: [0xf6edff, 0x8a79a8, 0xffecd6, 1.3], sDir: [0.18, 0.72, 0.67], oDir: [-0.26, 0.92, -0.28], td: 2.9, lbl: 'Inspect Pilgrim Staff', st: ['Chapter 2 • The Journeying Promise', 'Staff Beside the Grove', 'Resting beside an ancient lavender tree are a weathered shepherd’s staff and woven basket. Across every curved horizon, the promise holds steady: you never walk alone.', '“Your rod and Your staff, they comfort me.”'] },
    { id: 3, p: true, name: 'Turquoise Planetoid', title: 'Chapter 3 • Turquoise Planetoid', ra: RINGS[2], sd: 55, sy: 2.2, pr: 9.0, pal: { hA: 0x8ae3d5, hB: 0xb4f3e9, rA: 0x3e5f66, rB: 0x2c464d, tr: 0x4b6366, ca: [0x2ec4b6, 0x64dfdf, 0x9bf6ff], fl: [0xffffff, 0xffe066, 0x80ffdb] }, sky: [0x76c7ef, 0xc9f2f7, 0xe8f9ee, 0xb0d8df, 0xd3f0f2], lt: [0xf0fcff, 0x6aa3a0, 0xfff5dc, 1.35], sDir: [-0.1, 0.74, 0.66], oDir: [0.05, 0.96, -0.27], td: 3.1, lbl: 'Draw at the Stone Well', st: ['Chapter 3 • Living Water', 'The Spring on the Crest', 'Clear turquoise water gathers in a stone-rimmed spring on this seafoam planetoid, with a clay jar resting on its ledge. What refreshes the traveler speaks to the deeper thirst of the soul.', '“Whoever drinks the water I give will never thirst again.”'] },
    { id: 4, p: true, name: 'Amber Planetoid', title: 'Chapter 4 • Amber Planetoid', ra: RINGS[3], sd: 59, sy: 6.0, pr: 9.4, pal: { hA: 0xf5d084, hB: 0xfbe3ae, rA: 0x76583b, rB: 0x573f29, tr: 0x704c33, ca: [0xff9f1c, 0xffbf69, 0xffe066], fl: [0xfff8e1, 0xff9f68, 0xffd166] }, sky: [0x82b8ea, 0xfbe3b8, 0xffe6bd, 0xd9c5a8, 0xf2e3c7], lt: [0xfff6e3, 0xa68955, 0xffe7ba, 1.4], sDir: [-0.2, 0.72, 0.66], oDir: [0.24, 0.93, -0.27], td: 3.0, lbl: 'Gather Harvest Sheaves', st: ['Chapter 4 • Patient Labor', 'The Harvest Terrace', 'Bound sheaves of golden grain stand in warm sunlight around this amber globe. What is sown in quiet faithfulness ripens in its hour to nourish many.', '“Those who sow in patience shall reap with songs of joy.”'] },
    { id: 5, p: true, name: 'Sakura Planetoid', title: 'Chapter 5 • Sakura Planetoid', ra: RINGS[4], sd: 56, sy: 3.4, pr: 9.3, pal: { hA: 0xf6b8cf, hB: 0xfbd7e4, rA: 0x6b4958, rB: 0x4f3440, tr: 0x664552, ca: [0xff5c97, 0xff8cb6, 0xffbfd6], fl: [0xfff7fa, 0xff7aa8, 0xffd6e4] }, sky: [0x8dbbf0, 0xf8d9e8, 0xffe5df, 0xd8c2d2, 0xf3dce6], lt: [0xfff2f6, 0xa47488, 0xffe9dc, 1.35], sDir: [0, 0.72, 0.69], oDir: [0, 0.96, -0.28], td: 3.0, lbl: 'Pause at Wayside Cross', st: ['Chapter 5 • Dawn Restored', 'The Wayside Cross', 'At the summit of the blossom planetoid stands a simple wooden wayside cross beneath the morning sky. Every chapter of the journey is now complete—and every floating world in the sky remains open to revisit whenever you wish.', '“I will walk among you and be your God, and you shall be My people.”'] }
  ];
  CHAPTERS.forEach(c => {
    if (!c.p) return;
    c.c = new THREE.Vector3(Math.cos(c.ra) * c.sd, c.sy, Math.sin(c.ra) * c.sd); c.sDir = new THREE.Vector3(...c.sDir).normalize(); c.oDir = new THREE.Vector3(...c.oDir).normalize();
    c.getR = d => c.pr + 0.55 * Math.sin(d.x * 3.8 + c.id) * Math.cos(d.z * 3.4 - c.id) + 0.42 * Math.sin(d.y * 4.5 + d.x * 2.2 + c.id * 1.7) + 0.26 * Math.cos((d.x + d.y + d.z) * 5.2);
  });

  /* Particle Pools (Falling Leaves, Clay/Spark Particles, Water Splashes) */
  const leavesGrp = new THREE.Group(), leaves = [], particles = [], ripples = [];
  scene.add(leavesGrp);
  const resetLeaf = (l, rnd = false) => {
    const a = Math.random() * 6.28, y = rnd ? 1 + Math.random() * 17 : 12.5 + Math.random() * 7.5;
    l.userData = { a, r: 1.5 + Math.random() * 8.5 + (rnd ? (18 - y) * 0.7 : 0), y, fy: 0.55 + Math.random() * 0.6, dr: 0.75 + Math.random() * 1.1, sw: (Math.random() - 0.5) * 0.45, ph: Math.random() * 6.28 };
    l.position.set(Math.cos(a) * l.userData.r, y, Math.sin(a) * l.userData.r);
  };
  const lGeo = new THREE.PlaneBufferGeometry(0.28, 0.16), lMats = [0xffd166, 0xf6c453, 0xe899aa, 0xf2adbd].map(h => new THREE.MeshBasicMaterial({ color: h, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
  for (let i = 0; i < 60; i++) { const l = new THREE.Mesh(lGeo, lMats[i % 4]); resetLeaf(l, true); leavesGrp.add(l); leaves.push(l); }

  const pGeo = new THREE.IcosahedronBufferGeometry(0.11, 0), rGeo = new THREE.RingBufferGeometry(0.18, 0.3, 14); rGeo.rotateX(-1.5708);
  for (let i = 0; i < 48; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), o = new THREE.Mesh(pGeo, m); o.visible = false; scene.add(o); particles.push({ o, m, act: false, vx: 0, vy: 0, vz: 0, t: 0, max: 0.45, g: 9.8 }); }
  for (let i = 0; i < 12; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, side: THREE.DoubleSide }), o = new THREE.Mesh(rGeo, m); o.visible = false; scene.add(o); ripples.push({ o, m, act: false, t: 0, max: 0.55 }); }
  let pCur = 0, rCur = 0;

  const burstAt = (wx, wy, wz, cnt, hex, vy0, g = 9.8) => {
    for (let i = 0; i < cnt; i++) {
      const s = particles[pCur]; pCur = (pCur + 1) % 48; const a = Math.random() * 6.28, sp = 0.8 + Math.random() * 1.6;
      Object.assign(s, { act: true, t: 0, max: 0.42 + Math.random() * 0.2, vx: Math.cos(a) * sp, vy: vy0 + Math.random() * 1.4, vz: Math.sin(a) * sp, g });
      s.m.color.setHex(hex); s.m.opacity = 0.92; s.o.position.set(wx + Math.cos(a) * 0.14, wy + 0.14, wz + Math.sin(a) * 0.14); s.o.scale.setScalar(0.65 + Math.random() * 0.6); s.o.visible = true;
    }
  };
  const splashAt = (wx, wy, wz) => {
    sfx.splash(); burstAt(wx, wy, wz, 6, 0xffffff, 2.0, 9.8);
    const r = ripples[rCur]; rCur = (rCur + 1) % 12;
    Object.assign(r, { act: true, t: 0, max: 0.55 }); r.o.position.set(wx, wy + 0.18, wz); r.o.scale.setScalar(1); r.m.opacity = 0.8; r.o.visible = true;
  };

  /* Build Eden (Zero Sheep!) & 5 Little Prince Planetoids */
  const wfMeshes = [], foamDrops = [], planetGrps = [], skyHits = [], bondSpots = [];
  let edenGroup, tolGroup, tokGroup = null, serpent = null, crimsonFruits = [], clayMound = null, ribMesh = null;

  function makeChapTree(tr, ca, sc = 1, lockList = null) {
    const g = new THREE.Group(), bm = mat(tr, 0.9), lx = (Math.random() - 0.5) * 0.8, lz = (Math.random() - 0.5) * 0.8;
    if (lockList) lockList.push({ m: bm, u: tr, l: 0x676b73 });
    const tm = new THREE.Mesh(tube([new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(lx * 0.4, 1.6, lz * 0.4), new THREE.Vector3(lx, 3.2, lz), new THREE.Vector3(lx * 0.7, 4.6, lz * 0.7)], 10, 6, 0.55, 0.2), bm);
    tm.castShadow = true; g.add(tm);
    for (let b = 0; b < 3; b++) { const a = b * 2.1 + 0.5, m = new THREE.Mesh(tube([new THREE.Vector3(lx * 0.85, 3.4, lz * 0.85), new THREE.Vector3(lx + Math.cos(a) * 1.25, 4.4, lz + Math.sin(a) * 1.25)], 6, 5, 0.22, 0.08), bm); m.castShadow = true; g.add(m); }
    const pg = new THREE.IcosahedronBufferGeometry(1, 1), gr = [0x90959e, 0xa2a7b0, 0xb2b7bf], cm = ca.map((h, i) => { const m = mat(h, 0.78); if (lockList) lockList.push({ m, u: h, l: gr[i % 3] }); return m; });
    [[lx * 0.7, 5.2, lz * 0.7, 1.85], [lx + 1.15, 4.5, lz + 0.45, 1.35], [lx - 1.0, 4.3, lz + 0.85, 1.3], [lx + 0.1, 4.4, lz - 1.15, 1.32], [lx * 0.6, 6.1, lz * 0.6, 1.25]].forEach(([x, y, z, s], i) => {
      const p = new THREE.Mesh(pg, cm[i % cm.length]); p.position.set(x, y, z); p.scale.set(s * 1.12, s * 0.85, s); p.rotation.set(i * 0.7, i * 1.1, 0); p.castShadow = p.receiveShadow = true; g.add(p);
    });
    g.scale.setScalar(sc); return g;
  }

  (() => {
    const eg = edenGroup = new THREE.Group(); scene.add(eg);
    const cM1 = new THREE.Color(0x95e3b4), cM2 = new THREE.Color(0xb2efc4), cMD = new THREE.Color(0x7ad09d), cG = new THREE.Color(0xc5e898), cS = new THREE.Color(0xe6d5b2);
    const cR1 = new THREE.Color(0x7c543e), cR2 = new THREE.Color(0x634130), cR3 = new THREE.Color(0x93684f), cRm = new THREE.Color(0x886b4a);
    eg.add(seamMesh(22, 13, 72, edenR, edenY, edenRim, 23.5, 2.35,
      (x, y, z, u, o) => {
        const r = Math.hypot(x, z), ds = r > 2 ? streamDist(x, z) : 99;
        o.copy(cM1).lerp(cM2, (0.5 + 0.5 * Math.sin(x * 0.25 + z * 0.2)) * 0.75);
        if (y < 0.2) o.lerp(cMD, 0.38); if (r < 6.5) o.lerp(cG, (1 - r / 6.5) * 0.45);
        if (ds < 1.9 && r > 2.1) o.lerp(cS, (1 - smooth(0.55, 1.9, ds)) * 0.55);
        if (u > 0.88) o.lerp(cRm, ((u - 0.88) / 0.12) * 0.35);
      },
      (x, y, z, v, o) => { o.copy(cR1).lerp(cR2, v * 0.65).lerp(cR3, (0.5 + 0.5 * Math.sin(x * 0.45 - y * 0.35 + z * 0.4)) * 0.45); if (v < 0.12) o.lerp(cMD, (1 - v / 0.12) * 0.28); }
    ));

    /* Sculptable reddish-brown Eden clay mound & luminous rib */
    const gy = edenY(GLADE.x, GLADE.z);
    clayMound = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(1.15, 1), mat(0x8f4630, 0.92));
    clayMound.position.set(GLADE.x - 0.65, gy + 0.15, GLADE.z); clayMound.scale.set(1.25, 0.58, 1.15); clayMound.castShadow = clayMound.receiveShadow = true; clayMound.visible = false; eg.add(clayMound);
    ribMesh = new THREE.Mesh(tube([new THREE.Vector3(-0.2, 0.1, 0), new THREE.Vector3(0.05, 0.22, 0.14), new THREE.Vector3(0.25, 0.05, 0.04)], 8, 5, 0.04, 0.03), mat(0xfff4d6, 0.3, { emissive: 0xffd27a, emissiveIntensity: 0.7 }));
    ribMesh.visible = false; eg.add(ribMesh);

    /* Giant Tree of Life */
    const tol = tolGroup = new THREE.Group(), bm = mat(0x7d533d, 0.9); tol.position.set(0, edenY(0, 0) - 0.4, 0);
    for (let s = 0; s < 4; s++) {
      const ba = s * 1.5708 + 0.35, pts = [];
      for (let k = 0; k <= 9; k++) { const t = k / 9, rd = k ? 1.65 * (1 - t) + 0.55 : 3.2, tw = ba + t * 5.18; pts.push(new THREE.Vector3(Math.cos(tw) * rd, k ? t * 10.6 : -0.6, Math.sin(tw) * rd)); }
      const m = new THREE.Mesh(tube(pts, 20, 7, 1.15, 0.42), bm); m.castShadow = true; tol.add(m);
      for (let b = 0; b < 2; b++) {
        const a = ba + 4.55 + (b ? 0.45 : -0.42), sp = pts[8], bl = 6.2 + b * 1.6;
        const m2 = new THREE.Mesh(tube([sp.clone(), new THREE.Vector3(sp.x + Math.cos(a) * bl * 0.45, sp.y + 2.2 + b * 0.6, sp.z + Math.sin(a) * bl * 0.45), new THREE.Vector3(sp.x + Math.cos(a + 0.22) * bl, sp.y + 3.8 + b * 1.2, sp.z + Math.sin(a + 0.22) * bl)], 10, 6, 0.48, 0.14), bm);
        m2.castShadow = true; tol.add(m2);
      }
    }
    const core = new THREE.Mesh(tube([new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.35, 3.8, -0.25), new THREE.Vector3(-0.3, 7.6, 0.3), new THREE.Vector3(0, 11.2, 0)], 12, 7, 1.55, 0.72), bm);
    core.castShadow = true; tol.add(core);
    const tolMats = [0xffd166, 0xffbe55, 0xffa07a, 0xffb58a, 0xff85a1, 0xffa6c1].map(h => mat(h, 0.74));
    for (let i = 0, pg = new THREE.IcosahedronBufferGeometry(1, 1); i < 40; i++) {
      const cr = i >= 28, a = cr ? ((i - 28) / 12) * 6.28 : (i / 28) * 6.28 + (i % 2) * 0.15, rg = i % 3;
      const rd = cr ? (i < 32 ? 0.9 : 2.6) : 3.2 + rg * 2.4 + Math.sin(i * 2.1) * 0.8, y = cr ? (i < 32 ? 17.6 : 15.8) + Math.random() : 12.2 + (2 - rg) * 1.45 + Math.cos(i * 1.7) * 0.8;
      const s = 2.5 + Math.random() * 1.6, pf = new THREE.Mesh(pg, tolMats[i % 6]);
      pf.position.set(Math.cos(a) * rd, y, Math.sin(a) * rd); pf.scale.set(s * 1.18, s * 0.88, s * 1.12); pf.rotation.set(i, i * 0.7, 0); pf.castShadow = pf.receiveShadow = true; tol.add(pf);
    }
    eg.add(tol);

    /* 4 Shallow Turquoise Rivers + Cliff-Edge Frothy Foam */
    const fGeo = new THREE.IcosahedronBufferGeometry(0.92, 1), fMat = mat(0xffffff, 0.5, { emissive: 0xe6faff, emissiveIntensity: 0.35 });
    RIVERS.forEach((ba, ri) => {
      const pts = [], rimR = edenR(ba);
      for (let i = 0; i <= 20; i++) { const r = 1.9 + (i / 20) * (rimR - 1.2), a = rivAng(r, ba, ri), x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push(new THREE.Vector3(x, edenY(x, z) + 0.14, z)); }
      const sp = [], su = [], si = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], d = new THREE.Vector3().subVectors(pts[Math.min(i + 1, 20)], pts[Math.max(i - 1, 0)]).normalize(), sd = new THREE.Vector3(-d.z, 0, d.x), vf = i / 20, w = 0.72 + 0.92 * vf;
        sp.push(p.x - sd.x * w, p.y, p.z - sd.z * w, p.x + sd.x * w, p.y, p.z + sd.z * w); su.push(0, vf * 3, 1, vf * 3);
        if (i < 20) { const b = i * 2; si.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si); sg.computeVertexNormals();
      eg.add(new THREE.Mesh(sg, waterMat));

      const out = pts[20], od = new THREE.Vector3(Math.cos(ba), 0, Math.sin(ba)), os = new THREE.Vector3(-od.z, 0, od.x), wp = [], wu = [], wb = [], wi = [], wH = 24.5;
      for (let iy = 0; iy <= 16; iy++) {
        const v = iy / 16, ao = Math.sin(Math.min(1, v * 2.2) * 1.57) * 2.1 + v, dy = out.y - Math.pow(v, 1.32) * wH;
        for (let ix = 0; ix <= 6; ix++) {
          const ux = ix / 6, u = ux - 0.5, wx = out.x + od.x * ao + os.x * u * 3.3 * (1 + v * 0.26), wz = out.z + od.z * ao + os.z * u * 3.3 * (1 + v * 0.26);
          wp.push(wx, dy, wz); wu.push(ux, v * 3.5); wb.push(wx, dy, wz, v, u);
        }
      }
      for (let iy = 0; iy < 16; iy++) for (let ix = 0; ix < 6; ix++) { const a = iy * 7 + ix; wi.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); wg.setIndex(wi); wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, waterMat); wm.userData = { base: wb, od }; eg.add(wm); wfMeshes.push(wm);

      for (let fi = 0; fi < 10; fi++) {
        const rim = fi < 7, vf = rim ? (fi % 3) * 0.025 : 0.14 + (fi - 7) * 0.08, ao = Math.sin(Math.min(1, vf * 2.2) * 1.57) * 2.1 + vf;
        const fm = new THREE.Mesh(fGeo, fMat), sc = rim ? 1.05 + Math.random() * 0.5 : 0.85 + Math.random() * 0.4, lat = ((fi % 5) - 2) * 0.72 + (Math.random() - 0.5) * 0.35;
        fm.position.set(out.x + od.x * (ao + (rim ? 0.1 : 0.45)) + os.x * lat, out.y - Math.pow(vf, 1.32) * wH + (rim ? 0.38 : 0.15), out.z + od.z * (ao + (rim ? 0.1 : 0.45)) + os.z * lat);
        fm.scale.set(sc * 1.25, sc * 0.85, sc * 1.2); fm.rotation.set(fi, fi * 0.7, 0);
        fm.userData = { bp: fm.position.clone(), od: od.clone(), rim, ph: Math.random() * 6.28, sp: rim ? 2.5 + Math.random() : 3 + Math.random(), bs: fm.scale.clone() };
        eg.add(fm); foamDrops.push(fm);
      }
    });

    /* Tree of Knowledge + Glossy Fruit + Serpent (Hidden on Title) */
    const gg = new THREE.Group(), ky = edenY(GROVE.x, GROVE.z), db = mat(0x33201e, 0.92), fAnch = [];
    gg.position.set(GROVE.x, ky - 0.15, GROVE.z);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * 6.28, pts = [];
      for (let k = 0; k <= 7; k++) { const t = k / 7, r = k ? 0.72 * (1 - t) + 0.25 : 1.45, tw = a + t * 4.55; pts.push(new THREE.Vector3(Math.cos(tw) * r, k ? t * 5.6 : -0.35, Math.sin(tw) * r)); }
      const tm = new THREE.Mesh(tube(pts, 14, 6, 0.56, 0.2), db); tm.castShadow = true; gg.add(tm);
      const ba = a + 1.1, mb = new THREE.Vector3(Math.cos(ba) * 2.25, 5.75, Math.sin(ba) * 2.25), tb = new THREE.Vector3(Math.cos(ba + 0.22) * 3.35, 5.1, Math.sin(ba + 0.22) * 3.35);
      const bm = new THREE.Mesh(tube([pts[7].clone(), mb, tb], 10, 5, 0.26, 0.08), db); bm.castShadow = true; gg.add(bm);
      fAnch.push(new THREE.Vector3(mb.x * 0.95, mb.y - 0.36, mb.z * 0.95), new THREE.Vector3(tb.x * 0.92, tb.y - 0.35, tb.z * 0.92), new THREE.Vector3(mb.x * 0.65 + 0.4, 4.95, mb.z * 0.65 - 0.3));
    }
    const km = [0x8f1d35, 0xa8243b, 0x1b5e3c, 0x24724a, 0x70162b].map(h => mat(h, 0.78)), kpg = new THREE.IcosahedronBufferGeometry(1, 1);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, r0 = i % 2 === 0, sc = r0 ? 1.75 : 1.45, m = new THREE.Mesh(kpg, km[i % 5]); m.position.set(Math.cos(a) * (r0 ? 1.55 : 2.75), r0 ? 6.9 : 5.7, Math.sin(a) * (r0 ? 1.55 : 2.75)); m.scale.set(sc * 1.15, sc * 0.85, sc); m.rotation.set(i, i * 0.7, 0); m.castShadow = true; gg.add(m); }
    const kc = new THREE.Mesh(kpg, km[2]); kc.position.y = 7.8; kc.scale.set(2.1, 1.5, 2.0); kc.castShadow = true; gg.add(kc);

    const fg = new THREE.SphereBufferGeometry(0.28, 12, 10), fRed = mat(0xdc1c3b, 0.14, { metalness: 0.08, flatShading: false }), fAmb = mat(0xffb62e, 0.14, { metalness: 0.08, flatShading: false }), flf = mat(0x267d4b, 0.75);
    const stg = new THREE.CylinderBufferGeometry(0.022, 0.026, 0.22, 5), lfg = new THREE.ConeBufferGeometry(0.09, 0.2, 4);
    const makeFruit = amb => { const grp = new THREE.Group(), orb = new THREE.Mesh(fg, amb ? fAmb : fRed), st = new THREE.Mesh(stg, db), lf = new THREE.Mesh(lfg, flf); orb.scale.set(1, 1.12, 1); orb.castShadow = true; st.position.y = 0.34; lf.position.set(0.08, 0.36, 0); lf.rotation.z = -0.9; grp.add(orb, st, lf); return grp; };
    crimsonFruits = [];
    fAnch.forEach((p, i) => { const amb = i % 3 === 1, f = makeFruit(amb); f.position.copy(p); gg.add(f); if (!amb) crimsonFruits.push(f); });
    [[-1.55, 1.45, false, 0.4], [-2.05, 0.35, true, -0.7], [1.65, 1.25, true, 0.9], [1.9, -0.85, false, -0.5]].forEach(([fx, fz, amb, t]) => {
      const f = makeFruit(amb); f.position.set(fx, edenY(GROVE.x + fx, GROVE.z + fz) - ky + 0.36, fz); f.rotation.set(t, t * 1.4, t * 0.6); f.scale.setScalar(0.92); gg.add(f);
    });

    const sg = new THREE.Group(), sm = mat(0x26543d, 0.45, { metalness: 0.15 });
    const sb = new THREE.Mesh(tube([new THREE.Vector3(0.4, 5.4, -0.8), new THREE.Vector3(-0.9, 4.9, -0.3), new THREE.Vector3(-1.1, 4.3, 0.9), new THREE.Vector3(-0.2, 3.6, 1.25), new THREE.Vector3(-1.2, 3.05, 0.7), new THREE.Vector3(-1.85, 2.75, 0.15)], 20, 7, 0.09, 0.19), sm);
    sb.castShadow = true; sg.add(sb);
    const sh = new THREE.Group(), hm = new THREE.Mesh(new THREE.ConeBufferGeometry(0.22, 0.48, 5), sm), eyM = new THREE.MeshBasicMaterial({ color: 0xf2c84b }), tg = new THREE.Mesh(new THREE.BoxBufferGeometry(0.025, 0.015, 0.22), new THREE.MeshBasicMaterial({ color: 0xc93048 }));
    sh.position.set(-1.95, 2.74, 0.05); sh.rotation.y = -Math.PI * 0.55; hm.rotation.x = Math.PI * 0.5; hm.scale.set(1.15, 1, 0.62); tg.position.set(0, -0.02, 0.28);
    [-0.09, 0.09].forEach(ex => { const e = new THREE.Mesh(new THREE.SphereBufferGeometry(0.036, 5, 5), eyM); e.position.set(ex, 0.05, 0.06); sh.add(e); });
    sh.add(hm, tg); sg.add(sh); sg.scale.setScalar(0.7); sg.position.set(0.3, 1.6, 0); sg.userData = { u: 0, tg }; gg.add(sg); serpent = sg;
    gg.visible = false; eg.add(gg); tokGroup = gg;

    /* Lush Eden Flora + Bonding Spots (NO SHEEP!) */
    const dm = new THREE.Object3D();
    const spot = (r0, r1, av = 2.0) => {
      for (let t = 0; t < 14; t++) {
        const a = Math.random() * 6.28, mR = Math.min(r1, edenR(a) - 1.6), r = r0 + Math.sqrt(Math.random()) * Math.max(0.5, mR - r0), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (streamDist(x, z) < av || Math.hypot(x - GROVE.x, z - GROVE.z) < 2.8 || Math.hypot(x - GLADE.x, z - GLADE.z) < 2.4) continue;
        return { x, y: edenY(x, z), z };
      }
      return null;
    };
    const fSpots = []; for (let i = 0; i < 68; i++) { const s = spot(3.8, 22, 1.85); if (s) fSpots.push(s); }
    if (fSpots.length) {
      const fg0 = new THREE.ConeBufferGeometry(0.16, 0.82, 4); fg0.scale(1, 1, 0.32); fg0.translate(0, 0.41, 0);
      const fi = new THREE.InstancedMesh(fg0, mat(0x45ad6e, 0.82), fSpots.length * 5); let fp = 0;
      fSpots.forEach(s => { const br = Math.random() * 6.28, sc = 0.78 + Math.random() * 0.55; for (let k = 0; k < 5; k++) { dm.position.set(s.x, s.y - 0.05, s.z); dm.rotation.set(0.68, br + k * 1.256, 0, 'YXZ'); dm.scale.setScalar(sc); dm.updateMatrix(); fi.setMatrixAt(fp++, dm.matrix); } });
      fi.instanceMatrix.needsUpdate = true; eg.add(fi);
    }
    const bSpots = []; for (let i = 0; i < 76; i++) { const s = spot(4.5, 22.5, 2.2); if (s) bSpots.push({ ...s, sc: 0.75 + Math.random() * 0.65, rot: Math.random() * 6.28, fl: i % 2 === 0 }); }
    const sFl = [];
    if (bSpots.length) {
      const bg = new THREE.IcosahedronBufferGeometry(0.55, 1), b1 = new THREE.InstancedMesh(bg, mat(0x48b571, 0.84), bSpots.length * 2), b2 = new THREE.InstancedMesh(bg, mat(0x62cb86, 0.84), bSpots.length);
      let i1 = 0, i2 = 0;
      bSpots.forEach(s => {
        dm.position.set(s.x, s.y + 0.25 * s.sc, s.z); dm.rotation.set(0, s.rot, 0); dm.scale.set(s.sc * 1.15, s.sc * 0.85, s.sc); dm.updateMatrix(); b1.setMatrixAt(i1++, dm.matrix);
        dm.position.set(s.x + Math.cos(s.rot) * 0.38 * s.sc, s.y + 0.2 * s.sc, s.z + Math.sin(s.rot) * 0.38 * s.sc); dm.scale.setScalar(s.sc * 0.8); dm.updateMatrix(); b1.setMatrixAt(i1++, dm.matrix);
        dm.position.set(s.x - Math.cos(s.rot) * 0.28 * s.sc, s.y + 0.36 * s.sc, s.z - Math.sin(s.rot) * 0.28 * s.sc); dm.scale.setScalar(s.sc * 0.75); dm.updateMatrix(); b2.setMatrixAt(i2++, dm.matrix);
        if (s.fl) for (let k = 0; k < 3; k++) { const fa = s.rot + k * 2.1; sFl.push({ x: s.x + Math.cos(fa) * 0.42 * s.sc, y: s.y + (0.42 + (k % 2) * 0.14) * s.sc, z: s.z + Math.sin(fa) * 0.42 * s.sc, sc: 0.75 * s.sc }); }
      });
      b1.instanceMatrix.needsUpdate = b2.instanceMatrix.needsUpdate = true; eg.add(b1, b2);
    }
    if (sFl.length) {
      const sbg = new THREE.IcosahedronBufferGeometry(0.16, 0);
      [0xff94b8, 0xffd166].forEach((h, mi) => {
        const sub = sFl.filter((_, i) => i % 2 === mi); if (!sub.length) return;
        const inst = new THREE.InstancedMesh(sbg, mat(h, 0.72), sub.length);
        sub.forEach((s, i) => { dm.position.set(s.x, s.y, s.z); dm.rotation.set(i, i * 0.7, 0); dm.scale.setScalar(s.sc); dm.updateMatrix(); inst.setMatrixAt(i, dm.matrix); });
        inst.instanceMatrix.needsUpdate = true; eg.add(inst);
      });
    }
    const wfC = [0xff8fab, 0xffe066, 0xc8a2ff, 0xfff9f0, 0xff9f7a], wfS = [];
    for (let c = 0; c < 44; c++) {
      const ct = spot(4.5, 22.5, 1.9); if (!ct) continue;
      if (bondSpots.length < 8) bondSpots.push({ x: ct.x, z: ct.z, done: false });
      for (let j = 0; j < 6; j++) { const a = Math.random() * 6.28, d = Math.random() * 1.45, fx = ct.x + Math.cos(a) * d, fz = ct.z + Math.sin(a) * d; if (streamDist(fx, fz) >= 1.7) wfS.push({ x: fx, y: edenY(fx, fz), z: fz, sc: 0.72 + Math.random() * 0.5, rot: Math.random() * 6.28 }); }
    }
    if (wfS.length) {
      const wsg = new THREE.CylinderBufferGeometry(0.028, 0.042, 0.4, 5), wbg = new THREE.IcosahedronBufferGeometry(0.19, 0);
      wsg.translate(0, 0.2, 0); wbg.scale(1.15, 0.55, 1.15); wbg.translate(0, 0.41, 0);
      const sts = new THREE.InstancedMesh(wsg, mat(0x5fb878, 0.85), wfS.length), bk = wfC.map(() => []);
      wfS.forEach((sp, i) => { dm.position.set(sp.x, sp.y - 0.04, sp.z); dm.rotation.set(0, sp.rot, 0); dm.scale.setScalar(sp.sc); dm.updateMatrix(); sts.setMatrixAt(i, dm.matrix); bk[i % 5].push(sp); });
      sts.instanceMatrix.needsUpdate = true; eg.add(sts);
      wfC.forEach((h, bi) => {
        if (!bk[bi].length) return;
        const inst = new THREE.InstancedMesh(wbg, mat(h, 0.72), bk[bi].length);
        bk[bi].forEach((sp, i) => { dm.position.set(sp.x, sp.y - 0.04, sp.z); dm.rotation.set(0, sp.rot, 0); dm.scale.setScalar(sp.sc); dm.updateMatrix(); inst.setMatrixAt(i, dm.matrix); });
        inst.instanceMatrix.needsUpdate = true; eg.add(inst);
      });
    }
  })();

  /* Build 5 Little Prince Planetoids (Gray when locked, Pastel when unlocked) */
  CHAPTERS.forEach(ch => {
    if (!ch.p) return;
    const pg = new THREE.Group(), lm = []; pg.position.copy(ch.c); scene.add(pg);
    const geo = new THREE.IcosahedronBufferGeometry(1, 3).toNonIndexed(), pos = geo.attributes.position, uc = new Float32Array(pos.count * 3), lc = new Float32Array(pos.count * 3);
    const cHA = new THREE.Color(ch.pal.hA), cHB = new THREE.Color(ch.pal.hB), cRA = new THREE.Color(ch.pal.rA), cRB = new THREE.Color(ch.pal.rB), gHA = new THREE.Color(0x9ca2ac), gHB = new THREE.Color(0xb0b6bf), gRA = new THREE.Color(0x6d727b), gRB = new THREE.Color(0x555961);
    const ct = new THREE.Color(), gt = new THREE.Color(), d = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      let ar = 0;
      for (let k = 0; k < 3; k++) { d.fromBufferAttribute(pos, i + k).normalize(); const r = ch.getR(d); ar += r / 3; pos.setXYZ(i + k, d.x * r, d.y * r, d.z * r); }
      va.fromBufferAttribute(pos, i); vb.fromBufferAttribute(pos, i + 1); vc.fromBufferAttribute(pos, i + 2);
      const cx = (va.x + vb.x + vc.x) / 3, cy = (va.y + vb.y + vc.y) / 3, cz = (va.z + vb.z + vc.z) / 3, th = ch.pr - 0.16;
      if (ar < th) { const df = Math.min(1, (th - ar) / 0.8) * 0.8; ct.copy(cRA).lerp(cRB, df); gt.copy(gRA).lerp(gRB, df); }
      else { const w = (0.5 + 0.5 * Math.sin(cx * 0.45 + cy * 0.35 - cz * 0.4)) * 0.85; ct.copy(cHA).lerp(cHB, w); gt.copy(gHA).lerp(gHB, w); }
      for (let k = 0; k < 3; k++) { uc[(i + k) * 3] = ct.r; uc[(i + k) * 3 + 1] = ct.g; uc[(i + k) * 3 + 2] = ct.b; lc[(i + k) * 3] = gt.r; lc[(i + k) * 3 + 1] = gt.g; lc[(i + k) * 3 + 2] = gt.b; }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uc), 3)); geo.computeVertexNormals();
    const pm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true })); pm.castShadow = pm.receiveShadow = true;
    const cm = mat(ch.pal.rB, 0.94); pm.add(new THREE.Mesh(new THREE.IcosahedronBufferGeometry(ch.pr - 0.55, 1), cm)); pg.add(pm);
    [[-0.62, 0.74, -0.25], [0.75, 0.55, 0.36], [-0.35, -0.45, 0.82], [0.42, -0.78, -0.46]].forEach((v, i) => { const dr = new THREE.Vector3(...v).normalize(), t = makeChapTree(ch.pal.tr, ch.pal.ca, 0.72 + (i % 2) * 0.16, lm); place(t, dr, ch.getR(dr), 0.15); pg.add(t); });
    const flG = new THREE.IcosahedronBufferGeometry(0.18, 0), grF = [0xb7bcc4, 0x9aa0a8, 0x868c94], flM = ch.pal.fl.map((h, i) => { const m = mat(h, 0.74); lm.push({ m, u: h, l: grF[i % 3] }); return m; });
    for (let i = 0; i < 36; i++) { const y = 1 - (i / 35) * 2, rxz = Math.sqrt(Math.max(0, 1 - y * y)), th = 2.39996 * i + ch.id, dr = new THREE.Vector3(Math.cos(th) * rxz, y, Math.sin(th) * rxz).normalize(), sr = ch.getR(dr); if (dr.distanceTo(ch.oDir) > 0.35 && sr >= ch.pr - 0.16) { const fl = new THREE.Mesh(flG, flM[i % 3]); place(fl, dr, sr, -0.1); fl.scale.set(1.1, 0.6, 1.1); pg.add(fl); } }
    const rG = new THREE.IcosahedronBufferGeometry(0.55, 0), ob = new THREE.Group(), oR = ch.getR(ch.oDir); place(ob, ch.oDir, oR, 0.08); ch.obj = ch.oDir.clone().multiplyScalar(oR);
    if (ch.id === 1) [[0, 0.25, 0, 1.3], [-0.36, 0.55, 0.2, 0.8], [0.36, 0.55, -0.15, 0.8], [0, 0.92, 0, 0.85], [0, 1.25, 0, 0.55]].forEach(([x, y, z, s], i) => { const m = new THREE.Mesh(rG, mat(0x8b7e78, 0.92)); m.position.set(x, y, z); m.scale.set(s, s * 0.55, s * 0.9); m.rotation.y = i; m.castShadow = true; ob.add(m); });
    else if (ch.id === 2) { const st = new THREE.Mesh(tube([new THREE.Vector3(-0.3, 0, 0.08), new THREE.Vector3(-0.1, 1, 0.04), new THREE.Vector3(0, 1.8, 0), new THREE.Vector3(0.28, 1.85, 0)], 12, 6, 0.055, 0.045), mat(0x6b4733, 0.88)), bk = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.4, 0.28, 0.5, 8), mat(0xc9a36b, 0.9)); bk.position.set(0.45, 0.25, 0.25); ob.add(st, bk); }
    else if (ch.id === 3) { const pl = new THREE.Mesh(new THREE.CircleBufferGeometry(2.15, 20).rotateX(-1.5708), waterMat), wl = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.9, 1, 0.65, 10, 1, true), mat(0x7b898c, 0.92)), jr = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.18, 0.26, 0.52, 8), mat(0xc67453, 0.8)); pl.position.y = 0.26; wl.position.set(1.15, 0.36, 0.85); jr.position.set(0.45, 0.36, 1.25); jr.rotation.z = 0.25; ob.add(pl, wl, jr); }
    else if (ch.id === 4) [[-0.4, 0.1, 0.12], [0.05, -0.22, -0.08], [0.48, 0.15, 0.05]].forEach(([x, z, tl]) => { const sf = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.26, 0.36, 1.08, 8), mat(0xe3b952, 0.88)), ti = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.27, 0.27, 0.12, 8), mat(0x875c36, 0.9)); sf.position.set(x, 0.52, z); ti.position.set(x, 0.52, z); sf.rotation.z = ti.rotation.z = tl; ob.add(sf, ti); });
    else { const tm = mat(0x694736, 0.9), vb = new THREE.Mesh(new THREE.BoxBufferGeometry(0.22, 2.7, 0.22), tm), hb = new THREE.Mesh(new THREE.BoxBufferGeometry(1.45, 0.2, 0.2), tm), bn = new THREE.Mesh(new THREE.BoxBufferGeometry(1.65, 0.4, 0.6), mat(0x8c7f86, 0.92)); vb.position.y = 1.35; hb.position.y = 2.08; bn.position.set(0, 0.2, 1.2); ob.add(vb, hb, bn); }
    pg.add(ob);
    const hm = new THREE.Mesh(new THREE.SphereBufferGeometry(ch.pr * 1.25, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hm.userData.cid = ch.id; pg.add(hm); skyHits.push(hm);
    pg.userData = { by: ch.sy, ph: ch.id * 1.25, pm, uc, lc, cm, ucH: ch.pal.rB, lcH: 0x555961, lm }; planetGrps[ch.id] = pg;
  });

  const refreshPlanetColors = () => {
    for (let id = 1; id <= 5; id++) {
      const pg = planetGrps[id], ud = pg.userData, unl = save.done || id <= save.prog, ca = ud.pm.geometry.attributes.color;
      ca.array.set(unl ? ud.uc : ud.lc); ca.needsUpdate = true; ud.cm.color.setHex(unl ? ud.ucH : ud.lcH); ud.lm.forEach(e => e.m.color.setHex(unl ? e.u : e.l));
    }
  };

  /* Characters: Adam, Eve, Warm Bond Glow, and Jesus Companion (Chapters 1-5 ONLY) */
  function makeChar(tun, trm, ssha, hair, longH = false, beard = false) {
    const rt = new THREE.Group(), md = new THREE.Group(); rt.add(md);
    const sk = mat(0xf4c39f, 0.75), tu = mat(tun, 0.82), tr = mat(trm, 0.8), ss = mat(ssha, 0.75), hr = mat(hair, 0.86), bt = mat(0x694538, 0.88), ey = new THREE.MeshBasicMaterial({ color: 0x2a2120 });
    const lG = new THREE.CylinderBufferGeometry(0.08, 0.068, 0.45, 7); lG.translate(0, -0.22, 0);
    const bG = new THREE.BoxBufferGeometry(0.16, 0.14, 0.24); bG.translate(0, -0.44, 0.03);
    const lL = new THREE.Group(), rL = new THREE.Group(); lL.position.set(-0.13, 0.5, 0); rL.position.set(0.13, 0.5, 0);
    lL.add(new THREE.Mesh(lG, sk), new THREE.Mesh(bG, bt)); rL.add(new THREE.Mesh(lG, sk), new THREE.Mesh(bG, bt));
    const skt = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.24, 0.42, 0.54, 9), tu), hem = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.39, 0.43, 0.09, 9), tr), chs = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.22, 0.25, 0.42, 8), tu), blt = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.255, 0.265, 0.11, 9), ss), col = new THREE.Mesh(new THREE.TorusBufferGeometry(0.17, 0.04, 6, 10), tr);
    skt.position.y = 0.66; hem.position.y = 0.43; chs.position.y = 1.08; blt.position.y = 0.89; col.position.y = 1.28; col.rotation.x = 1.5708; skt.castShadow = chs.castShadow = true;
    const sG = new THREE.CylinderBufferGeometry(0.085, 0.105, 0.28, 7), fG = new THREE.CylinderBufferGeometry(0.062, 0.055, 0.26, 7); sG.translate(0, -0.14, 0); fG.translate(0, -0.34, 0);
    const lA = new THREE.Group(), rA = new THREE.Group(); lA.position.set(-0.29, 1.22, 0); rA.position.set(0.29, 1.22, 0);
    lA.add(new THREE.Mesh(sG, tu), new THREE.Mesh(fG, sk)); rA.add(new THREE.Mesh(sG, tu), new THREE.Mesh(fG, sk));
    const hg = new THREE.Group(); hg.position.y = 1.54;
    const hm = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.25, 1), sk), hc = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.265, 1), hr);
    hc.position.set(0, 0.05, -0.04); hc.scale.set(1.02, 0.96, 1.06); hg.add(hm, hc);
    if (longH) { const bh = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.2, 0.24, 0.42, 7), hr); bh.position.set(0, -0.14, -0.12); hg.add(bh); }
    if (beard) { const bd = new THREE.Mesh(new THREE.ConeBufferGeometry(0.17, 0.24, 6), hr); bd.rotation.x = Math.PI; bd.position.set(0, -0.18, 0.12); hg.add(bd); }
    [-0.088, 0.088].forEach(ex => { const e = new THREE.Mesh(new THREE.SphereBufferGeometry(0.032, 6, 6), ey); e.position.set(ex, -0.01, 0.22); hg.add(e); });
    md.add(lL, rL, skt, hem, chs, blt, col, lA, rA, hg); scene.add(rt);
    return { rt, md, lA, rA, lL, rL, skt, hg, lp: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fd: new THREE.Vector3(0, 0, -1), wp: 0, sc: 0, jy: 0, jv: 0 };
  }
  const adam = makeChar(0xebe0cd, 0xc2986e, 0x8f5d3c, 0x5c3c2e);
  const eve = makeChar(0xfbf2e8, 0xd98a98, 0xc77d8b, 0x6e3d30, true);
  const jesus = makeChar(0xf5ede0, 0xb05f4d, 0xa64f3e, 0x452d24, true, true);
  jesus.rt.visible = false;
  const bondGlow = new THREE.PointLight(0xffcb66, 0, 7.5); scene.add(bondGlow);
  let player = eve;

  /* State, Persistence & Interactive Chapter 0 Beats */
  let state = 'genesis', genT = 0, chapId = 0, beat = 'sculpt_adam', sculptP = 0, ribP = 0, bond = 0, holdHands = false, restT = 0, modalOpen = false, approached = false, rustleCD = 0;
  const orb = { y: -0.22, p: 0.42, d: 18.5, ty: -0.22, tp: 0.42, td: 18.5, q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), look: new THREE.Vector3() };
  let toastT = null;
  const toast = (m, ms = 2500) => { $('toast-msg').textContent = m; $('toast-msg').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => $('toast-msg').classList.remove('show'), ms); };

  function saveNow(force = false) {
    if ((state === 'title' || state === 'genesis') && !force) return;
    localStorage.setItem(K_PROG, String(save.prog)); localStorage.setItem(K_DONE, String(save.done));
    localStorage.setItem(K_SAVE, JSON.stringify({
      chapterId: chapId, edenBeat: beat,
      pos: { x: +player.lp.x.toFixed(3), y: +player.lp.y.toFixed(3), z: +player.lp.z.toFixed(3) },
      facing: { x: +player.fd.x.toFixed(4), y: +player.fd.y.toFixed(4), z: +player.fd.z.toFixed(4) },
      camYaw: +orb.ty.toFixed(4), camPitch: +orb.tp.toFixed(4), timestamp: Date.now()
    }));
    save.chap = chapId; save.beat = beat;
  }
  addEventListener('pagehide', () => saveNow()); addEventListener('beforeunload', () => saveNow());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });

  const cCenter = id => (id === 0 ? CHAPTERS[0].c : planetGrps[id].position);
  function syncChar(c, ctr) {
    c.rt.position.copy(ctr).add(c.lp).addScaledVector(c.up, c.jy);
    if (c.fd.lengthSq() < 1e-4) c.fd.set(0, 0, -1);
    const x = new THREE.Vector3().crossVectors(c.up, c.fd); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); else x.normalize();
    const z = new THREE.Vector3().crossVectors(x, c.up).normalize();
    c.rt.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, c.up, z));
  }

  function setAtmo(id) {
    const ch = CHAPTERS[id], [t, m, h, b, f] = ch.sky, [hs, hg, sn, si] = ch.lt;
    skyTgt.top.setHex(t); skyTgt.mid.setHex(m); skyTgt.horizon.setHex(h); skyTgt.bottom.setHex(b); skyTgt.fog.setHex(f);
    skyU.topColor.value.copy(skyTgt.top); skyU.midColor.value.copy(skyTgt.mid); skyU.horizonColor.value.copy(skyTgt.horizon); skyU.bottomColor.value.copy(skyTgt.bottom); scene.fog.color.copy(skyTgt.fog);
    hemi.color.setHex(hs); hemi.groundColor.setHex(hg); hemi.intensity = 0.92; sun.color.setHex(sn); sun.intensity = si;
    if (ch.p) planetGrps[id].position.y = planetGrps[id].userData.by;
    const ctr = cCenter(id), bd = id ? 16 : 32;
    sun.position.set(ctr.x + 28, ctr.y + 42, ctr.z + 22); sun.target.position.copy(ctr);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -bd; sun.shadow.camera.right = sun.shadow.camera.top = bd; sun.shadow.camera.updateProjectionMatrix();
  }

  function loadChapter(id, rest = null) {
    chapId = clamp(id, 0, 5); const ch = CHAPTERS[chapId];
    setAtmo(chapId); refreshPlanetColors(); leavesGrp.visible = chapId === 0;
    clayMound.visible = ribMesh.visible = false; bondGlow.intensity = 0;

    if (!ch.p) {
      jesus.rt.visible = false;
      let tb = rest && rest.edenBeat ? rest.edenBeat : save.done || save.prog >= 1 ? 'complete' : 'sculpt_adam';
      if (tb === 'rest_sky') tb = 'eve_solo';
      beat = tb; holdHands = false;
      [adam, eve].forEach(c => { c.md.rotation.set(0, 0, 0); c.md.position.set(0, 0, 0); c.hg.rotation.set(0, 0, 0); c.lL.rotation.x = c.rL.rotation.x = c.lA.rotation.x = c.rA.rotation.x = c.rA.rotation.z = c.lA.rotation.z = 0; c.rt.scale.set(1, 1, 1); c.jy = c.jv = 0; });
      const gy = edenY(GLADE.x, GLADE.z);
      if (tb === 'sculpt_adam') {
        sculptP = 0; clayMound.visible = true; clayMound.scale.set(1.25, 0.58, 1.15);
        adam.rt.visible = eve.rt.visible = false; adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); player = adam; orb.d = orb.td = 7.4;
      } else if (tb === 'sculpt_eve') {
        ribP = 0; adam.rt.visible = true; eve.rt.visible = false; ribMesh.visible = true;
        adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); eve.lp.set(GLADE.x + 0.65, gy, GLADE.z); player = adam; orb.d = orb.td = 7.6;
      } else if (tb === 'bond_explore') {
        bond = 0; adam.rt.visible = eve.rt.visible = true;
        adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); eve.lp.set(GLADE.x + 0.65, gy, GLADE.z); player = adam; orb.d = orb.td = 15.5;
      } else {
        adam.rt.visible = eve.rt.visible = true;
        adam.lp.set(MEADOW.x - 0.8, edenY(MEADOW.x - 0.8, MEADOW.z), MEADOW.z);
        if (rest && rest.pos && rest.chapterId === 0) { eve.lp.set(rest.pos.x, edenY(rest.pos.x, rest.pos.z), rest.pos.z); if (rest.facing) eve.fd.set(rest.facing.x, 0, rest.facing.z).normalize(); }
        else { eve.lp.set(MEADOW.x + 0.6, edenY(MEADOW.x + 0.6, MEADOW.z), MEADOW.z); eve.fd.set(1, 0, -0.35).normalize(); }
        player = eve; orb.d = orb.td = 16.5;
      }
      syncChar(adam, ch.c); syncChar(eve, ch.c);
      orb.q.identity(); orb.up.set(0, 1, 0);
      orb.y = orb.ty = rest && rest.camYaw !== undefined ? rest.camYaw : -0.35;
      orb.p = orb.tp = rest && rest.camPitch !== undefined ? rest.camPitch : 0.36;
      orb.look.copy(player.rt.position).addScaledVector(UP, 1.15);
    } else {
      adam.rt.visible = eve.rt.visible = false; player = eve; player.rt.visible = true; player.md.rotation.set(0, 0, 0); player.md.position.set(0, 0, 0); player.hg.rotation.set(0, 0, 0); player.jy = player.jv = 0;
      const dir = rest && rest.pos && rest.chapterId === chapId ? new THREE.Vector3(rest.pos.x, rest.pos.y, rest.pos.z).normalize() : ch.sDir.clone();
      player.lp.copy(dir).multiplyScalar(ch.getR(dir)); player.up.copy(dir); orb.q.setFromUnitVectors(UP, dir); orb.up.copy(dir);
      if (rest && rest.facing && rest.chapterId === chapId) { const rf = new THREE.Vector3(rest.facing.x, rest.facing.y, rest.facing.z); player.fd.copy(rf).addScaledVector(dir, -dir.dot(rf)).normalize(); }
      else { const toObj = ch.oDir.clone().sub(dir); player.fd.copy(toObj).addScaledVector(dir, -dir.dot(toObj)).normalize(); }
      syncChar(player, ch.c);
      jesus.rt.visible = true; jesus.md.rotation.set(0, 0, 0); jesus.md.position.set(0, 0, 0); jesus.jy = jesus.jv = 0;
      const sv = new THREE.Vector3().crossVectors(dir, player.fd).normalize(), cd = dir.clone().addScaledVector(sv, 0.16).addScaledVector(player.fd, -0.09).normalize();
      jesus.lp.copy(cd).multiplyScalar(ch.getR(cd)); jesus.up.copy(cd); jesus.fd.copy(player.fd); syncChar(jesus, ch.c);
      orb.d = orb.td = 16; orb.y = orb.ty = rest && rest.camYaw !== undefined ? rest.camYaw : 0; orb.p = orb.tp = rest && rest.camPitch !== undefined ? rest.camPitch : 0.44;
      orb.look.copy(player.rt.position).addScaledVector(dir, 1.45);
    }
    approached = false; $('inspect-objective-btn').style.display = 'none'; $('inspect-objective-btn').textContent = ch.lbl; refreshUI();
  }

  function refreshUI() {
    $('continue-btn').style.display = hasSave() ? 'inline-block' : 'none';
    $('mute-toggle-btn').textContent = prefs.muted ? 'MUTED' : 'ON'; $('mute-toggle-btn').classList.toggle('muted', prefs.muted);
    $('volume-slider').value = Math.round(prefs.vol * 100); $('hud-sound-btn').textContent = prefs.muted ? '🔇' : '♫';
    $('settings-progress-label').textContent = save.done ? 'Completed (All 5 Chapters)' : save.prog > 0 ? `Chapter ${save.prog} of 5 Unlocked` : hasSave() ? 'Chapter 0 (Eden Prologue)' : 'New Journey';
    $('hud-chapter-pill').textContent = CHAPTERS[chapId].title;

    const ep = $('eden-prompt-pill'), jz = $('joystick-zone'), ac = $('action-controls'), ib = $('interact-btn');
    if (state === 'playing' && chapId === 0) {
      if (beat === 'sculpt_adam') {
        ep.textContent = `Rub across the Eden clay to sculpt Adam (${Math.round(sculptP * 100)}%)`;
        ep.classList.add('visible'); jz.classList.remove('visible'); ac.classList.remove('visible');
      } else if (beat === 'sculpt_eve') {
        ep.textContent = `Drag from Adam's luminous rib to form Eve (${Math.round(ribP * 100)}%)`;
        ep.classList.add('visible'); jz.classList.remove('visible'); ac.classList.remove('visible');
      } else if (beat === 'bond_explore') {
        const nearM = Math.hypot(adam.lp.x - MEADOW.x, adam.lp.z - MEADOW.z) < 4.2;
        ep.textContent = bond >= 1 ? (nearM ? 'Meadow glade reached — tap Rest Together!' : 'Walk to the sunlit eastern meadow glade to rest') : `Hold hands & explore Eden's flowers together (${Math.round(bond * 100)}%)`;
        ib.textContent = bond >= 1 && nearM ? 'Rest Together' : holdHands ? 'Let Go' : 'Hold Hands';
        ep.classList.add('visible'); jz.classList.add('visible'); ac.classList.add('visible');
      } else if (beat === 'rest_sky') {
        ep.textContent = 'Resting peacefully beneath the sky…';
        ep.classList.add('visible'); jz.classList.remove('visible'); ac.classList.remove('visible');
      } else {
        ep.textContent = beat === 'eve_solo' ? 'Adam sleeps peacefully — guide Eve east toward the dark tree' : (save.done ? 'Tap any pastel planetoid in the sky to replay' : 'Tap an unlocked planetoid or Travel below');
        ib.textContent = 'Interact'; ep.classList.add('visible'); jz.classList.add('visible'); ac.classList.add('visible');
      }
    } else {
      ep.classList.remove('visible');
      if (state === 'playing') { jz.classList.add('visible'); ac.classList.add('visible'); ib.textContent = 'Interact'; }
    }
    $('return-eden-btn').style.display = chapId && save.done ? 'inline-block' : 'none';
    if (!chapId && beat === 'complete' && save.prog >= 1 && !save.done) { $('visit-chapter-btn').style.display = 'inline-block'; $('visit-chapter-btn').textContent = `Travel to Chapter ${save.prog}`; }
    else $('visit-chapter-btn').style.display = 'none';
  }

  /* Camera Sweeps & Story Dialogues */
  const sweep = { act: false, t: 0, dur: 1.5, sp: new THREE.Vector3(), sl: new THREE.Vector3(), su: new THREE.Vector3(), ep: new THREE.Vector3(), el: new THREE.Vector3(), eu: new THREE.Vector3(), cl: new THREE.Vector3(), cu: new THREE.Vector3(), fn: null };
  const behindPose = (p, l, u) => {
    const up = orb.up;
    l.copy(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve') ? new THREE.Vector3(GLADE.x, edenY(GLADE.x, GLADE.z) + 0.9, GLADE.z) : player.rt.position.clone().addScaledVector(up, 1.35));
    u.copy(up);
    const br = new THREE.Vector3(1, 0, 0).applyQuaternion(orb.q), bb = new THREE.Vector3(0, 0, 1).applyQuaternion(orb.q), hd = br.multiplyScalar(Math.sin(orb.y)).addScaledVector(bb, Math.cos(orb.y)).normalize();
    p.copy(l).addScaledVector(hd, Math.cos(orb.p) * orb.d).addScaledVector(up, Math.sin(orb.p) * orb.d);
  };
  const flyTo = (dur, id, rest = null, fn = null) => {
    sweep.act = true; sweep.t = 0; sweep.dur = dur; sweep.sp.copy(camera.position); sweep.su.copy(camera.up);
    sweep.sl.copy(state === 'title' ? new THREE.Vector3(0, 6.4, 0) : orb.look);
    loadChapter(id, rest); behindPose(sweep.ep, sweep.el, sweep.eu); sweep.fn = fn; state = 'transition';
  };

  const addChoice = (txt, tempt, fn) => { const b = document.createElement('button'); b.className = tempt ? 'choice-btn tempt' : 'choice-btn'; b.textContent = txt; b.onclick = fn; $('story-choices').appendChild(b); };
  function openSerpent(step = 0) {
    modalOpen = true; $('story-card').classList.remove('somber'); $('story-default-actions').style.display = 'none'; $('story-choices').style.display = 'flex'; $('story-choices').innerHTML = '';
    if (step === 0) {
      $('story-subtitle').textContent = 'The Eastern Grove'; $('story-title').textContent = 'A Whisper Among the Leaves';
      $('story-body').textContent = 'Coiled along the dark bough above the crimson fruit, the serpent tilts its head toward Eve. “Did God really say, ‘You shall not eat of any tree in the garden’?”'; $('story-scripture').textContent = 'Genesis 3:1';
      addChoice('“We may eat of the trees—only this one God forbade, lest we die.”', false, () => openSerpent(1));
      addChoice('“Why would He forbid a tree so pleasant to the eyes?”', false, () => openSerpent(1));
    } else if (step === 1) {
      $('story-subtitle').textContent = 'The Temptation'; $('story-title').textContent = '“Your Eyes Shall Be Opened”';
      $('story-body').textContent = 'The serpent lowers closer to the glossy crimson fruit. “You will not surely die. For God knows that when you eat of it your eyes will be opened, and you will be like God, knowing good and evil.”'; $('story-scripture').textContent = 'Genesis 3:4–5';
      addChoice('Hesitate and recall His voice in the cool of the day', false, () => openSerpent(2));
      addChoice('Look closely at the crimson fruit hanging within reach', true, () => openSerpent(2));
    } else {
      $('story-subtitle').textContent = 'The Moment of Choice'; $('story-title').textContent = 'Good for Food, Delight to the Eyes';
      $('story-body').textContent = 'Adam is asleep in the meadow. The garden grows breathless and still; the crimson fruit gleams softly in your gaze, desirable to make one wise…'; $('story-scripture').textContent = 'Genesis 3:6';
      addChoice('Take the crimson fruit and eat', true, () => {
        $('story-modal').classList.remove('open'); modalOpen = false;
        if (crimsonFruits.length) crimsonFruits[0].visible = false;
        beat = 'beat4_sorrow'; restT = 0; sfx.thunder();
        adam.md.position.y = adam.md.rotation.x = adam.hg.rotation.x = adam.lL.rotation.x = adam.rL.rotation.x = 0;
        adam.lp.set(GROVE.x - 5.5, edenY(GROVE.x - 5.5, GROVE.z - 8.5), GROVE.z - 8.5); refreshUI();
      });
    }
    $('story-modal').classList.add('open');
  }

  function openProtoevangelium() {
    modalOpen = true; $('story-card').classList.add('somber'); $('story-default-actions').style.display = 'none'; $('story-choices').style.display = 'flex'; $('story-choices').innerHTML = '';
    $('story-subtitle').textContent = 'Genesis 3:15 • The Protoevangelium'; $('story-title').textContent = 'A Promise in the Twilight';
    $('story-body').textContent = 'Standing together in sorrow, Adam and Eve hear His voice echo gently across the twilight sky: “I will put enmity between you and the woman, and between your seed and her seed; He shall bruise your head.” Even beyond the gates of Eden, He will walk with humanity again.';
    $('story-scripture').textContent = 'Catechism of the Catholic Church § 410 — The First Gospel';
    const b = document.createElement('button'); b.className = 'choice-btn somber-btn'; b.textContent = 'Step Into the World • Begin Chapter 1';
    b.onclick = () => {
      $('story-modal').classList.remove('open'); $('story-card').classList.remove('somber'); modalOpen = false;
      if (!save.done && save.prog < 1) save.prog = 1;
      beat = 'complete'; refreshPlanetColors(); sfx.complete(); toast('Chapter 1 Unlocked! Jesus walks beside you now', 3400);
      flyTo(2.0, 1, null, () => { saveNow(true); refreshUI(); });
    };
    $('story-choices').appendChild(b); $('story-modal').classList.add('open');
  }

  function openStory() {
    if (chapId === 0) { if (beat === 'eve_solo' || beat === 'beat4_tempt') { beat = 'beat4_tempt'; openSerpent(0); } else openProtoevangelium(); return; }
    if (modalOpen) return; modalOpen = true;
    $('story-card').classList.remove('somber'); $('story-choices').style.display = 'none'; $('story-default-actions').style.display = 'flex';
    const [sub, ttl, bdy, scr] = CHAPTERS[chapId].st;
    $('story-subtitle').textContent = sub; $('story-title').textContent = ttl; $('story-body').textContent = bdy; $('story-scripture').textContent = scr;
    $('story-advance-btn').textContent = chapId < 5 ? (save.done ? 'Finish Replay' : `Continue to Ch. ${chapId + 1}`) : (save.done ? 'Return to Eden' : 'Complete Journey');
    $('story-modal').classList.add('open');
  }
  const closeStory = () => { modalOpen = false; $('story-modal').classList.remove('open'); $('story-card').classList.remove('somber'); };
  $('close-story-btn').onclick = $('story-stay-btn').onclick = closeStory;
  $('story-modal').onclick = e => { if (e.target === $('story-modal') && beat !== 'beat4_sorrow') closeStory(); };
  $('story-advance-btn').onclick = () => {
    const id = chapId; closeStory(); sfx.complete();
    if (save.done) { toast(`${CHAPTERS[id].name} replayed • Progress saved`, 2800); flyTo(1.8, 0, null, refreshUI); return; }
    if (id < 5) { if (save.prog < id + 1) save.prog = id + 1; refreshPlanetColors(); toast(`${CHAPTERS[id + 1].name} Unlocked`); flyTo(1.9, id + 1, null, () => { saveNow(true); refreshUI(); }); }
    else { save.prog = 5; save.done = true; refreshPlanetColors(); saveNow(true); refreshUI(); toast('Journey Complete! Return to Eden or tap any sky planetoid', 3600); }
  };
  $('inspect-objective-btn').onclick = e => { e.stopPropagation(); openStory(); };
  $('visit-chapter-btn').onclick = e => { e.stopPropagation(); sfx.travel(); flyTo(1.85, clamp(save.prog || 1, 1, 5), null, () => { saveNow(true); refreshUI(); }); };
  $('return-eden-btn').onclick = e => { e.stopPropagation(); sfx.travel(); flyTo(1.85, 0, null, () => { saveNow(true); refreshUI(); }); };

  $('jump-btn').onclick = e => {
    e.stopPropagation();
    if (state === 'playing' && !modalOpen && player.jy <= 0.02) { player.jv = 6.6; }
  };
  $('interact-btn').onclick = e => {
    e.stopPropagation();
    if (state !== 'playing' || modalOpen) return;
    if (chapId === 0 && beat === 'bond_explore') {
      const nearM = Math.hypot(adam.lp.x - MEADOW.x, adam.lp.z - MEADOW.z) < 4.2;
      if (bond >= 1 && nearM) { beat = 'rest_sky'; restT = 0; holdHands = false; bondGlow.intensity = 0; refreshUI(); toast('Gazing up at the canopy together…', 2500); return; }
      const d = adam.lp.distanceTo(eve.lp);
      if (!holdHands && d > 4.2) { eve.lp.copy(adam.lp).add(new THREE.Vector3(0.9, 0, 0.2)); eve.lp.y = edenY(eve.lp.x, eve.lp.z); }
      holdHands = !holdHands; refreshUI(); toast(holdHands ? 'Holding hands with Eve' : 'Walked apart', 1400);
    } else if ($('inspect-objective-btn').style.display !== 'none') openStory();
  };

  /* Genesis Spark Launch, Title Screen & Settings */
  const tPos = new THREE.Vector3(), tLook = new THREE.Vector3(0, 6.4, 0), tProj = new THREE.Vector3(), tAnchor = new THREE.Vector3(0, 7.6, 0);
  const alignTitle = () => {
    camera.updateMatrixWorld(); tProj.copy(tAnchor).project(camera);
    $('title-anchor').style.left = `${(tProj.x * 0.5 + 0.5) * innerWidth}px`;
    $('title-anchor').style.top = `${clamp((-tProj.y * 0.5 + 0.5) * innerHeight, innerHeight * 0.34, innerHeight * 0.52)}px`;
  };
  loadChapter(0); adam.rt.visible = eve.rt.visible = clayMound.visible = ribMesh.visible = false;
  const asp0 = innerWidth / Math.max(1, innerHeight); tPos.set(-3.5, 9.2, asp0 < 0.72 ? 43 : asp0 < 1 ? 37 : 31);
  camera.position.copy(tPos); camera.lookAt(tLook); alignTitle(); refreshUI();

  /* Start in total darkness (#genesis-overlay) then burst spark & pop Eden + Tree of Life into existence */
  $('title-screen').classList.add('hidden');
  $('genesis-overlay').classList.add('active');
  $('genesis-spark').style.background = 'radial-gradient(circle,#fff 0%,#ffd166 30%,#ff85a1 60%,rgba(56,207,255,0) 80%)';
  edenGroup.scale.setScalar(0.01); tolGroup.scale.setScalar(0.01);

  const enterGame = (id, rest) => {
    if (tokGroup) tokGroup.visible = true;
    sfx.start(); $('title-screen').classList.add('hidden');
    flyTo(1.55, id, rest, () => { $('hud-top').classList.add('visible'); $('chapter-action-bar').classList.add('visible'); saveNow(true); refreshUI(); });
  };
  $('start-btn').onclick = e => {
    e.stopPropagation(); if (state !== 'title') return;
    save.prog = 0; save.done = false; beat = 'sculpt_adam';
    crimsonFruits.forEach(f => (f.visible = true)); if (serpent) serpent.userData.u = 0; enterGame(0, null);
  };
  $('continue-btn').onclick = e => {
    e.stopPropagation(); if (state !== 'title') return;
    const s = readSave(); enterGame(s && Number.isFinite(s.chapterId) ? s.chapterId : save.chap, s);
  };
  const toggleSet = open => { if (open) refreshUI(); $('settings-modal').classList.toggle('open', open); };
  $('title-settings-btn').onclick = $('hud-sound-btn').onclick = e => { e.stopPropagation(); toggleSet(true); };
  $('close-settings-btn').onclick = () => toggleSet(false);
  $('settings-modal').onclick = e => { if (e.target === $('settings-modal')) toggleSet(false); };
  $('mute-toggle-btn').onclick = () => { prefs.muted = !prefs.muted; localStorage.setItem(K_MUTE, String(prefs.muted)); sfx.gain(); refreshUI(); };
  $('volume-slider').oninput = e => { prefs.vol = clamp(+e.target.value / 100, 0, 1); if (prefs.vol > 0 && prefs.muted) { prefs.muted = false; localStorage.setItem(K_MUTE, 'false'); } localStorage.setItem(K_VOL, String(prefs.vol)); sfx.gain(); refreshUI(); };
  $('reset-progress-btn').onclick = () => {
    [K_PROG, K_DONE, K_SAVE].forEach(k => localStorage.removeItem(k));
    save.prog = 0; save.done = false; save.chap = 0; save.beat = 'sculpt_adam';
    crimsonFruits.forEach(f => (f.visible = true)); if (serpent) serpent.userData.u = 0;
    if (state === 'playing') flyTo(1.6, 0, null, refreshUI); else { loadChapter(0); adam.rt.visible = eve.rt.visible = clayMound.visible = ribMesh.visible = false; refreshUI(); }
    toast('Story progress reset');
  };

  /* Multi-Touch Joystick (Walk + Outer-Rim Run), Orbit, Pinch-to-Zoom & Sculpt Drag */
  const inp = { jx: 0, jy: 0, run: false, jid: null, jm: false, cam: new Map(), pinch: 0, om: false, lx: 0, ly: 0, tx: 0, ty: 0, tt: 0, mv: false, keys: {} };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const joyOn = () => state === 'playing' && !(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve' || beat === 'rest_sky' || beat === 'beat4_sorrow'));
  const inJoy = (x, y) => { if (!joyOn()) return false; const r = $('joystick-zone').getBoundingClientRect(); return x >= r.left - 28 && x <= r.right + 28 && y >= r.top - 28 && y <= r.bottom + 28; };
  const isUI = t => Boolean(t && t.closest && t.closest('button, input, .modal-backdrop, #chapter-action-bar, #hud-top, #action-controls'));
  const setJoy = (x, y) => {
    const r = $('joystick-base').getBoundingClientRect(); let dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), d = Math.hypot(dx, dy);
    if (d > 42) { dx = (dx / d) * 42; dy = (dy / d) * 42; }
    inp.run = d > 31; $('joystick-base').classList.toggle('running', inp.run);
    $('joystick-knob').style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`; inp.jx = dx / 42; inp.jy = dy / 42;
  };
  const rstJoy = () => { inp.jid = null; inp.jm = inp.run = false; inp.jx = inp.jy = 0; $('joystick-base').classList.remove('active', 'running'); $('joystick-knob').style.transform = 'translate3d(0,0,0)'; };

  function handleSculptDrag(dx, dy) {
    const dist = Math.hypot(dx, dy); if (dist < 1) return false;
    if (chapId === 0 && beat === 'sculpt_adam') {
      sculptP = Math.min(1, sculptP + dist / 420);
      adam.rt.visible = true; const s = 0.25 + 0.75 * sculptP; adam.rt.scale.set(0.75 + 0.25 * sculptP, s, 0.75 + 0.25 * sculptP);
      clayMound.scale.set(1.25 * (1 - sculptP * 0.75), 0.58 * (1 - sculptP * 0.8), 1.15 * (1 - sculptP * 0.75));
      if (Math.random() < 0.45) { burstAt(clayMound.position.x, clayMound.position.y + 0.4, clayMound.position.z, 2, 0x9c4d35, 1.4, 8.5); sfx.rub(); }
      if (sculptP >= 1) { clayMound.visible = false; adam.rt.scale.set(1, 1, 1); sfx.awaken(); beat = 'sculpt_eve'; ribMesh.visible = true; orb.td = 7.6; saveNow(); }
      refreshUI(); return true;
    }
    if (chapId === 0 && beat === 'sculpt_eve') {
      ribP = Math.min(1, ribP + dist / 340);
      if (ribP > 0.15) { eve.rt.visible = true; eve.rt.scale.set(0.7 + 0.3 * ribP, 0.2 + 0.8 * ribP, 0.7 + 0.3 * ribP); }
      if (Math.random() < 0.4) { burstAt(ribMesh.position.x, ribMesh.position.y, ribMesh.position.z, 2, 0xffdf8e, 1.0, 4.0); sfx.rub(); }
      if (ribP >= 1) { ribMesh.visible = false; eve.rt.scale.set(1, 1, 1); sfx.awaken(); beat = 'bond_explore'; orb.td = 15.5; saveNow(); toast('Hold hands & explore Eden together!', 3000); }
      refreshUI(); return true;
    }
    return false;
  }

  const tapSky = (cx, cy) => {
    if (state !== 'playing' || modalOpen || chapId !== 0) return;
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(skyHits, false); if (!h.length) return;
    const id = h[0].object.userData.cid; if (!id) return;
    if (!save.done && id > save.prog) { toast(save.prog === 0 ? 'Complete the Eden Prologue first' : `Complete Ch. ${save.prog} to unlock ${CHAPTERS[id].name}`); return; }
    sfx.travel(); flyTo(1.85, id, null, () => { saveNow(true); refreshUI(); });
  };

  const pinchDist = () => { const pts = Array.from(inp.cam.values()); return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y); };
  addEventListener('touchstart', e => {
    if (isUI(e.target) || modalOpen || $('settings-modal').classList.contains('open')) return;
    e.preventDefault(); if (state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (inJoy(t.clientX, t.clientY) && inp.jid === null) { inp.jid = t.identifier; $('joystick-base').classList.add('active'); setJoy(t.clientX, t.clientY); }
      else { inp.cam.set(t.identifier, { x: t.clientX, y: t.clientY }); if (inp.cam.size === 1) { inp.tx = t.clientX; inp.ty = t.clientY; inp.tt = performance.now(); inp.mv = false; } else if (inp.cam.size === 2) inp.pinch = pinchDist(); }
    }
  }, { passive: false });
  addEventListener('touchmove', e => {
    if (modalOpen || $('settings-modal').classList.contains('open')) return;
    e.preventDefault(); if (state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (t.identifier === inp.jid) setJoy(t.clientX, t.clientY);
      else if (inp.cam.has(t.identifier)) {
        const prev = inp.cam.get(t.identifier), dx = t.clientX - prev.x, dy = t.clientY - prev.y;
        prev.x = t.clientX; prev.y = t.clientY;
        if (inp.cam.size === 1) {
          if (Math.hypot(t.clientX - inp.tx, t.clientY - inp.ty) > 12) inp.mv = true;
          if (!handleSculptDrag(dx, dy)) { orb.ty -= dx * 0.0068; orb.tp = clamp(orb.tp + dy * 0.0055, 0.14, 1.08); }
        } else if (inp.cam.size === 2) {
          const nd = pinchDist(); orb.td = clamp(orb.td - (nd - inp.pinch) * 0.045, 5.5, 38); inp.pinch = nd; inp.mv = true;
        }
      }
    }
  }, { passive: false });
  const touchEnd = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === inp.jid) rstJoy();
      else if (inp.cam.has(t.identifier)) {
        if (inp.cam.size === 1 && !inp.mv && performance.now() - inp.tt < 360) tapSky(t.clientX, t.clientY);
        inp.cam.delete(t.identifier); if (inp.cam.size === 2) inp.pinch = pinchDist();
      }
    }
  };
  addEventListener('touchend', touchEnd, { passive: false }); addEventListener('touchcancel', touchEnd, { passive: false });
  addEventListener('mousedown', e => {
    if (state !== 'playing' || isUI(e.target) || modalOpen || $('settings-modal').classList.contains('open')) return;
    if (inJoy(e.clientX, e.clientY)) { inp.jm = true; $('joystick-base').classList.add('active'); setJoy(e.clientX, e.clientY); }
    else { inp.om = true; inp.lx = inp.tx = e.clientX; inp.ly = inp.ty = e.clientY; inp.tt = performance.now(); inp.mv = false; }
  });
  addEventListener('mousemove', e => {
    if (state !== 'playing') return;
    if (inp.jm) setJoy(e.clientX, e.clientY);
    else if (inp.om) { const dx = e.clientX - inp.lx, dy = e.clientY - inp.ly; inp.lx = e.clientX; inp.ly = e.clientY; if (Math.hypot(e.clientX - inp.tx, e.clientY - inp.ty) > 10) inp.mv = true; if (!handleSculptDrag(dx, dy)) { orb.ty -= dx * 0.006; orb.tp = clamp(orb.tp + dy * 0.005, 0.14, 1.08); } }
  });
  addEventListener('mouseup', e => { if (inp.jm) rstJoy(); if (inp.om && !inp.mv && performance.now() - inp.tt < 360) tapSky(e.clientX, e.clientY); inp.om = false; });
  addEventListener('wheel', e => { if (state === 'playing') orb.td = clamp(orb.td + e.deltaY * 0.015, 5.5, 38); }, { passive: true });
  addEventListener('keydown', e => { inp.keys[e.code] = true; if (e.code === 'Space' && state === 'playing' && !modalOpen && player.jy <= 0.02) player.jv = 6.6; });
  addEventListener('keyup', e => { inp.keys[e.code] = false; });
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight); });

  /* Gameplay & Physics Loop */
  const clock = new THREE.Clock(), vF = new THREE.Vector3(), vR = new THREE.Vector3(), vM = new THREE.Vector3(), dQ = new THREE.Quaternion(), pUp = new THREE.Vector3(), vP = new THREE.Vector3(), vL = new THREE.Vector3(), vU = new THREE.Vector3();
  let saveT = 0;

  const walkAnim = (c, dt, sr, el) => {
    if (c.jy > 0.05) { c.lL.rotation.x = -0.35; c.rL.rotation.x = 0.25; c.lA.rotation.x = c.rA.rotation.x = -0.45; return; }
    if (sr > 0.02) {
      c.wp += dt * (7.2 + sr * 5.2); const sw = Math.sin(c.wp) * Math.min(0.85, 0.65 * sr);
      c.lL.rotation.x = sw; c.rL.rotation.x = -sw; c.lA.rotation.x = -sw * 0.85; c.rA.rotation.x = sw * 0.85;
      c.md.position.y = Math.abs(Math.sin(c.wp)) * 0.09 * sr; c.skt.rotation.z = Math.sin(c.wp) * 0.05 * sr;
    } else {
      const s = 1 - Math.min(1, dt * 10); c.lL.rotation.x *= s; c.rL.rotation.x *= s; c.lA.rotation.x *= s; c.rA.rotation.x *= s; c.skt.rotation.z *= s;
      c.md.position.y = Math.sin(el * 2.2) * 0.025;
    }
  };
  const stepJump = (c, dt) => {
    if (c.jy > 0 || c.jv !== 0) {
      c.jy += c.jv * dt; c.jv -= 18.5 * dt;
      if (c.jy <= 0) { c.jy = 0; c.jv = 0; if (chapId === 0 && Math.hypot(c.lp.x, c.lp.z) > 1.9 && streamDist(c.lp.x, c.lp.z) < 1.45) splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); }
    }
  };
  const checkSplash = (c, dt, mv) => {
    if (c.sc > 0) c.sc -= dt;
    if (!mv || !c.rt.visible || c.sc > 0 || c.jy > 0.25) return;
    if (chapId === 0 && Math.hypot(c.lp.x, c.lp.z) > 1.9 && streamDist(c.lp.x, c.lp.z) < 1.32) { c.sc = 0.26; splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); }
    else if (chapId === 3 && c.lp.distanceTo(CHAPTERS[3].obj) < 2.2) { c.sc = 0.3; splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); }
  };

  function updateEdenChapter(dt, el) {
    if (chapId !== 0 || state !== 'playing') return;
    if (beat === 'sculpt_eve' && ribMesh.visible) {
      const sp = adam.rt.position.clone().add(new THREE.Vector3(0.32, 0.98, 0.12)), ep = new THREE.Vector3(GLADE.x + 0.65, edenY(GLADE.x + 0.65, GLADE.z) + 0.45, GLADE.z);
      ribMesh.position.lerpVectors(sp, ep, ribP); ribMesh.position.y += Math.sin(ribP * Math.PI) * 0.9; ribMesh.rotation.y = el * 1.4;
    }
    if (beat === 'bond_explore') {
      const sd = new THREE.Vector3(-adam.fd.z, 0, adam.fd.x), tgt = adam.lp.clone().addScaledVector(sd, holdHands ? 0.72 : 1.45).addScaledVector(adam.fd, holdHands ? 0 : -0.75);
      const dx = tgt.x - eve.lp.x, dz = tgt.z - eve.lp.z, dist = Math.hypot(dx, dz);
      if (dist > 0.22) {
        const sp = holdHands ? 9.0 : 5.2; eve.lp.x += (dx / dist) * Math.min(dist, sp * dt); eve.lp.z += (dz / dist) * Math.min(dist, sp * dt);
        eve.lp.y = edenY(eve.lp.x, eve.lp.z); eve.fd.lerp(holdHands ? adam.fd : new THREE.Vector3(dx / dist, 0, dz / dist), Math.min(1, dt * 8)).normalize();
        walkAnim(eve, dt, Math.min(1.25, dist * 0.7), el); checkSplash(eve, dt, true);
      } else { eve.fd.lerp(adam.fd, Math.min(1, dt * 6)).normalize(); walkAnim(eve, dt, 0, el); }
      if (holdHands && dist < 1.2) { adam.rA.rotation.set(-0.34, 0, -0.28); eve.lA.rotation.set(-0.34, 0, 0.28); }
      else { adam.rA.rotation.z = eve.lA.rotation.z = 0; }
      eve.jy = adam.jy * (holdHands ? 0.9 : 0); syncChar(eve, CHAPTERS[0].c);

      /* Warm golden trust/joy glow between them as they explore trees & flowers */
      if (holdHands && bond < 1) {
        bond = Math.min(1, bond + dt * 0.045);
        bondSpots.forEach(bs => { if (!bs.done && Math.hypot(adam.lp.x - bs.x, adam.lp.z - bs.z) < 3.2) { bs.done = true; bond = Math.min(1, bond + 0.28); burstAt((adam.rt.position.x + eve.rt.position.x) * 0.5, adam.rt.position.y + 1.1, (adam.rt.position.z + eve.rt.position.z) * 0.5, 6, 0xffd166, 1.3, 3.0); sfx.awaken(); refreshUI(); } });
        if (bond >= 1) { toast('Joy & trust full! Head to the eastern meadow glade to rest', 3200); refreshUI(); }
      }
      bondGlow.position.lerpVectors(adam.rt.position, eve.rt.position, 0.5).y += 1.0;
      bondGlow.intensity = holdHands ? 0.65 + bond * 0.85 : bond * 0.25;
      if (Math.random() < 0.08 && bondGlow.intensity > 0.4) burstAt(bondGlow.position.x, bondGlow.position.y, bondGlow.position.z, 1, 0xffd670, 0.6, 1.2);
    }
    if (beat === 'rest_sky') {
      restT += dt;
      [adam, eve].forEach(c => { c.md.position.y = -0.26; c.md.rotation.x = -0.38; c.lL.rotation.x = -1.05; c.rL.rotation.x = -0.95; c.hg.rotation.x = -0.32; });
      if (restT >= 3.8) {
        eve.md.position.y = eve.md.rotation.x = eve.hg.rotation.x = eve.lL.rotation.x = eve.rL.rotation.x = 0;
        beat = 'eve_solo'; player = eve; refreshUI(); saveNow(); toast('Adam sleeps peacefully — guide Eve east', 3000);
      }
    }
    if (beat === 'eve_solo' || beat === 'beat4_tempt') {
      adam.md.position.y = -0.32 + Math.sin(el * 1.4) * 0.02; adam.md.rotation.x = -0.45; adam.hg.rotation.x = 0.15;
      rustleCD -= dt; const de = Math.hypot(eve.lp.x - GROVE.x, eve.lp.z - GROVE.z);
      if (beat === 'eve_solo' && de < 11.5 && rustleCD <= 0) { rustleCD = 4.2 + Math.random() * 2.5; sfx.rustle(); }
      if (serpent) { const tu = de < 7 ? 1 : 0; serpent.userData.u += (tu - serpent.userData.u) * Math.min(1, dt * 2.2); const u = serpent.userData.u; serpent.scale.setScalar(0.7 + 0.35 * u); serpent.position.set(0.3 - 0.3 * u, 1.6 - 1.55 * u, 0); serpent.userData.tg.scale.z = 0.6 + 0.5 * Math.sin(el * 8); }
    }
    if (beat === 'beat4_sorrow') {
      restT += dt; const m = Math.min(1, restT / 2.2);
      skyU.topColor.value.copy(skyTgt.top).lerp(new THREE.Color(0x282147), m); skyU.midColor.value.copy(skyTgt.mid).lerp(new THREE.Color(0x4b3b6b), m);
      skyU.horizonColor.value.copy(skyTgt.horizon).lerp(new THREE.Color(0x7c506b), m); scene.fog.color.copy(skyTgt.fog).lerp(new THREE.Color(0x48385c), m);
      sun.intensity = 1.38 - 0.72 * m; hemi.intensity = 0.92 - 0.32 * m;
      const dx = eve.lp.x - 1.1 - adam.lp.x, dz = eve.lp.z - 0.4 - adam.lp.z, d = Math.hypot(dx, dz);
      if (d > 0.35) { adam.lp.x += (dx / d) * 4.2 * dt; adam.lp.z += (dz / d) * 4.2 * dt; adam.lp.y = edenY(adam.lp.x, adam.lp.z); adam.fd.set(dx / d, 0, dz / d); walkAnim(adam, dt, 0.85, el); }
      else { walkAnim(adam, dt, 0, el); adam.hg.rotation.x = eve.hg.rotation.x = 0.36; }
      syncChar(adam, CHAPTERS[0].c); if (restT >= 3.2 && !modalOpen) openProtoevangelium();
    }
  }

  function updatePlayer(dt, el) {
    const ch = CHAPTERS[chapId], pc = player;
    stepJump(pc, dt);
    if (state === 'playing' && !modalOpen && joyOn()) {
      let mx = inp.jx, my = inp.jy;
      if (inp.keys.KeyW || inp.keys.ArrowUp) my -= 1; if (inp.keys.KeyS || inp.keys.ArrowDown) my += 1;
      if (inp.keys.KeyA || inp.keys.ArrowLeft) mx -= 1; if (inp.keys.KeyD || inp.keys.ArrowRight) mx += 1;
      const mg = Math.hypot(mx, my); if (mg > 1) { mx /= mg; my /= mg; }
      const sm = mg > 0.08 ? Math.min(1, mg) : 0, runMul = inp.run || inp.keys.ShiftLeft ? 1.48 : 1;
      if (sm > 0) {
        vF.subVectors(pc.rt.position, camera.position); vF.addScaledVector(pc.up, -vF.dot(pc.up));
        if (vF.lengthSq() < 1e-4) vF.set(0, 0, -1).applyQuaternion(orb.q); else vF.normalize();
        vR.crossVectors(vF, pc.up).normalize(); vM.copy(vR).multiplyScalar(mx).addScaledVector(vF, -my); if (vM.lengthSq() > 1e-4) vM.normalize();
        const sd = (ch.p ? 4.8 : 6.2) * sm * runMul * dt;
        if (!ch.p) {
          let nx = pc.lp.x + vM.x * sd, nz = pc.lp.z + vM.z * sd, cd = Math.hypot(nx, nz), dxK = nx - GROVE.x, dzK = nz - GROVE.z, dK = Math.hypot(dxK, dzK);
          if (cd < 3.25 && cd > 1e-3) { nx = (nx / cd) * 3.25; nz = (nz / cd) * 3.25; }
          if (dK < 1.75 && dK > 1e-3) { nx = GROVE.x + (dxK / dK) * 1.75; nz = GROVE.z + (dzK / dK) * 1.75; }
          const mr = edenR(Math.atan2(nz, nx)) - 1.35, r = Math.hypot(nx, nz); if (r > mr) { nx = (nx / r) * mr; nz = (nz / r) * mr; }
          pc.lp.x = nx; pc.lp.z = nz; pc.lp.y += (edenY(nx, nz) - pc.lp.y) * Math.min(1, dt * 16); pc.fd.lerp(vM, Math.min(1, dt * 11)).normalize();
        } else {
          pUp.copy(pc.up); pc.lp.addScaledVector(vM, sd); const nd = pc.lp.clone().normalize();
          pc.lp.copy(nd).multiplyScalar(ch.getR(nd)); pc.up.copy(nd); dQ.setFromUnitVectors(pUp, nd); orb.q.premultiply(dQ);
          pc.fd.applyQuaternion(dQ).lerp(vM, Math.min(1, dt * 11)); pc.fd.addScaledVector(nd, -pc.fd.dot(nd)).normalize();
        }
        walkAnim(pc, dt, sm * runMul, el); checkSplash(pc, dt, true);
      } else walkAnim(pc, dt, 0, el);
      syncChar(pc, ch.c);
    } else if (state === 'playing' && chapId !== 0) { walkAnim(pc, dt, 0, el); syncChar(pc, ch.c); }

    if (ch.p && jesus.rt.visible) {
      const sv = vR.crossVectors(pc.up, pc.fd).normalize(), dd = vF.copy(pc.up).addScaledVector(sv, 0.17).addScaledVector(pc.fd, -0.09).normalize(), df = vM.subVectors(dd, jesus.up), dl = df.length();
      if (dl > 0.025) {
        pUp.copy(jesus.up); const nd = jesus.up.clone().addScaledVector(df, Math.min(1, dt * 4)).normalize();
        jesus.lp.copy(nd).multiplyScalar(ch.getR(nd)); jesus.up.copy(nd); dQ.setFromUnitVectors(pUp, nd);
        jesus.fd.applyQuaternion(dQ).lerp(pc.fd, Math.min(1, dt * 6)); jesus.fd.addScaledVector(nd, -jesus.fd.dot(nd)).normalize();
        walkAnim(jesus, dt, Math.min(1, dl * 5), el); checkSplash(jesus, dt, dl > 0.04);
      } else { jesus.fd.lerp(pc.fd, Math.min(1, dt * 5)).addScaledVector(jesus.up, -jesus.fd.dot(jesus.up)).normalize(); walkAnim(jesus, dt, 0, el); }
      syncChar(jesus, ch.c);
    }

    if (state === 'playing') {
      const ok = chapId !== 0 || beat === 'eve_solo' || beat === 'complete';
      const dist = !ch.p ? Math.hypot(pc.lp.x - ch.obj.x, pc.lp.z - ch.obj.z) : pc.lp.distanceTo(ch.obj);
      if (ok && dist <= ch.td) { $('inspect-objective-btn').style.display = 'inline-block'; if (!approached && (chapId !== 0 || beat === 'eve_solo')) { approached = true; openStory(); } }
      else { $('inspect-objective-btn').style.display = 'none'; if (dist > ch.td + 1.6) approached = false; }
      if (chapId === 0 && beat === 'bond_explore' && bond >= 1) refreshUI();
      if ((saveT += dt) >= 1.5) { saveT = 0; saveNow(); }
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05), el = clock.elapsedTime;
    waterU.value = el;

    if (state === 'genesis') {
      genT += dt;
      if (genT > 0.35) $('genesis-spark').classList.add('burst');
      const k = smooth(0.35, 1.55, genT), sc = k < 1 ? k + Math.sin(k * Math.PI) * 0.08 : 1;
      edenGroup.scale.setScalar(Math.max(0.01, sc)); tolGroup.scale.setScalar(Math.max(0.01, smooth(0.55, 1.75, genT)));
      if (genT > 1.35) $('genesis-overlay').classList.remove('active');
      if (genT > 1.75) { state = 'title'; $('title-screen').classList.remove('hidden'); }
    }

    updateEdenChapter(dt, el); updatePlayer(dt, el);

    if (leavesGrp.visible) leaves.forEach(l => {
      const u = l.userData; u.y -= u.fy * dt; u.r += u.dr * dt; u.a += (u.sw + Math.sin(el * 1.4 + u.ph) * 0.14) * dt;
      const sw = Math.sin(el * 2.1 + u.ph) * 0.35; l.position.set(Math.cos(u.a) * u.r + sw, u.y, Math.sin(u.a) * u.r - sw * 0.6);
      l.rotation.set(el * 1.6 + u.ph, el * 1.2 + u.ph, Math.sin(el * 2 + u.ph) * 0.65); if (u.y < -2 || u.r > 28.5) resetLeaf(l, false);
    });
    particles.forEach(s => { if (!s.act) return; if ((s.t += dt) >= s.max) { s.act = s.o.visible = false; return; } s.vy -= s.g * dt; s.o.position.x += s.vx * dt; s.o.position.y += s.vy * dt; s.o.position.z += s.vz * dt; s.m.opacity = 0.92 * (1 - s.t / s.max); });
    ripples.forEach(r => { if (!r.act) return; if ((r.t += dt) >= r.max) { r.act = r.o.visible = false; return; } const k = r.t / r.max; r.o.scale.setScalar(1 + k * 2.6); r.m.opacity = 0.8 * (1 - k); });

    wfMeshes.forEach(w => { const p = w.geometry.attributes.position, b = w.userData.base, od = w.userData.od; for (let k = 0; k < p.count; k++) { const v = b[k * 5 + 3], wv = Math.sin(v * 14 - el * 8.5 + b[k * 5 + 4] * 5) * 0.16 * v; p.setXYZ(k, b[k * 5] + od.x * wv, b[k * 5 + 1], b[k * 5 + 2] + od.z * wv); } p.needsUpdate = true; });
    foamDrops.forEach(f => { const u = f.userData, t = el * u.sp + u.ph, b = Math.sin(t); f.position.set(u.bp.x + u.od.x * Math.cos(t * 0.85) * 0.18, u.bp.y + b * (u.rim ? 0.16 : 0.28), u.bp.z + u.od.z * Math.cos(t * 0.85) * 0.18); f.scale.copy(u.bs).multiplyScalar(1 + b * 0.16); f.rotation.y += dt * 0.6; });
    for (let id = 1; id <= 5; id++) planetGrps[id].position.y = chapId === id && state !== 'title' && state !== 'genesis' ? planetGrps[id].userData.by : planetGrps[id].userData.by + Math.sin(el * 0.6 + planetGrps[id].userData.ph) * 0.55;
    clouds.forEach(c => { const u = c.userData; u.a += u.spd * 0.015 * dt; c.position.set(Math.cos(u.a) * u.d, u.y + Math.sin(el * 0.4 + u.ph) * 0.45, Math.sin(u.a) * u.d); });

    if (state === 'genesis' || state === 'title') {
      const a = innerWidth / Math.max(1, innerHeight); tPos.set(-3.5, 9.2, a < 0.72 ? 43 : a < 1 ? 37 : 31);
      camera.up.set(0, 1, 0); camera.position.set(tPos.x + Math.sin(el * 0.22) * 1.2, tPos.y + Math.sin(el * 0.31) * 0.35, tPos.z); camera.lookAt(tLook); alignTitle();
    } else if (state === 'transition' && sweep.act) {
      sweep.t = Math.min(1, sweep.t + dt / sweep.dur); const t = sweep.t, k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(sweep.sp, sweep.ep, k); if (chapId) camera.position.y += Math.sin(k * Math.PI) * 8.5;
      sweep.cl.lerpVectors(sweep.sl, sweep.el, k); sweep.cu.lerpVectors(sweep.su, sweep.eu, k).normalize(); camera.up.copy(sweep.cu); camera.lookAt(sweep.cl);
      if (sweep.t >= 1) { sweep.act = false; state = 'playing'; if (sweep.fn) { const fn = sweep.fn; sweep.fn = null; fn(); } }
    } else {
      const sm = Math.min(1, dt * 11); orb.y += (orb.ty - orb.y) * sm; orb.p += (orb.tp - orb.p) * sm; orb.d += (orb.td - orb.d) * sm; orb.up.lerp(player.up, Math.min(1, dt * 8)).normalize();
      vL.copy(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve') ? vP.set(GLADE.x, edenY(GLADE.x, GLADE.z) + 0.9, GLADE.z) : player.rt.position.clone().addScaledVector(orb.up, 1.35));
      orb.look.lerp(vL, Math.min(1, dt * 10)); behindPose(vP, vL, vU); camera.up.copy(orb.up); camera.position.copy(vP); camera.lookAt(orb.look);
    }
    renderer.render(scene, camera);
  }
  animate();
})();
