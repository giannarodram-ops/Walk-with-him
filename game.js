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

  document.body.style.background = '#17142e';
  const hintEl = $('control-hint'), meterEl = $('action-meter'), meterFill = $('action-meter-fill');
  const setHint = txt => { if (!hintEl) return; if (txt) { hintEl.textContent = txt; hintEl.classList.add('visible'); } else hintEl.classList.remove('visible'); };
  const setMeter = (show, pct = 0, col = '#ffd166') => {
    if (!meterEl || !meterFill) return;
    meterEl.classList.toggle('visible', show);
    meterFill.style.width = `${clamp(pct * 100, 0, 100).toFixed(1)}%`;
    meterFill.style.background = col;
  };

  /* Web Audio: Ambient Synth, Gentle Water Ripple (gain 0.04), Uncanny Swell & Thunder */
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
      o.type = tp; o.frequency.value = f; h.type = 'sine'; h.frequency.value = f * 2; hg.gain.value = 0.14;
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + 0.03); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      o.connect(g); h.connect(hg); hg.connect(g); g.connect(master); ds.gain.value = 0.4; g.connect(ds); ds.connect(del);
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
    const fNoise = (tp, f0, f1, pk, dur, loop = false) => {
      boot(); if (!ctx || !noise || prefs.muted || (!loop && ctx.state !== 'running')) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = loop; fl.type = tp; fl.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.9);
      g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(pk, t + 0.04); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      s.connect(fl); fl.connect(g); g.connect(master); s.start(t, loop ? 0 : Math.random() * 0.4, loop ? undefined : dur + 0.05); if (loop) s.stop(t + dur + 0.1);
    };
    return {
      start: () => { startAmb(); [523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => tone(f, 0.12, 2.4), i * 140)); },
      awaken: () => [392, 523.25, 659.25].forEach((f, i) => setTimeout(() => tone(f, 0.11, 2.2, i ? 'sine' : 'triangle'), i * 160)),
      complete: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => tone(f, 0.12, 2.1), i * 120)),
      travel: () => { tone(587.33, 0.1, 1.5); setTimeout(() => tone(880, 0.09, 1.8), 110); },
      splash: () => {
        boot(); if (!ctx || prefs.muted || ctx.state !== 'running') return;
        const t = ctx.currentTime, o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), f0 = 380 + Math.random() * 140;
        o.type = 'sine'; fl.type = 'lowpass'; fl.frequency.value = 1100;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t + 0.08); o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.2);
        g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(0.04, t + 0.02); g.gain.exponentialRampToValueAtTime(1e-4, t + 0.22);
        o.connect(fl); fl.connect(g); g.connect(master); o.start(t); o.stop(t + 0.23);
      },
      uncannySwell: () => [110, 164.81, 220, 277.18].forEach((f, i) => tone(f, 0.075, 1.8, i < 2 ? 'triangle' : 'sine')),
      rub: () => tone(210 + Math.random() * 70, 0.03, 0.14, 'triangle'),
      rustle: () => fNoise('bandpass', 2200, 1700, 0.024, 0.85),
      thunder: () => fNoise('lowpass', 140, 50, 0.3, 2.8, true),
      gain: () => { if (ctx && master) master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.vol, ctx.currentTime, 0.06); }
    };
  })();

  /* Renderer, Cosmic Sky, Twinkling Stars, Nebulae & Rich Pastel Lighting */
  const canvas = $('game-canvas');
  canvas.style.width = '100vw'; canvas.style.height = '100vh';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x281f47, 0.0024);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 450);
  const skyU = { topColor: { value: new THREE.Color(0x17142e) }, midColor: { value: new THREE.Color(0x2b224c) }, horizonColor: { value: new THREE.Color(0x433563) }, bottomColor: { value: new THREE.Color(0x131026) } };
  const skyTgt = { top: new THREE.Color(0x17142e), mid: new THREE.Color(0x2b224c), horizon: new THREE.Color(0x433563), bottom: new THREE.Color(0x131026), fog: new THREE.Color(0x281f47) };
  scene.add(new THREE.Mesh(new THREE.SphereBufferGeometry(260, 26, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform vec3 topColor,midColor,horizonColor,bottomColor;varying vec3 vW;void main(){float h=normalize(vW).y;gl_FragColor=vec4(h>0.?mix(mix(horizonColor,midColor,smoothstep(0.,.35,h)),topColor,smoothstep(.3,.95,h)):mix(horizonColor,bottomColor,smoothstep(0.,-.55,h)),1.);}'
  })));

  const starGeo = new THREE.BufferGeometry(), starN = 650, starPos = new Float32Array(starN * 3), starCol = new Float32Array(starN * 3);
  for (let i = 0, sPal = [0xffffff, 0xffe4b8, 0xc2d8ff, 0xffc2dd]; i < starN; i++) {
    const th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1), r = 185 + Math.random() * 55, c = new THREE.Color(sPal[i % 4]);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th); starPos[i * 3 + 1] = r * Math.cos(ph); starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    starCol[i * 3] = c.r; starCol[i * 3 + 1] = c.g; starCol[i * 3 + 2] = c.b;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3)); starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({ size: 1.5, vertexColors: true, transparent: true, opacity: 0.92, fog: false });
  scene.add(new THREE.Points(starGeo, starMat));

  const nebMat = new THREE.MeshBasicMaterial({ color: 0x6b4585, transparent: true, opacity: 0.16, depthWrite: false, fog: false });
  for (let i = 0, ng = new THREE.IcosahedronBufferGeometry(18, 1); i < 8; i++) {
    const a = (i / 8) * 6.28, m = new THREE.Mesh(ng, nebMat);
    m.position.set(Math.cos(a) * 145, 20 + (i % 3) * 18, Math.sin(a) * 145); m.scale.set(2.2, 0.8, 1.5); m.rotation.y = a; scene.add(m);
  }

  const hemi = new THREE.HemisphereLight(0xd9e0ff, 0x3b6e52, 0.55), sun = new THREE.DirectionalLight(0xfff0d4, 0.85), rim = new THREE.DirectionalLight(0x9a8cff, 0.35);
  sun.position.set(28, 42, 22); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.near = 5; sun.shadow.camera.far = 120; sun.shadow.bias = -0.0008;
  rim.position.set(-28, 16, -24); scene.add(hemi, sun, sun.target, rim);

  /* Helpers & Procedural Geometry */
  const UP = new THREE.Vector3(0, 1, 0);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const adiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const mat = (hex, rough = 0.84, extra = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, flatShading: true, ...extra });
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
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })); m.castShadow = m.receiveShadow = true; return m;
  }

  const waterU = { value: 0 };
  const waterMat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { uT: waterU, uB: { value: new THREE.Color(0x38cfff) }, uH: { value: new THREE.Color(0xb2f2ff) }, uD: { value: new THREE.Color(0x18a9de) } },
    vertexShader: 'varying vec2 vU;varying vec3 vN;void main(){vU=uv;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uT;uniform vec3 uB,uH,uD;varying vec2 vU;varying vec3 vN;void main(){float f=vU.y*16.-uT*3.9,r=smoothstep(.32,.9,(sin(f+sin(vU.x*9.)*1.3)+cos(f*1.7-vU.x*11.))*.5+.36),e=smoothstep(.35,.5,abs(vU.x-.5));vec3 n=length(vN)>.001?normalize(vN):vec3(0.,1.,0.);gl_FragColor=vec4(mix(mix(uD,uB,.7),uH,r*.56+e*.42)*(dot(n,normalize(vec3(.4,1.,.3)))*.18+.86),.93);}'
  });

  /* Eden Shallow-River Terrain, Stepping Stones & Chapters */
  const RINGS = [0.65, 1.95, 3.15, 4.35, 5.55], RIVERS = RINGS.slice(0, 4);
  const GROVE = new THREE.Vector3(14.8, 0, -1.2), GLADE = new THREE.Vector3(-2.6, 0, 11.4), MEADOW = new THREE.Vector3(6.2, 0, 4.4);
  const edenR = a => { let r = 24.8 + 2 * Math.sin(a * 3 + 0.4) + 1.2 * Math.cos(a * 5 - 0.8) + 0.65 * Math.sin(a * 7 + 1.1); RIVERS.forEach(ra => { const da = Math.abs(adiff(a, ra)); if (da < 0.2) r -= 1.1 * Math.cos((da / 0.2) * 1.57); }); return r; };
  const rivAng = (r, ba, i) => ba + (i % 2 ? -1 : 1) * 0.14 * Math.sin(r * 0.24 - 0.4) * smooth(2, 12, r);
  const streamDist = (x, z) => { const r = Math.hypot(x, z); if (r < 1.8) return 99; let md = 99, a = Math.atan2(z, x); for (let i = 0; i < 4; i++) md = Math.min(md, Math.abs(adiff(a, rivAng(r, RIVERS[i], i))) * r); return md; };
  const edenRim = a => { let y = -0.35 + 0.48 * Math.sin(a * 4 + 0.3) + 0.28 * Math.cos(a * 6); RIVERS.forEach(ra => { const da = Math.abs(adiff(a, ra)); if (da < 0.18) y -= 0.42 * Math.cos((da / 0.18) * 1.57); }); return y; };
  const stepStones = [];
  const edenY = (x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), t = Math.min(1, r / edenR(a)), dx = x - GROVE.x, dz = z - GROVE.z;
    const h0 = 2.35 * Math.exp((-r * r) / 42) + 1.1 * Math.exp(-(dx * dx + dz * dz) / 28) + 1.2 * Math.sin(x * 0.145 + 0.4) * Math.cos(z * 0.135 - 0.25) + 0.65 * Math.sin((x + z) * 0.21 + 0.9) + 0.35 * Math.cos((x - z) * 0.27);
    let y = edenRim(a) + (0.95 + h0) * (1 - Math.pow(t, 2.8));
    if (r > 2) y -= 0.22 * Math.exp(-Math.pow(streamDist(x, z), 2) / 2.6) * smooth(1.9, 4.0, r);
    return y;
  };
  const edenGround = (x, z) => { let y = edenY(x, z); for (let i = 0; i < stepStones.length; i++) if (Math.hypot(x - stepStones[i].x, z - stepStones[i].z) < stepStones[i].r) y = Math.max(y, stepStones[i].y); return y; };

  const CHAPTERS = [
    { id: 0, p: false, title: 'Garden of Eden', c: new THREE.Vector3(), sky: [0x17142e, 0x2b224c, 0x433563, 0x131026, 0x281f47], lt: [0xc9d4ff, 0x3b6e52, 0xfff0d4, 0.85], obj: GROVE, td: 4.1 },
    { id: 1, p: true, title: 'Chapter 1 • Coral', ra: RINGS[0], sd: 56, sy: 4.5, pr: 9.2, pal: { hA: 0xe6927d, hB: 0xf2b19d, rA: 0x6b4543, rB: 0x4f3231, tr: 0x6e473b, ca: [0xff6f69, 0xff9a8b, 0xffb79e], fl: [0xfff4e6, 0xff7b72, 0xffd166] }, sky: [0x191836, 0x3a2a54, 0x5c3c61, 0x131026, 0x36264d], lt: [0xffe0d0, 0x734a42, 0xffe5c2, 0.88], sDir: [0, 0.74, 0.67], oDir: [0.22, 0.94, -0.25], td: 2.8 },
    { id: 2, p: true, title: 'Chapter 2 • Lavender', ra: RINGS[1], sd: 58, sy: 7.2, pr: 9.6, pal: { hA: 0xb199de, hB: 0xcab8eb, rA: 0x55496b, rB: 0x3d334f, tr: 0x5d4a66, ca: [0x9f6bff, 0xc77dff, 0xe0aaff], fl: [0xf8f0ff, 0xffa6c9, 0xb892ff] }, sky: [0x17142e, 0x312657, 0x4b386b, 0x131026, 0x2e2352], lt: [0xe6d9ff, 0x5c4f78, 0xffecd6, 0.86], sDir: [0.18, 0.72, 0.67], oDir: [-0.26, 0.92, -0.28], td: 2.8 },
    { id: 3, p: true, title: 'Chapter 3 • Turquoise', ra: RINGS[2], sd: 55, sy: 2.2, pr: 9.0, pal: { hA: 0x6ec9bb, hB: 0x8fe0d3, rA: 0x3b5960, rB: 0x294147, tr: 0x4b6366, ca: [0x2ec4b6, 0x64dfdf, 0x9bf6ff], fl: [0xffffff, 0xffe066, 0x80ffdb] }, sky: [0x151b38, 0x243b5e, 0x365273, 0x11152b, 0x233554], lt: [0xd9f5ff, 0x477370, 0xfff5dc, 0.88], sDir: [-0.1, 0.74, 0.66], oDir: [0.05, 0.96, -0.27], td: 3.0 },
    { id: 4, p: true, title: 'Chapter 4 • Amber', ra: RINGS[3], sd: 59, sy: 6.0, pr: 9.4, pal: { hA: 0xdbb468, hB: 0xebc985, rA: 0x705338, rB: 0x523b26, tr: 0x704c33, ca: [0xff9f1c, 0xffbf69, 0xffe066], fl: [0xfff8e1, 0xff9f68, 0xffd166] }, sky: [0x1b1733, 0x3c2c4f, 0x593e58, 0x141126, 0x352747], lt: [0xfff0d4, 0x78603c, 0xffe7ba, 0.9], sDir: [-0.2, 0.72, 0.66], oDir: [0.24, 0.93, -0.27], td: 2.9 },
    { id: 5, p: true, title: 'Chapter 5 • Sakura', ra: RINGS[4], sd: 56, sy: 3.4, pr: 9.3, pal: { hA: 0xe39eb7, hB: 0xf0bccf, rA: 0x664554, rB: 0x4a303c, tr: 0x664552, ca: [0xff5c97, 0xff8cb6, 0xffbfd6], fl: [0xfff7fa, 0xff7aa8, 0xffd6e4] }, sky: [0x1c1638, 0x3d2a57, 0x5d3b66, 0x141026, 0x36244d], lt: [0xffe8f0, 0x7a5263, 0xffe9dc, 0.88], sDir: [0, 0.72, 0.69], oDir: [0, 0.96, -0.28], td: 2.9 }
  ];
  CHAPTERS.forEach(c => {
    if (!c.p) return;
    c.c = new THREE.Vector3(Math.cos(c.ra) * c.sd, c.sy, Math.sin(c.ra) * c.sd); c.sDir = new THREE.Vector3(...c.sDir).normalize(); c.oDir = new THREE.Vector3(...c.oDir).normalize();
    c.getR = d => c.pr + 0.55 * Math.sin(d.x * 3.8 + c.id) * Math.cos(d.z * 3.4 - c.id) + 0.42 * Math.sin(d.y * 4.5 + d.x * 2.2 + c.id * 1.7) + 0.26 * Math.cos((d.x + d.y + d.z) * 5.2);
  });

  /* Particle Pools (Big Bang Starlight, Falling Leaves, Water Ripples) */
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
  for (let i = 0; i < 72; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), o = new THREE.Mesh(pGeo, m); o.visible = false; scene.add(o); particles.push({ o, m, act: false, vx: 0, vy: 0, vz: 0, t: 0, max: 0.5, g: 9.8 }); }
  for (let i = 0; i < 12; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, side: THREE.DoubleSide }), o = new THREE.Mesh(rGeo, m); o.visible = false; scene.add(o); ripples.push({ o, m, act: false, t: 0, max: 0.55 }); }
  let pCur = 0, rCur = 0;
  const burstAt = (wx, wy, wz, cnt, hex, vy0, g = 9.8, spdMax = 1.6, maxLife = 0.45) => {
    for (let i = 0; i < cnt; i++) {
      const s = particles[pCur]; pCur = (pCur + 1) % 72; const a = Math.random() * 6.28, sp = 0.6 + Math.random() * spdMax;
      Object.assign(s, { act: true, t: 0, max: maxLife + Math.random() * 0.25, vx: Math.cos(a) * sp, vy: vy0 + (Math.random() - 0.3) * spdMax, vz: Math.sin(a) * sp, g });
      s.m.color.setHex(Array.isArray(hex) ? hex[i % hex.length] : hex); s.m.opacity = 0.95; s.o.position.set(wx, wy, wz); s.o.scale.setScalar(0.75 + Math.random() * 0.7); s.o.visible = true;
    }
  };
  const splashAt = (wx, wy, wz) => {
    sfx.splash(); burstAt(wx, wy + 0.1, wz, 5, 0xeefbff, 1.8, 9.8, 1.2, 0.4);
    const r = ripples[rCur]; rCur = (rCur + 1) % 12; Object.assign(r, { act: true, t: 0, max: 0.55 }); r.o.position.set(wx, wy + 0.16, wz); r.o.scale.setScalar(1); r.m.opacity = 0.8; r.o.visible = true;
  };

  /* Build Eden (Two Trees Only, Stepping Stones, Sims-Style Overlook Marker, Segmented Serpent) */
  const wfMeshes = [], foamDrops = [], planetGrps = [], skyHits = [], serpentSegs = [];
  let edenGroup, tolGroup, tokGroup = null, clayMound = null, clayHit = null, ribMesh = null, gladeMarker = null, bigBangOrb = null;

  function makeChapTree(tr, ca, sc = 1, lockList = null) {
    const g = new THREE.Group(), bm = mat(tr, 0.9), lx = (Math.random() - 0.5) * 0.8, lz = (Math.random() - 0.5) * 0.8;
    if (lockList) lockList.push({ m: bm, u: tr, l: 0x676b73 });
    const tm = new THREE.Mesh(tube([new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(lx * 0.4, 1.6, lz * 0.4), new THREE.Vector3(lx, 3.2, lz), new THREE.Vector3(lx * 0.7, 4.6, lz * 0.7)], 10, 6, 0.55, 0.2), bm);
    tm.castShadow = true; g.add(tm);
    const pg = new THREE.IcosahedronBufferGeometry(1, 1), gr = [0x90959e, 0xa2a7b0, 0xb2b7bf], cm = ca.map((h, i) => { const m = mat(h, 0.78); if (lockList) lockList.push({ m, u: h, l: gr[i % 3] }); return m; });
    [[lx * 0.7, 5.2, lz * 0.7, 1.85], [lx + 1.15, 4.5, lz + 0.45, 1.35], [lx - 1.0, 4.3, lz + 0.85, 1.3], [lx + 0.1, 4.4, lz - 1.15, 1.32], [lx * 0.6, 6.1, lz * 0.6, 1.25]].forEach(([x, y, z, s], i) => {
      const p = new THREE.Mesh(pg, cm[i % cm.length]); p.position.set(x, y, z); p.scale.set(s * 1.12, s * 0.85, s); p.rotation.set(i * 0.7, i * 1.1, 0); p.castShadow = p.receiveShadow = true; g.add(p);
    });
    g.scale.setScalar(sc); return g;
  }

  (() => {
    const eg = edenGroup = new THREE.Group(); scene.add(eg);
    const cM1 = new THREE.Color(0x7ec89b), cM2 = new THREE.Color(0x8fd4a9), cMD = new THREE.Color(0x64ab7f), cG = new THREE.Color(0x9bd182), cS = new THREE.Color(0xcab68e);
    const cR1 = new THREE.Color(0x6e4a37), cR2 = new THREE.Color(0x57392a), cR3 = new THREE.Color(0x825b44), cRm = new THREE.Color(0x735c43);
    eg.add(seamMesh(22, 13, 72, edenR, edenY, edenRim, 23.5, 2.35,
      (x, y, z, u, o) => {
        const r = Math.hypot(x, z), ds = r > 2 ? streamDist(x, z) : 99;
        o.copy(cM1).lerp(cM2, (0.5 + 0.5 * Math.sin(x * 0.25 + z * 0.2)) * 0.65);
        if (y < 0.2) o.lerp(cMD, 0.35); if (r < 6.5) o.lerp(cG, (1 - r / 6.5) * 0.35);
        if (ds < 1.8 && r > 2.1) o.lerp(cS, (1 - smooth(0.55, 1.8, ds)) * 0.5);
        if (u > 0.88) o.lerp(cRm, ((u - 0.88) / 0.12) * 0.35);
      },
      (x, y, z, v, o) => { o.copy(cR1).lerp(cR2, v * 0.65).lerp(cR3, (0.5 + 0.5 * Math.sin(x * 0.45 - y * 0.35 + z * 0.4)) * 0.45); if (v < 0.12) o.lerp(cMD, (1 - v / 0.12) * 0.25); }
    ));

    const gy = edenY(GLADE.x, GLADE.z);
    clayMound = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(1.15, 1), mat(0x8c422c, 0.92));
    clayMound.position.set(GLADE.x - 0.65, gy + 0.22, GLADE.z); clayMound.scale.set(1.25, 0.62, 1.15); clayMound.castShadow = clayMound.receiveShadow = true; clayMound.visible = false; eg.add(clayMound);
    clayHit = new THREE.Mesh(new THREE.SphereBufferGeometry(2.6, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    clayHit.position.copy(clayMound.position); eg.add(clayHit);
    ribMesh = new THREE.Mesh(tube([new THREE.Vector3(-0.22, 0.1, 0), new THREE.Vector3(0.06, 0.24, 0.14), new THREE.Vector3(0.28, 0.05, 0.04)], 8, 5, 0.05, 0.035), mat(0xfff4d6, 0.3, { emissive: 0xffd27a, emissiveIntensity: 0.78 }));
    ribMesh.visible = false; eg.add(ribMesh);

    /* Sims-Style Floating Translucent Diamond & Ground Ring Marker on Overlook */
    gladeMarker = new THREE.Group();
    const my = edenY(MEADOW.x, MEADOW.z);
    gladeMarker.position.set(MEADOW.x, my + 0.12, MEADOW.z);
    const plumbob = new THREE.Mesh(new THREE.OctahedronBufferGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0x5effc8, emissive: 0x3be0a8, emissiveIntensity: 0.65, transparent: true, opacity: 0.82, roughness: 0.2, flatShading: true }));
    plumbob.scale.set(0.75, 1.45, 0.75); plumbob.position.y = 2.15;
    const mRing = new THREE.Mesh(new THREE.RingBufferGeometry(1.35, 1.65, 24).rotateX(-1.5708), new THREE.MeshBasicMaterial({ color: 0x7effd8, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    gladeMarker.add(plumbob, mRing); gladeMarker.userData = { pb: plumbob }; gladeMarker.visible = false; eg.add(gladeMarker);

    /* Tree 1: Central Tree of Life */
    const tol = tolGroup = new THREE.Group(), bm = mat(0x7d533d, 0.9); tol.position.set(0, edenY(0, 0) - 0.4, 0);
    for (let s = 0; s < 4; s++) {
      const ba = s * 1.5708 + 0.35, pts = [];
      for (let k = 0; k <= 9; k++) { const t = k / 9, rd = k ? 1.65 * (1 - t) + 0.55 : 3.6, tw = ba + t * 5.18; pts.push(new THREE.Vector3(Math.cos(tw) * rd, k ? t * 10.6 : -0.6, Math.sin(tw) * rd)); }
      const m = new THREE.Mesh(tube(pts, 20, 7, 1.15, 0.42), bm); m.castShadow = true; tol.add(m);
      for (let b = 0; b < 2; b++) { const a = ba + 4.55 + (b ? 0.45 : -0.42), sp = pts[8], bl = 6.2 + b * 1.6, m2 = new THREE.Mesh(tube([sp.clone(), new THREE.Vector3(sp.x + Math.cos(a) * bl * 0.45, sp.y + 2.2 + b * 0.6, sp.z + Math.sin(a) * bl * 0.45), new THREE.Vector3(sp.x + Math.cos(a + 0.22) * bl, sp.y + 3.8 + b * 1.2, sp.z + Math.sin(a + 0.22) * bl)], 10, 6, 0.48, 0.14), bm); m2.castShadow = true; tol.add(m2); }
    }
    const core = new THREE.Mesh(tube([new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.35, 3.8, -0.25), new THREE.Vector3(-0.3, 7.6, 0.3), new THREE.Vector3(0, 11.2, 0)], 12, 7, 1.55, 0.72), bm);
    core.castShadow = true; tol.add(core);
    const tolMats = [0xffd166, 0xffbe55, 0xffa07a, 0xffb58a, 0xff85a1, 0xffa6c1].map(h => mat(h, 0.78));
    for (let i = 0, pg = new THREE.IcosahedronBufferGeometry(1, 1); i < 40; i++) {
      const cr = i >= 28, a = cr ? ((i - 28) / 12) * 6.28 : (i / 28) * 6.28 + (i % 2) * 0.15, rg = i % 3;
      const rd = cr ? (i < 32 ? 0.9 : 2.6) : 3.2 + rg * 2.4 + Math.sin(i * 2.1) * 0.8, y = cr ? (i < 32 ? 17.6 : 15.8) + Math.random() : 12.2 + (2 - rg) * 1.45 + Math.cos(i * 1.7) * 0.8;
      const s = 2.5 + Math.random() * 1.6, pf = new THREE.Mesh(pg, tolMats[i % 6]);
      pf.position.set(Math.cos(a) * rd, y, Math.sin(a) * rd); pf.scale.set(s * 1.18, s * 0.88, s * 1.12); pf.rotation.set(i, i * 0.7, 0); pf.castShadow = pf.receiveShadow = true; tol.add(pf);
    }
    eg.add(tol);

    /* 4 Shallow Turquoise Rivers, Cliff-Edge Foam & Stepping-Stones */
    const fGeo = new THREE.IcosahedronBufferGeometry(0.95, 1), fMat = mat(0xffffff, 0.5, { emissive: 0xe6faff, emissiveIntensity: 0.32 });
    const stGeo = new THREE.IcosahedronBufferGeometry(0.62, 1), stMat = mat(0x748573, 0.9);
    RIVERS.forEach((ba, ri) => {
      const pts = [], rimR = edenR(ba);
      for (let i = 0; i <= 20; i++) { const r = 1.9 + (i / 20) * (rimR - 1.2), a = rivAng(r, ba, ri), x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push(new THREE.Vector3(x, edenY(x, z) + 0.14, z)); }
      const sp = [], su = [], si = [];
      for (let i = 0; i < pts.length; i++) { const p = pts[i], d = new THREE.Vector3().subVectors(pts[Math.min(i + 1, 20)], pts[Math.max(i - 1, 0)]).normalize(), sd = new THREE.Vector3(-d.z, 0, d.x), vf = i / 20, w = 0.72 + 0.92 * vf; sp.push(p.x - sd.x * w, p.y, p.z - sd.z * w, p.x + sd.x * w, p.y, p.z + sd.z * w); su.push(0, vf * 3, 1, vf * 3); if (i < 20) { const b = i * 2; si.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si); sg.computeVertexNormals(); eg.add(new THREE.Mesh(sg, waterMat));
      [6.8, 12.2, 17.2].forEach((sr, si2) => { const a = rivAng(sr, ba, ri), sx = Math.cos(a) * sr + (si2 % 2 ? 0.32 : -0.32), sz = Math.sin(a) * sr, sy = edenY(sx, sz) + 0.32, st = new THREE.Mesh(stGeo, stMat); st.position.set(sx, sy - 0.14, sz); st.scale.set(1.25, 0.55, 1.1); st.rotation.y = a + si2; st.castShadow = st.receiveShadow = true; eg.add(st); stepStones.push({ x: sx, z: sz, r: 0.72, y: sy + 0.18 }); });
      const out = pts[20], od = new THREE.Vector3(Math.cos(ba), 0, Math.sin(ba)), os = new THREE.Vector3(-od.z, 0, od.x), wp = [], wu = [], wb = [], wi = [], wH = 24.5;
      for (let iy = 0; iy <= 16; iy++) { const v = iy / 16, ao = Math.sin(Math.min(1, v * 2.2) * 1.57) * 2.1 + v, dy = out.y - Math.pow(v, 1.32) * wH; for (let ix = 0; ix <= 6; ix++) { const ux = ix / 6, u = ux - 0.5, wx = out.x + od.x * ao + os.x * u * 3.3 * (1 + v * 0.26), wz = out.z + od.z * ao + os.z * u * 3.3 * (1 + v * 0.26); wp.push(wx, dy, wz); wu.push(ux, v * 3.5); wb.push(wx, dy, wz, v, u); } }
      for (let iy = 0; iy < 16; iy++) for (let ix = 0; ix < 6; ix++) { const a = iy * 7 + ix; wi.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); wg.setIndex(wi); wg.computeVertexNormals(); const wm = new THREE.Mesh(wg, waterMat); wm.userData = { base: wb, od }; eg.add(wm); wfMeshes.push(wm);
      for (let fi = 0; fi < 10; fi++) { const rim = fi < 7, vf = rim ? (fi % 3) * 0.025 : 0.14 + (fi - 7) * 0.08, ao = Math.sin(Math.min(1, vf * 2.2) * 1.57) * 2.1 + vf, fm = new THREE.Mesh(fGeo, fMat), sc = rim ? 1.05 + Math.random() * 0.5 : 0.85 + Math.random() * 0.4, lat = ((fi % 5) - 2) * 0.72 + (Math.random() - 0.5) * 0.35; fm.position.set(out.x + od.x * (ao + (rim ? 0.1 : 0.45)) + os.x * lat, out.y - Math.pow(vf, 1.32) * wH + (rim ? 0.38 : 0.15), out.z + od.z * (ao + (rim ? 0.1 : 0.45)) + os.z * lat); fm.scale.set(sc * 1.25, sc * 0.85, sc * 1.2); fm.rotation.set(fi, fi * 0.7, 0); fm.userData = { bp: fm.position.clone(), od: od.clone(), rim, ph: Math.random() * 6.28, sp: rim ? 2.5 + Math.random() : 3 + Math.random(), bs: fm.scale.clone() }; eg.add(fm); foamDrops.push(fm); }
    });

    /* Tree 2: Eastern Tree of Knowledge + Fruit + Segmented Coiling Serpent */
    const gg = new THREE.Group(), ky = edenY(GROVE.x, GROVE.z), db = mat(0x33201e, 0.92), fAnch = []; gg.position.set(GROVE.x, ky - 0.15, GROVE.z);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * 6.28, pts = []; for (let k = 0; k <= 7; k++) { const t = k / 7, r = k ? 0.72 * (1 - t) + 0.25 : 1.45, tw = a + t * 4.55; pts.push(new THREE.Vector3(Math.cos(tw) * r, k ? t * 5.6 : -0.35, Math.sin(tw) * r)); }
      const tm = new THREE.Mesh(tube(pts, 14, 6, 0.56, 0.2), db); tm.castShadow = true; gg.add(tm);
      const ba = a + 1.1, mb = new THREE.Vector3(Math.cos(ba) * 2.25, 5.75, Math.sin(ba) * 2.25), tb = new THREE.Vector3(Math.cos(ba + 0.22) * 3.35, 5.1, Math.sin(ba + 0.22) * 3.35);
      const bm = new THREE.Mesh(tube([pts[7].clone(), mb, tb], 10, 5, 0.26, 0.08), db); bm.castShadow = true; gg.add(bm); fAnch.push(new THREE.Vector3(mb.x * 0.95, mb.y - 0.36, mb.z * 0.95), new THREE.Vector3(tb.x * 0.92, tb.y - 0.35, tb.z * 0.92));
    }
    const km = [0x8f1d35, 0xa8243b, 0x1b5e3c, 0x24724a, 0x70162b].map(h => mat(h, 0.78)), kpg = new THREE.IcosahedronBufferGeometry(1, 1);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, r0 = i % 2 === 0, sc = r0 ? 1.75 : 1.45, m = new THREE.Mesh(kpg, km[i % 5]); m.position.set(Math.cos(a) * (r0 ? 1.55 : 2.75), r0 ? 6.9 : 5.7, Math.sin(a) * (r0 ? 1.55 : 2.75)); m.scale.set(sc * 1.15, sc * 0.85, sc); m.rotation.set(i, i * 0.7, 0); m.castShadow = true; gg.add(m); }
    const fg = new THREE.SphereBufferGeometry(0.28, 12, 10), fRed = mat(0xdc1c3b, 0.14, { metalness: 0.08, flatShading: false }), fAmb = mat(0xffb62e, 0.14, { metalness: 0.08, flatShading: false }), flf = mat(0x267d4b, 0.75);
    const makeFruit = amb => { const grp = new THREE.Group(), orb = new THREE.Mesh(fg, amb ? fAmb : fRed), lf = new THREE.Mesh(new THREE.ConeBufferGeometry(0.09, 0.2, 4), flf); orb.scale.set(1, 1.12, 1); orb.castShadow = true; lf.position.set(0.08, 0.34, 0); lf.rotation.z = -0.9; grp.add(orb, lf); return grp; };
    crimsonFruits = []; fAnch.forEach((p, i) => { const amb = i % 3 === 1, f = makeFruit(amb); f.position.copy(p); gg.add(f); if (!amb) crimsonFruits.push(f); });

    /* 24-Segment Emerald & Gold Serpent that physically slithers/uncoils down the trunk */
    const sMatE = mat(0x1b7346, 0.4, { metalness: 0.2 }), sMatG = mat(0xe0b443, 0.35, { metalness: 0.28 }), segG = new THREE.IcosahedronBufferGeometry(0.14, 1);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(segG, i % 3 === 1 ? sMatG : sMatE), sc = i === 0 ? 1.4 : 1.0 - (i / 24) * 0.65;
      m.scale.set(sc * (i === 0 ? 1.3 : 1), sc * (i === 0 ? 0.7 : 1), sc * (i === 0 ? 1.6 : 1));
      if (i === 0) { [-0.08, 0.08].forEach(ex => { const e = new THREE.Mesh(new THREE.SphereBufferGeometry(0.035, 5, 5), new THREE.MeshBasicMaterial({ color: 0xffe066 })); e.position.set(ex, 0.06, 0.1); m.add(e); }); }
      gg.add(m); serpentSegs.push(m);
    }
    gg.userData.uncoil = 0; gg.visible = false; eg.add(gg); tokGroup = gg;

    /* Lush Ferns, Bushes & Wildflowers */
    const dm = new THREE.Object3D();
    const spot = (r0, r1, av = 2.0) => { for (let t = 0; t < 14; t++) { const a = Math.random() * 6.28, mR = Math.min(r1, edenR(a) - 1.6), r = r0 + Math.sqrt(Math.random()) * Math.max(0.5, mR - r0), x = Math.cos(a) * r, z = Math.sin(a) * r; if (streamDist(x, z) >= av && Math.hypot(x - GROVE.x, z - GROVE.z) >= 2.8 && Math.hypot(x - GLADE.x, z - GLADE.z) >= 2.4) return { x, y: edenY(x, z), z }; } return null; };
    const fSpots = []; for (let i = 0; i < 68; i++) { const s = spot(3.8, 22, 1.85); if (s) fSpots.push(s); }
    if (fSpots.length) { const fg0 = new THREE.ConeBufferGeometry(0.16, 0.82, 4); fg0.scale(1, 1, 0.32); fg0.translate(0, 0.41, 0); const fi = new THREE.InstancedMesh(fg0, mat(0x45ad6e, 0.82), fSpots.length * 5); let fp = 0; fSpots.forEach(s => { const br = Math.random() * 6.28, sc = 0.78 + Math.random() * 0.55; for (let k = 0; k < 5; k++) { dm.position.set(s.x, s.y - 0.05, s.z); dm.rotation.set(0.68, br + k * 1.256, 0, 'YXZ'); dm.scale.setScalar(sc); dm.updateMatrix(); fi.setMatrixAt(fp++, dm.matrix); } }); fi.instanceMatrix.needsUpdate = true; eg.add(fi); }
    const bSpots = []; for (let i = 0; i < 72; i++) { const s = spot(4.5, 22.5, 2.2); if (s) bSpots.push({ ...s, sc: 0.75 + Math.random() * 0.65, rot: Math.random() * 6.28 }); }
    if (bSpots.length) { const bg = new THREE.IcosahedronBufferGeometry(0.55, 1), b1 = new THREE.InstancedMesh(bg, mat(0x48b571, 0.84), bSpots.length * 2); let i1 = 0; bSpots.forEach(s => { dm.position.set(s.x, s.y + 0.25 * s.sc, s.z); dm.rotation.set(0, s.rot, 0); dm.scale.set(s.sc * 1.15, s.sc * 0.85, s.sc); dm.updateMatrix(); b1.setMatrixAt(i1++, dm.matrix); dm.position.set(s.x + Math.cos(s.rot) * 0.38 * s.sc, s.y + 0.2 * s.sc, s.z + Math.sin(s.rot) * 0.38 * s.sc); dm.scale.setScalar(s.sc * 0.8); dm.updateMatrix(); b1.setMatrixAt(i1++, dm.matrix); }); b1.instanceMatrix.needsUpdate = true; eg.add(b1); }
    const wfC = [0xff8fab, 0xffe066, 0xc8a2ff, 0xfff9f0, 0xff9f7a], wfS = [];
    for (let c = 0; c < 44; c++) { const ct = spot(4.5, 22.5, 1.9); if (!ct) continue; for (let j = 0; j < 6; j++) { const a = Math.random() * 6.28, d = Math.random() * 1.45, fx = ct.x + Math.cos(a) * d, fz = ct.z + Math.sin(a) * d; if (streamDist(fx, fz) >= 1.7) wfS.push({ x: fx, y: edenY(fx, fz), z: fz, sc: 0.72 + Math.random() * 0.5, rot: Math.random() * 6.28 }); } }
    if (wfS.length) { const wsg = new THREE.CylinderBufferGeometry(0.028, 0.042, 0.4, 5), wbg = new THREE.IcosahedronBufferGeometry(0.19, 0); wsg.translate(0, 0.2, 0); wbg.scale(1.15, 0.55, 1.15); wbg.translate(0, 0.41, 0); const sts = new THREE.InstancedMesh(wsg, mat(0x5fb878, 0.85), wfS.length), bk = wfC.map(() => []); wfS.forEach((sp, i) => { dm.position.set(sp.x, sp.y - 0.04, sp.z); dm.rotation.set(0, sp.rot, 0); dm.scale.setScalar(sp.sc); dm.updateMatrix(); sts.setMatrixAt(i, dm.matrix); bk[i % 5].push(sp); }); sts.instanceMatrix.needsUpdate = true; eg.add(sts); wfC.forEach((h, bi) => { if (!bk[bi].length) return; const inst = new THREE.InstancedMesh(wbg, mat(h, 0.72), bk[bi].length); bk[bi].forEach((sp, i) => { dm.position.set(sp.x, sp.y - 0.04, sp.z); dm.rotation.set(0, sp.rot, 0); dm.scale.setScalar(sp.sc); dm.updateMatrix(); inst.setMatrixAt(i, dm.matrix); }); inst.instanceMatrix.needsUpdate = true; eg.add(inst); }); }
  })();

  /* Build 5 Little Prince Planetoids */
  CHAPTERS.forEach(ch => {
    if (!ch.p) return;
    const pg = new THREE.Group(), lm = []; pg.position.copy(ch.c); scene.add(pg);
    const geo = new THREE.IcosahedronBufferGeometry(1, 3).toNonIndexed(), pos = geo.attributes.position, uc = new Float32Array(pos.count * 3), lc = new Float32Array(pos.count * 3);
    const cHA = new THREE.Color(ch.pal.hA), cHB = new THREE.Color(ch.pal.hB), cRA = new THREE.Color(ch.pal.rA), cRB = new THREE.Color(ch.pal.rB), gHA = new THREE.Color(0x9ca2ac), gHB = new THREE.Color(0xb0b6bf), gRA = new THREE.Color(0x6d727b), gRB = new THREE.Color(0x555961);
    const ct = new THREE.Color(), gt = new THREE.Color(), d = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      let ar = 0; for (let k = 0; k < 3; k++) { d.fromBufferAttribute(pos, i + k).normalize(); const r = ch.getR(d); ar += r / 3; pos.setXYZ(i + k, d.x * r, d.y * r, d.z * r); }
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
    const ob = new THREE.Group(), oR = ch.getR(ch.oDir); place(ob, ch.oDir, oR, 0.08); ch.obj = ch.oDir.clone().multiplyScalar(oR);
    ob.add(new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.65, 0), mat(0x8b7e78, 0.92))); pg.add(ob);
    const hm = new THREE.Mesh(new THREE.SphereBufferGeometry(ch.pr * 1.25, 10, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hm.userData.cid = ch.id; pg.add(hm); skyHits.push(hm);
    pg.userData = { by: ch.sy, ph: ch.id * 1.25, pm, uc, lc, cm, ucH: ch.pal.rB, lcH: 0x555961, lm }; planetGrps[ch.id] = pg;
  });

  const refreshPlanetColors = () => {
    for (let id = 1; id <= 5; id++) {
      const pg = planetGrps[id], ud = pg.userData, unl = save.done || id <= save.prog, ca = ud.pm.geometry.attributes.color;
      ca.array.set(unl ? ud.uc : ud.lc); ca.needsUpdate = true; ud.cm.color.setHex(unl ? ud.ucH : ud.lcH); ud.lm.forEach(e => e.m.color.setHex(unl ? e.u : e.l));
    }
  };

  /* Articulated Characters (Shoulders, Elbows, Hips, Knees, Eyelids & Mouth) */
  function makeChar({ skin, wrap, hair, scale = 1, slender = false, longHair = false, beard = false, fullTunic = false }) {
    const rt = new THREE.Group(), md = new THREE.Group(); rt.add(md); rt.scale.setScalar(scale);
    const sk = mat(skin, 0.74), wp = mat(wrap, 0.84), hr = mat(hair, 0.86);
    const scMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe49e, emissiveIntensity: 0, roughness: 0.4 });
    const pupMat = new THREE.MeshBasicMaterial({ color: 0x1c120e }), lidMat = mat(skin, 0.74);

    const makeLimb = (r0, r1, len, m) => { const g = new THREE.CylinderBufferGeometry(r0, r1, len, 7); g.translate(0, -len * 0.5, 0); const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; return mesh; };
    const hipW = slender ? 0.11 : 0.13, shW = slender ? 0.24 : 0.28;

    const lHip = new THREE.Group(), rHip = new THREE.Group(); lHip.position.set(-hipW, 0.58, 0); rHip.position.set(hipW, 0.58, 0);
    const lKnee = new THREE.Group(), rKnee = new THREE.Group(); lKnee.position.y = rKnee.position.y = -0.29;
    lHip.add(makeLimb(0.085, 0.07, 0.29, sk), lKnee); rHip.add(makeLimb(0.085, 0.07, 0.29, sk), rKnee);
    lKnee.add(makeLimb(0.068, 0.052, 0.29, sk)); rKnee.add(makeLimb(0.068, 0.052, 0.29, sk));

    const chs = new THREE.Mesh(new THREE.CylinderBufferGeometry(slender ? 0.19 : 0.22, slender ? 0.17 : 0.21, 0.48, 8), fullTunic ? wp : sk); chs.position.y = 1.04; chs.castShadow = true;
    const wrapM = new THREE.Mesh(new THREE.CylinderBufferGeometry(slender ? 0.2 : 0.23, fullTunic ? 0.4 : 0.3, fullTunic ? 0.62 : 0.34, 9), wp); wrapM.position.y = fullTunic ? 0.68 : 0.66; wrapM.castShadow = true;

    const lSh = new THREE.Group(), rSh = new THREE.Group(); lSh.position.set(-shW, 1.24, 0); rSh.position.set(shW, 1.24, 0);
    const lEl = new THREE.Group(), rEl = new THREE.Group(); lEl.position.y = rEl.position.y = -0.25;
    lSh.add(makeLimb(0.065, 0.055, 0.25, sk), lEl); rSh.add(makeLimb(0.065, 0.055, 0.25, sk), rEl);
    const lHand = makeLimb(0.054, 0.042, 0.25, sk), rHand = makeLimb(0.054, 0.042, 0.25, sk);
    lEl.add(lHand); rEl.add(rHand);

    const hg = new THREE.Group(); hg.position.y = 1.54;
    const hm = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.24, 1), sk); hm.castShadow = true; hg.add(hm);
    if (longHair) {
      const hc = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.26, 1), hr); hc.position.set(0, 0.06, -0.04); hc.scale.set(1.04, 0.96, 1.08);
      const bk = new THREE.Mesh(new THREE.CylinderBufferGeometry(0.19, 0.25, 0.5, 7), hr); bk.position.set(0, -0.18, -0.11); hg.add(hc, bk);
    } else {
      const hc = new THREE.Mesh(new THREE.IcosahedronBufferGeometry(0.255, 1), hr); hc.position.set(0, 0.1, -0.03); hc.scale.set(1.05, 0.62, 1.12); hc.rotation.x = -0.18; hg.add(hc);
    }
    if (beard) { const bd = new THREE.Mesh(new THREE.ConeBufferGeometry(0.15, 0.22, 6), hr); bd.rotation.x = Math.PI; bd.position.set(0, -0.18, 0.12); hg.add(bd); }

    const eyeGrps = [], lids = [];
    [-0.088, 0.088].forEach(ex => {
      const eg = new THREE.Group(); eg.position.set(ex, 0.01, 0.21);
      const sc = new THREE.Mesh(new THREE.SphereBufferGeometry(0.044, 8, 8), scMat), pp = new THREE.Mesh(new THREE.SphereBufferGeometry(0.024, 6, 6), pupMat);
      pp.position.z = 0.026; eg.add(sc, pp); hg.add(eg); eyeGrps.push(eg);
      const lid = new THREE.Mesh(new THREE.SphereBufferGeometry(0.048, 8, 6, 0, 6.283, 0, 1.57), lidMat);
      lid.position.set(ex, 0.015, 0.21); lid.rotation.x = -1.45; hg.add(lid); lids.push(lid);
    });

    const mouth = new THREE.Mesh(new THREE.BoxBufferGeometry(0.09, 0.022, 0.04), new THREE.MeshBasicMaterial({ color: 0x5c2224 }));
    mouth.position.set(0, -0.11, 0.215); hg.add(mouth);

    md.add(lHip, rHip, chs, wrapM, lSh, rSh, hg); scene.add(rt);
    return { rt, md, lSh, rSh, lEl, rEl, lHand, rHand, lHip, rHip, lKnee, rKnee, wrap: wrapM, hg, eyeGrps, scMat, lids, mouth, lp: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fd: new THREE.Vector3(0, 0, -1), wp: 0, sc: 0, jy: 0, jv: 0 };
  }

  const adam = makeChar({ skin: 0xc47c56, wrap: 0x3d7d52, hair: 0x241713, scale: 1.07 });
  const eve = makeChar({ skin: 0xf4dbd6, wrap: 0x4a9160, hair: 0xb8633e, scale: 0.94, slender: true, longHair: true });
  const pilgrim = makeChar({ skin: 0xf0d6c2, wrap: 0xf2e9dc, hair: 0x6b4432, scale: 0.96, slender: true, longHair: true, fullTunic: true });
  const jesus = makeChar({ skin: 0xd8a07a, wrap: 0xf2e9dc, hair: 0x3b261d, scale: 1.04, longHair: true, beard: true, fullTunic: true });
  pilgrim.rt.visible = jesus.rt.visible = false;

  const handFruit = new THREE.Mesh(new THREE.SphereBufferGeometry(0.14, 10, 8), mat(0xdc1c3b, 0.14, { metalness: 0.08, flatShading: false }));
  handFruit.position.set(0, -0.25, 0.04); handFruit.visible = false; eve.rEl.add(handFruit);
  const bondGlow = new THREE.PointLight(0xffe194, 0, 5.5); scene.add(bondGlow);
  let player = eve;

  /* State & Auto-Save */
  let state = 'bigbang', bbT = 0, chapId = 0, beat = 'sculpt_adam', sculptP = 0, ribP = 0, holdHands = false, restT = 0, liftP = 0, eatP = 0, eatHold = false, rustleCD = 0;
  const orb = { y: -0.22, p: 0.36, d: 18.5, ty: -0.22, tp: 0.36, td: 18.5, q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), look: new THREE.Vector3() };

  function saveNow(force = false) {
    if ((state === 'title' || state === 'bigbang') && !force) return;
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
    hemi.color.setHex(hs); hemi.groundColor.setHex(hg); hemi.intensity = 0.55; sun.color.setHex(sn); sun.intensity = si;
    if (ch.p) planetGrps[id].position.y = planetGrps[id].userData.by;
    const ctr = cCenter(id), bd = id ? 16 : 32; sun.position.set(ctr.x + 28, ctr.y + 42, ctr.z + 22); sun.target.position.copy(ctr);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -bd; sun.shadow.camera.right = sun.shadow.camera.top = bd; sun.shadow.camera.updateProjectionMatrix();
  }

  function resetPose(c) {
    c.md.rotation.set(0, 0, 0); c.md.position.set(0, 0, 0); c.hg.rotation.set(0, 0, 0);
    c.lSh.rotation.set(0, 0, 0); c.rSh.rotation.set(0, 0, 0); c.lEl.rotation.set(0, 0, 0); c.rEl.rotation.set(0, 0, 0);
    c.lHip.rotation.set(0, 0, 0); c.rHip.rotation.set(0, 0, 0); c.lKnee.rotation.set(0, 0, 0); c.rKnee.rotation.set(0, 0, 0);
    c.lids.forEach(l => (l.rotation.x = -1.45)); c.eyeGrps.forEach(e => e.scale.setScalar(1)); c.scMat.emissiveIntensity = 0;
    c.mouth.scale.set(1, 1, 1); c.jy = c.jv = 0; c.rt.scale.setScalar(c === adam ? 1.07 : c === eve ? 0.94 : c.rt.scale.x);
  }

  function loadChapter(id, rest = null) {
    chapId = clamp(id, 0, 5); const ch = CHAPTERS[chapId];
    setAtmo(chapId); refreshPlanetColors(); leavesGrp.visible = chapId === 0;
    clayMound.visible = ribMesh.visible = handFruit.visible = gladeMarker.visible = false;
    setMeter(false); bondGlow.intensity = 0;

    if (!ch.p) {
      pilgrim.rt.visible = jesus.rt.visible = false;
      let tb = rest && rest.edenBeat ? rest.edenBeat : save.done || save.prog >= 1 ? 'complete' : 'sculpt_adam';
      if (tb === 'rest_sky' || tb === 'eat_fruit' || tb === 'beat4_sorrow') tb = 'eve_solo';
      beat = tb; holdHands = false; resetPose(adam); resetPose(eve);
      const gy = edenGround(GLADE.x, GLADE.z);
      if (tb === 'sculpt_adam') { sculptP = 0; clayMound.visible = true; clayMound.scale.set(1.25, 0.62, 1.15); adam.rt.visible = eve.rt.visible = false; adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); player = adam; orb.d = orb.td = 7.0; }
      else if (tb === 'sculpt_eve') { ribP = 0; adam.rt.visible = true; eve.rt.visible = false; ribMesh.visible = true; adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); eve.lp.set(GLADE.x + 0.85, gy, GLADE.z); player = adam; orb.d = orb.td = 7.4; }
      else if (tb === 'bond_explore') { adam.rt.visible = eve.rt.visible = gladeMarker.visible = true; adam.lp.set(GLADE.x - 0.65, gy, GLADE.z); eve.lp.set(GLADE.x + 0.85, gy, GLADE.z); player = adam; orb.d = orb.td = 14.5; }
      else {
        adam.rt.visible = eve.rt.visible = true; adam.lp.set(MEADOW.x - 0.8, edenGround(MEADOW.x - 0.8, MEADOW.z), MEADOW.z);
        if (rest && rest.pos && rest.chapterId === 0) { eve.lp.set(rest.pos.x, edenGround(rest.pos.x, rest.pos.z), rest.pos.z); if (rest.facing) eve.fd.set(rest.facing.x, 0, rest.facing.z).normalize(); }
        else { eve.lp.set(MEADOW.x + 0.7, edenGround(MEADOW.x + 0.7, MEADOW.z), MEADOW.z); eve.fd.set(1, 0, -0.35).normalize(); }
        player = eve; orb.d = orb.td = 15.5;
      }
      syncChar(adam, ch.c); syncChar(eve, ch.c); orb.q.identity(); orb.up.set(0, 1, 0);
      orb.y = orb.ty = rest && rest.camYaw !== undefined ? rest.camYaw : -0.35; orb.p = orb.tp = rest && rest.camPitch !== undefined ? rest.camPitch : 0.36;
      orb.look.copy(player.rt.position).addScaledVector(UP, 1.15);
    } else {
      /* Chapter 1+: Remove Adam and Eve completely, spawn pilgrim & Jesus companion */
      adam.rt.visible = eve.rt.visible = false;
      player = pilgrim; player.rt.visible = true; resetPose(player);
      const dir = rest && rest.pos && rest.chapterId === chapId ? new THREE.Vector3(rest.pos.x, rest.pos.y, rest.pos.z).normalize() : ch.sDir.clone();
      player.lp.copy(dir).multiplyScalar(ch.getR(dir)); player.up.copy(dir); orb.q.setFromUnitVectors(UP, dir); orb.up.copy(dir);
      if (rest && rest.facing && rest.chapterId === chapId) { const rf = new THREE.Vector3(rest.facing.x, rest.facing.y, rest.facing.z); player.fd.copy(rf).addScaledVector(dir, -dir.dot(rf)).normalize(); }
      else { const toObj = ch.oDir.clone().sub(dir); player.fd.copy(toObj).addScaledVector(dir, -dir.dot(toObj)).normalize(); }
      syncChar(player, ch.c);
      jesus.rt.visible = true; resetPose(jesus);
      const sv = new THREE.Vector3().crossVectors(dir, player.fd).normalize(), cd = dir.clone().addScaledVector(sv, 0.16).addScaledVector(player.fd, -0.09).normalize();
      jesus.lp.copy(cd).multiplyScalar(ch.getR(cd)); jesus.up.copy(cd); jesus.fd.copy(player.fd); syncChar(jesus, ch.c);
      orb.d = orb.td = 16; orb.y = orb.ty = rest && rest.camYaw !== undefined ? rest.camYaw : 0; orb.p = orb.tp = rest && rest.camPitch !== undefined ? rest.camPitch : 0.44;
      orb.look.copy(player.rt.position).addScaledVector(dir, 1.45);
    }
    refreshUI();
  }

  function refreshUI() {
    $('continue-btn').style.display = hasSave() ? 'inline-block' : 'none';
    $('mute-toggle-btn').textContent = prefs.muted ? 'MUTED' : 'ON'; $('mute-toggle-btn').classList.toggle('muted', prefs.muted);
    $('volume-slider').value = Math.round(prefs.vol * 100); $('hud-sound-btn').textContent = prefs.muted ? '🔇' : '♫';
    $('hud-chapter-pill').textContent = CHAPTERS[chapId].title;
    const jz = $('joystick-zone');
    if (state !== 'playing') { setHint(''); jz.classList.remove('visible'); return; }
    if (chapId === 0) {
      if (beat === 'sculpt_adam') { setHint('Rub the clay to shape'); jz.classList.remove('visible'); }
      else if (beat === 'sculpt_eve') { setHint('Drag the glowing rib onto the grass'); jz.classList.remove('visible'); }
      else if (beat === 'bond_explore') { setHint('Tap to jump • Hold to clasp hands • Double-tap to release'); jz.classList.add('visible'); }
      else if (beat === 'rest_sky') { setHint(''); jz.classList.remove('visible'); }
      else if (beat === 'eve_solo') { setHint('Cross the stepping-stones to the dark tree'); jz.classList.add('visible'); }
      else if (beat === 'eat_fruit') { setHint(liftP < 1 ? 'Drag Eve’s hand to her mouth' : 'Press & hold anywhere'); jz.classList.remove('visible'); }
      else if (beat === 'beat4_sorrow') { setHint(''); jz.classList.remove('visible'); }
      else { setHint(save.done ? 'Tap any planetoid in the sky to visit' : ''); jz.classList.add('visible'); }
    } else {
      setHint(''); jz.classList.add('visible');
    }
  }

  /* Camera Sweeps */
  const sweep = { act: false, t: 0, dur: 1.5, sp: new THREE.Vector3(), sl: new THREE.Vector3(), su: new THREE.Vector3(), ep: new THREE.Vector3(), el: new THREE.Vector3(), eu: new THREE.Vector3(), cl: new THREE.Vector3(), cu: new THREE.Vector3(), fn: null };
  const behindPose = (p, l, u) => {
    const up = orb.up;
    l.copy(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve') ? new THREE.Vector3(GLADE.x, edenGround(GLADE.x, GLADE.z) + 0.9, GLADE.z) : chapId === 0 && beat === 'eat_fruit' ? eve.rt.position.clone().addScaledVector(up, 1.32) : player.rt.position.clone().addScaledVector(up, 1.35));
    u.copy(up);
    const br = new THREE.Vector3(1, 0, 0).applyQuaternion(orb.q), bb = new THREE.Vector3(0, 0, 1).applyQuaternion(orb.q), hd = br.multiplyScalar(Math.sin(orb.y)).addScaledVector(bb, Math.cos(orb.y)).normalize();
    p.copy(l).addScaledVector(hd, Math.cos(orb.p) * orb.d).addScaledVector(up, Math.sin(orb.p) * orb.d);
    if (!CHAPTERS[chapId].p) { const r = Math.hypot(p.x, p.z); if (r < edenR(Math.atan2(p.z, p.x)) + 1.5) p.y = Math.max(p.y, edenGround(p.x, p.z) + 0.55); }
  };
  const flyTo = (dur, id, rest = null, fn = null) => {
    sweep.act = true; sweep.t = 0; sweep.dur = dur; sweep.sp.copy(camera.position); sweep.su.copy(camera.up);
    sweep.sl.copy(state === 'title' ? new THREE.Vector3(0, 6.4, 0) : orb.look);
    loadChapter(id, rest); behindPose(sweep.ep, sweep.el, sweep.eu); sweep.fn = fn; state = 'transition';
  };

  /* Continuous 3D Big Bang Opening (0.0s in starry space, NO black overlay) */
  const tPos = new THREE.Vector3(), tLook = new THREE.Vector3(0, 6.4, 0), tProj = new THREE.Vector3(), tAnchor = new THREE.Vector3(0, 7.6, 0);
  const alignTitle = () => {
    camera.updateMatrixWorld(); tProj.copy(tAnchor).project(camera);
    $('title-anchor').style.left = `${(tProj.x * 0.5 + 0.5) * innerWidth}px`;
    $('title-anchor').style.top = `${clamp((-tProj.y * 0.5 + 0.5) * innerHeight, innerHeight * 0.34, innerHeight * 0.52)}px`;
  };
  loadChapter(0); adam.rt.visible = eve.rt.visible = clayMound.visible = ribMesh.visible = false;
  const asp0 = innerWidth / Math.max(1, innerHeight); tPos.set(-3.5, 9.2, asp0 < 0.72 ? 43 : asp0 < 1 ? 37 : 31);
  camera.position.copy(tPos); camera.lookAt(tLook); alignTitle(); refreshUI();

  const bbSpark = new THREE.Mesh(new THREE.SphereBufferGeometry(0.45, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff5d6, transparent: true, opacity: 1 }));
  bbSpark.position.set(0, 2, 0); scene.add(bbSpark);
  edenGroup.scale.setScalar(0.001); tolGroup.scale.setScalar(0.001);
  let bbBurst = false;

  const enterGame = (id, rest) => {
    if (tokGroup) tokGroup.visible = true;
    sfx.start(); $('title-screen').classList.remove('visible');
    flyTo(1.55, id, rest, () => { $('hud-top').classList.add('visible'); saveNow(true); refreshUI(); });
  };
  $('start-btn').onclick = e => { e.stopPropagation(); if (state !== 'title') return; save.prog = 0; save.done = false; beat = 'sculpt_adam'; crimsonFruits.forEach(f => (f.visible = true)); if (tokGroup) tokGroup.userData.uncoil = 0; enterGame(0, null); };
  $('continue-btn').onclick = e => { e.stopPropagation(); if (state !== 'title') return; const s = readSave(); enterGame(s && Number.isFinite(s.chapterId) ? s.chapterId : save.chap, s); };
  const toggleSet = open => { $('settings-modal').classList.toggle('open', open); };
  $('title-settings-btn').onclick = $('hud-sound-btn').onclick = e => { e.stopPropagation(); toggleSet(true); };
  $('close-settings-btn').onclick = () => toggleSet(false);
  $('settings-modal').onclick = e => { if (e.target === $('settings-modal')) toggleSet(false); };
  $('mute-toggle-btn').onclick = () => { prefs.muted = !prefs.muted; localStorage.setItem(K_MUTE, String(prefs.muted)); sfx.gain(); refreshUI(); };
  $('volume-slider').oninput = e => { prefs.vol = clamp(+e.target.value / 100, 0, 1); if (prefs.vol > 0 && prefs.muted) { prefs.muted = false; localStorage.setItem(K_MUTE, 'false'); } localStorage.setItem(K_VOL, String(prefs.vol)); sfx.gain(); refreshUI(); };
  $('reset-progress-btn').onclick = () => {
    [K_PROG, K_DONE, K_SAVE].forEach(k => localStorage.removeItem(k));
    save.prog = 0; save.done = false; save.chap = 0; save.beat = 'sculpt_adam';
    crimsonFruits.forEach(f => (f.visible = true)); if (tokGroup) tokGroup.userData.uncoil = 0;
    if (state === 'playing') flyTo(1.6, 0, null, refreshUI); else { loadChapter(0); adam.rt.visible = eve.rt.visible = clayMound.visible = ribMesh.visible = false; refreshUI(); }
  };

  /* Screen-Space 2D Projection Touch Hitboxes, Pinch-to-Zoom & 360+Vertical Orbit */
  const inp = { jx: 0, jy: 0, run: false, jid: null, jm: false, cam: new Map(), pinch: 0, om: false, lx: 0, ly: 0, tx: 0, ty: 0, tt: 0, mv: false, keys: {} };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmpP = new THREE.Vector3();
  let cTouch = null, holdTimer = null, lastCharTap = 0, ribDrag = false, handDrag = false;

  const screenDist = (worldPos, cx, cy) => {
    tmpP.copy(worldPos).project(camera);
    if (tmpP.z > 1) return 9999;
    return Math.hypot((tmpP.x * 0.5 + 0.5) * innerWidth - cx, (-tmpP.y * 0.5 + 0.5) * innerHeight - cy);
  };
  const hitCharScreen = (cx, cy) => {
    let best = null, bd = 85;
    [adam, eve].forEach(c => {
      if (!c.rt.visible) return;
      const wp = c.rt.position.clone().addScaledVector(c.up, 0.9);
      const d = screenDist(wp, cx, cy);
      if (d < bd) { bd = d; best = c; }
    });
    return best;
  };

  const joyOn = () => state === 'playing' && !(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve' || beat === 'rest_sky' || beat === 'eat_fruit' || beat === 'beat4_sorrow'));
  const inJoy = (x, y) => { if (!joyOn()) return false; const r = $('joystick-zone').getBoundingClientRect(); return x >= r.left - 28 && x <= r.right + 28 && y >= r.top - 28 && y <= r.bottom + 28; };
  const isUI = t => Boolean(t && t.closest && t.closest('button, input, .modal-backdrop, #hud-top'));
  const setJoy = (x, y) => {
    const r = $('joystick-base').getBoundingClientRect(); let dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), d = Math.hypot(dx, dy);
    if (d > 42) { dx = (dx / d) * 42; dy = (dy / d) * 42; }
    inp.run = d > 31; $('joystick-base').classList.toggle('running', inp.run);
    $('joystick-knob').style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`; inp.jx = dx / 42; inp.jy = dy / 42;
  };
  const rstJoy = () => { inp.jid = null; inp.jm = inp.run = false; inp.jx = inp.jy = 0; $('joystick-base').classList.remove('active', 'running'); $('joystick-knob').style.transform = 'translate3d(0,0,0)'; };

  function handleSculptMove(cx, cy, dx, dy) {
    const dist = Math.hypot(dx, dy); if (dist < 1) return false;
    if (chapId === 0 && beat === 'sculpt_adam') {
      ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (!ray.intersectObject(clayHit, false).length && screenDist(clayMound.position, cx, cy) > 95) return false;
      sculptP = Math.min(1, sculptP + dist / 300); adam.rt.visible = true;
      adam.rt.scale.set(1.07 * (0.75 + 0.25 * sculptP), 1.07 * (0.2 + 0.8 * sculptP), 1.07 * (0.75 + 0.25 * sculptP));
      clayMound.scale.set(1.25 * (1 - sculptP * 0.8), 0.62 * (1 - sculptP * 0.85), 1.15 * (1 - sculptP * 0.8));
      setMeter(true, sculptP, '#d47c4e');
      if (Math.random() < 0.5) { burstAt(clayMound.position.x, clayMound.position.y + 0.35, clayMound.position.z, 2, 0x8c422c, 1.3, 8.5, 1.3, 0.4); sfx.rub(); }
      if (sculptP >= 1) { clayMound.visible = false; setMeter(false); adam.rt.scale.setScalar(1.07); sfx.awaken(); beat = 'sculpt_eve'; ribMesh.visible = true; orb.td = 7.4; saveNow(); }
      refreshUI(); return true;
    }
    if (chapId === 0 && beat === 'sculpt_eve' && ribDrag) {
      ribP = Math.min(1, ribP + dist / 240);
      if (ribP > 0.35) { eve.rt.visible = true; const k = (ribP - 0.35) / 0.65; eve.rt.scale.set(0.94 * (0.5 + 0.5 * k), 0.94 * (0.3 + 0.7 * k), 0.94 * (0.5 + 0.5 * k)); }
      if (Math.random() < 0.45) { burstAt(ribMesh.position.x, ribMesh.position.y, ribMesh.position.z, 2, 0xffe49c, 1.0, 4.0, 1.0, 0.4); sfx.rub(); }
      if (ribP >= 1) { ribMesh.visible = false; ribDrag = false; eve.rt.scale.setScalar(0.94); sfx.awaken(); beat = 'bond_explore'; gladeMarker.visible = true; orb.td = 14.5; saveNow(); }
      refreshUI(); return true;
    }
    if (chapId === 0 && beat === 'eat_fruit' && liftP < 1 && handDrag) {
      if (dy < 0) { liftP = Math.min(1, liftP + (-dy) / 130); if (liftP >= 1) { setMeter(true, 0, '#dc1c3b'); refreshUI(); } }
      return true;
    }
    return false;
  }

  function startCharPress(id, cx, cy) {
    if (beat === 'sculpt_eve') { if (screenDist(ribMesh.position, cx, cy) < 95 || hitCharScreen(cx, cy) === adam) { ribDrag = true; return true; } return false; }
    if (beat === 'eat_fruit') {
      if (liftP < 1) { const hp = new THREE.Vector3(); eve.rEl.getWorldPosition(hp); if (screenDist(hp, cx, cy) < 90) { handDrag = true; return true; } return false; }
      eatHold = true; sfx.uncannySwell(); return true;
    }
    const ch = hitCharScreen(cx, cy); if (!ch) return false;
    cTouch = { id, x: cx, y: cy, held: false }; clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!cTouch) return; cTouch.held = true;
      if (chapId === 0 && beat === 'bond_explore') {
        if (adam.lp.distanceTo(eve.lp) > 4.2) { eve.lp.copy(adam.lp).add(new THREE.Vector3(0.9, 0, 0.2)); eve.lp.y = edenGround(eve.lp.x, eve.lp.z); }
        holdHands = true; sfx.awaken(); refreshUI();
      }
    }, 280);
    return true;
  }

  function endCharPress(cx, cy) {
    eatHold = false; ribDrag = false; handDrag = false; clearTimeout(holdTimer);
    if (!cTouch) return false;
    const wasHeld = cTouch.held, moved = Math.hypot(cx - cTouch.x, cy - cTouch.y) > 16; cTouch = null;
    if (wasHeld || moved) return true;
    const now = performance.now();
    if (now - lastCharTap < 300) {
      lastCharTap = 0;
      if (chapId === 0 && beat === 'bond_explore' && holdHands) { holdHands = false; refreshUI(); }
    } else {
      lastCharTap = now;
      if (state === 'playing' && player.jy <= 0.02) player.jv = 6.6;
    }
    return true;
  }

  const tapSky = (cx, cy) => {
    if (state !== 'playing' || chapId !== 0) return;
    ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(skyHits, false); if (!h.length) return;
    const id = h[0].object.userData.cid; if (!id || (!save.done && id > save.prog)) return;
    sfx.travel(); flyTo(1.85, id, null, () => { saveNow(true); refreshUI(); });
  };

  const pinchDist = () => { const pts = Array.from(inp.cam.values()); return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y); };
  addEventListener('touchstart', e => {
    if (isUI(e.target) || $('settings-modal').classList.contains('open')) return;
    e.preventDefault(); if (state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (inJoy(t.clientX, t.clientY) && inp.jid === null) { inp.jid = t.identifier; $('joystick-base').classList.add('active'); setJoy(t.clientX, t.clientY); }
      else {
        if (inp.cam.size === 0) startCharPress(t.identifier, t.clientX, t.clientY);
        inp.cam.set(t.identifier, { x: t.clientX, y: t.clientY });
        if (inp.cam.size === 1) { inp.tx = t.clientX; inp.ty = t.clientY; inp.tt = performance.now(); inp.mv = false; }
        else if (inp.cam.size === 2) { clearTimeout(holdTimer); cTouch = null; inp.pinch = pinchDist(); }
      }
    }
  }, { passive: false });
  addEventListener('touchmove', e => {
    if ($('settings-modal').classList.contains('open')) return;
    e.preventDefault(); if (state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (t.identifier === inp.jid) setJoy(t.clientX, t.clientY);
      else if (inp.cam.has(t.identifier)) {
        const prev = inp.cam.get(t.identifier), dx = t.clientX - prev.x, dy = t.clientY - prev.y;
        prev.x = t.clientX; prev.y = t.clientY;
        if (cTouch && cTouch.id === t.identifier && Math.hypot(t.clientX - cTouch.x, t.clientY - cTouch.y) > 16) clearTimeout(holdTimer);
        if (inp.cam.size === 1) {
          if (Math.hypot(t.clientX - inp.tx, t.clientY - inp.ty) > 12) inp.mv = true;
          if (!handleSculptMove(t.clientX, t.clientY, dx, dy) && !(beat === 'eat_fruit' && liftP >= 1)) {
            orb.ty -= dx * 0.0068; orb.tp = clamp(orb.tp + dy * 0.0055, -0.45, 1.35);
          }
        } else if (inp.cam.size === 2) { const nd = pinchDist(); orb.td = clamp(orb.td - (nd - inp.pinch) * 0.045, 3.5, 36); inp.pinch = nd; inp.mv = true; }
      }
    }
  }, { passive: false });
  const touchEnd = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === inp.jid) rstJoy();
      else if (inp.cam.has(t.identifier)) {
        const used = endCharPress(t.clientX, t.clientY);
        if (!used && inp.cam.size === 1 && !inp.mv && performance.now() - inp.tt < 360) tapSky(t.clientX, t.clientY);
        inp.cam.delete(t.identifier); if (inp.cam.size === 2) inp.pinch = pinchDist();
      }
    }
  };
  addEventListener('touchend', touchEnd, { passive: false }); addEventListener('touchcancel', touchEnd, { passive: false });
  addEventListener('mousedown', e => {
    if (state !== 'playing' || isUI(e.target) || $('settings-modal').classList.contains('open')) return;
    if (inJoy(e.clientX, e.clientY)) { inp.jm = true; $('joystick-base').classList.add('active'); setJoy(e.clientX, e.clientY); }
    else { startCharPress(-1, e.clientX, e.clientY); inp.om = true; inp.lx = inp.tx = e.clientX; inp.ly = inp.ty = e.clientY; inp.tt = performance.now(); inp.mv = false; }
  });
  addEventListener('mousemove', e => {
    if (state !== 'playing') return;
    if (inp.jm) setJoy(e.clientX, e.clientY);
    else if (inp.om) { const dx = e.clientX - inp.lx, dy = e.clientY - inp.ly; inp.lx = e.clientX; inp.ly = e.clientY; if (Math.hypot(e.clientX - inp.tx, e.clientY - inp.ty) > 10) inp.mv = true; if (!handleSculptMove(e.clientX, e.clientY, dx, dy) && !(beat === 'eat_fruit' && liftP >= 1)) { orb.ty -= dx * 0.006; orb.tp = clamp(orb.tp + dy * 0.005, -0.45, 1.35); } }
  });
  addEventListener('mouseup', e => { if (inp.jm) rstJoy(); if (inp.om) { const u = endCharPress(e.clientX, e.clientY); if (!u && !inp.mv && performance.now() - inp.tt < 360) tapSky(e.clientX, e.clientY); } inp.om = false; });
  addEventListener('wheel', e => { if (state === 'playing') orb.td = clamp(orb.td + e.deltaY * 0.015, 3.5, 36); }, { passive: true });
  addEventListener('keydown', e => { inp.keys[e.code] = true; if (e.code === 'Space' && state === 'playing' && player.jy <= 0.02) player.jv = 6.6; });
  addEventListener('keyup', e => { inp.keys[e.code] = false; });
  const handleResize = () => { canvas.style.width = '100vw'; canvas.style.height = '100vh'; camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight); };
  addEventListener('resize', handleResize); addEventListener('orientationchange', () => setTimeout(handleResize, 120));

  /* Articulated Walk/Joints, Serpent Spline, Sleep & Uncanny Awakening */
  const clock = new THREE.Clock(), vF = new THREE.Vector3(), vR = new THREE.Vector3(), vM = new THREE.Vector3(), dQ = new THREE.Quaternion(), pUp = new THREE.Vector3(), vP = new THREE.Vector3(), vL = new THREE.Vector3(), vU = new THREE.Vector3();
  let saveT = 0;

  const walkAnim = (c, dt, sr, el) => {
    if (c.jy > 0.05) { c.lHip.rotation.x = -0.38; c.rHip.rotation.x = 0.25; c.lKnee.rotation.x = 0.55; c.rKnee.rotation.x = 0.35; c.lSh.rotation.x = c.rSh.rotation.x = -0.5; c.lEl.rotation.x = c.rEl.rotation.x = -0.4; return; }
    if (sr > 0.02) {
      c.wp += dt * (7.2 + sr * 5.2); const sw = Math.sin(c.wp) * Math.min(0.85, 0.65 * sr);
      c.lHip.rotation.x = sw; c.rHip.rotation.x = -sw;
      c.lKnee.rotation.x = Math.max(0, -sw * 0.9); c.rKnee.rotation.x = Math.max(0, sw * 0.9);
      c.lSh.rotation.x = -sw * 0.8; c.rSh.rotation.x = sw * 0.8;
      c.lEl.rotation.x = c.rEl.rotation.x = -0.25 - Math.abs(sw) * 0.35;
      c.md.position.y = Math.abs(Math.sin(c.wp)) * 0.08 * sr; c.wrap.rotation.z = Math.sin(c.wp) * 0.04 * sr;
    } else {
      const s = 1 - Math.min(1, dt * 10);
      [c.lHip, c.rHip, c.lKnee, c.rKnee, c.lSh, c.rSh, c.lEl, c.rEl].forEach(j => (j.rotation.x *= s));
      c.wrap.rotation.z *= s; c.md.position.y = Math.sin(el * 2.2) * 0.025;
    }
  };
  const stepJump = (c, dt) => {
    if (c.jy > 0 || c.jv !== 0) { c.jy += c.jv * dt; c.jv -= 18.5 * dt; if (c.jy <= 0) { c.jy = c.jv = 0; if (chapId === 0 && Math.hypot(c.lp.x, c.lp.z) > 1.9 && streamDist(c.lp.x, c.lp.z) < 1.45) splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); } }
  };
  const checkSplash = (c, dt, mv) => {
    if (c.sc > 0) c.sc -= dt;
    if (!mv || !c.rt.visible || c.sc > 0 || c.jy > 0.25) return;
    if (chapId === 0 && Math.hypot(c.lp.x, c.lp.z) > 1.9 && streamDist(c.lp.x, c.lp.z) < 1.32) { c.sc = 0.28; splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); }
    else if (chapId === 3 && c.lp.distanceTo(CHAPTERS[3].obj) < 2.2) { c.sc = 0.3; splashAt(c.rt.position.x, c.rt.position.y, c.rt.position.z); }
  };

  function updateEden(dt, el) {
    if (chapId !== 0 || state !== 'playing') return;
    if (beat === 'sculpt_eve' && ribMesh.visible) {
      const sp = adam.rt.position.clone().add(new THREE.Vector3(0.32, 0.98, 0.12)), ep = new THREE.Vector3(GLADE.x + 0.85, edenGround(GLADE.x + 0.85, GLADE.z) + 0.55, GLADE.z);
      ribMesh.position.lerpVectors(sp, ep, ribP); ribMesh.position.y += Math.sin(ribP * Math.PI) * 0.85; ribMesh.scale.set(1 + ribP * 1.4, 1 + ribP * 2.4, 1 + ribP); ribMesh.rotation.y = el * 1.4;
    }
    if (beat === 'bond_explore') {
      const sd = new THREE.Vector3(-adam.fd.z, 0, adam.fd.x), tgt = adam.lp.clone().addScaledVector(sd, holdHands ? 0.66 : 1.45).addScaledVector(adam.fd, holdHands ? 0 : -0.75);
      const dx = tgt.x - eve.lp.x, dz = tgt.z - eve.lp.z, dist = Math.hypot(dx, dz);
      if (dist > 0.2) {
        const sp = holdHands ? 9.2 : 5.2; eve.lp.x += (dx / dist) * Math.min(dist, sp * dt); eve.lp.z += (dz / dist) * Math.min(dist, sp * dt);
        eve.lp.y = edenGround(eve.lp.x, eve.lp.z); eve.fd.lerp(holdHands ? adam.fd : new THREE.Vector3(dx / dist, 0, dz / dist), Math.min(1, dt * 8)).normalize();
        walkAnim(eve, dt, Math.min(1.25, dist * 0.7), el); checkSplash(eve, dt, true);
      } else { eve.fd.lerp(adam.fd, Math.min(1, dt * 6)).normalize(); walkAnim(eve, dt, 0, el); }
      if (holdHands && dist < 1.2) {
        adam.rSh.rotation.set(-0.38, 0, -0.35); adam.rEl.rotation.set(-0.32, 0, 0.15);
        eve.lSh.rotation.set(-0.38, 0, 0.35); eve.lEl.rotation.set(-0.32, 0, -0.15);
      } else { adam.rSh.rotation.z = adam.rEl.rotation.z = eve.lSh.rotation.z = eve.lEl.rotation.z = 0; }
      eve.jy = adam.jy * (holdHands ? 0.9 : 0); syncChar(eve, CHAPTERS[0].c);
      bondGlow.position.lerpVectors(adam.rt.position, eve.rt.position, 0.5).y += 0.95; bondGlow.intensity = holdHands ? 0.95 : 0;

      /* Auto lie-down when both enter the Sims-style overlook marker */
      if (Math.hypot(adam.lp.x - MEADOW.x, adam.lp.z - MEADOW.z) < 2.35 && Math.hypot(eve.lp.x - MEADOW.x, eve.lp.z - MEADOW.z) < 3.4) {
        gladeMarker.visible = false; holdHands = false; bondGlow.intensity = 0; beat = 'rest_sky'; restT = 0; refreshUI();
      }
    }
    if (beat === 'rest_sky') {
      restT += dt; const k = smooth(0, 1.4, restT);
      [adam, eve].forEach(c => { c.md.position.y = -0.36 * k; c.md.rotation.x = -1.48 * k; c.lHip.rotation.x = c.rHip.rotation.x = -0.1 * k; c.lKnee.rotation.x = c.rKnee.rotation.x = 0.25 * k; c.hg.rotation.x = 0.22 * k; });
      /* Adam's eyelids physically close into sleep */
      const lidAng = -1.45 + 1.42 * smooth(1.2, 2.8, restT); adam.lids.forEach(l => (l.rotation.x = lidAng));
      if (restT >= 3.4) { resetPose(eve); beat = 'eve_solo'; player = eve; refreshUI(); saveNow(); }
    }
    if (beat === 'eve_solo' || beat === 'eat_fruit') {
      /* Sleeping Adam gently breathes with closed eyelids */
      adam.md.position.y = -0.36 + Math.sin(el * 1.5) * 0.018; adam.md.rotation.x = -1.48; adam.hg.rotation.x = 0.22; adam.lids.forEach(l => (l.rotation.x = -0.03));
      rustleCD -= dt; const de = Math.hypot(eve.lp.x - GROVE.x, eve.lp.z - GROVE.z);
      if (beat === 'eve_solo' && de < 11.5 && rustleCD <= 0) { rustleCD = 4.2 + Math.random() * 2.5; sfx.rustle(); }

      /* Segmented Serpent physically uncoils downward along 3D trunk spline */
      if (tokGroup) {
        const tu = de < 6.5 || beat === 'eat_fruit' ? 1 : 0; tokGroup.userData.uncoil += (tu - tokGroup.userData.uncoil) * Math.min(1, dt * 1.8);
        const u = tokGroup.userData.uncoil;
        serpentSegs.forEach((seg, idx) => {
          const sFrac = idx / 23, coilAng = sFrac * 10.5 + el * 0.35, coilX = Math.cos(coilAng) * 0.65, coilY = 4.8 + sFrac * 0.9, coilZ = Math.sin(coilAng) * 0.65;
          const descAng = sFrac * 4.5, descX = -1.85 + Math.sin(descAng) * 0.45 + sFrac * 1.6, descY = 2.6 + sFrac * 2.6 + Math.sin(el * 2 + sFrac * 4) * 0.05, descZ = Math.cos(descAng) * 0.45;
          seg.position.set(coilX + (descX - coilX) * u, coilY + (descY - coilY) * u, coilZ + (descZ - coilZ) * u);
          if (idx === 0) seg.lookAt(eve.rt.position.x - GROVE.x, 1.5, eve.rt.position.z - GROVE.z);
        });
      }
      /* Auto-trigger uncanny close-up eating climax when Eve reaches the Tree of Knowledge */
      if (beat === 'eve_solo' && de < 4.0) {
        if (crimsonFruits.length) crimsonFruits[0].visible = false;
        beat = 'eat_fruit'; liftP = 0; eatP = 0; eatHold = false; handFruit.visible = true;
        eve.fd.set(GROVE.x - eve.lp.x, 0, GROVE.z - eve.lp.z).normalize(); syncChar(eve, CHAPTERS[0].c);
        orb.td = 3.5; orb.tp = 0.08; orb.ty = Math.atan2(eve.fd.x, eve.fd.z) + 0.38; refreshUI();
      }
    }
    if (beat === 'eat_fruit') {
      /* Articulated shoulder + elbow lift fruit to mouth */
      eve.rSh.rotation.set(-0.35 - liftP * 1.15, 0, 0.12 + liftP * 0.18); eve.rEl.rotation.set(-0.35 - liftP * 1.35, 0, 0);
      if (liftP >= 1 && eatHold) {
        eatP = Math.min(1, eatP + dt / 1.8); setMeter(true, eatP, '#dc1c3b');
        const chew = Math.abs(Math.sin(el * 14)); eve.mouth.scale.set(1.2, 1 + chew * 2.8, 1); eve.hg.rotation.x = 0.08 + chew * 0.09;
        /* Uncanny eye widening & luminous orb transformation */
        eve.eyeGrps.forEach(e => e.scale.setScalar(1 + eatP * 0.58)); eve.scMat.emissiveIntensity = eatP * 1.65;
        if (eatP >= 1) {
          handFruit.visible = false; eatHold = false; setMeter(false); eve.mouth.scale.set(1, 1, 1);
          eve.rSh.rotation.set(0, 0, 0); eve.rEl.rotation.set(0, 0, 0);
          beat = 'beat4_sorrow'; restT = 0; sfx.thunder();
          resetPose(adam); adam.lp.set(GROVE.x - 5.5, edenGround(GROVE.x - 5.5, GROVE.z - 8.5), GROVE.z - 8.5);
          orb.td = 14.5; orb.tp = 0.35; refreshUI();
        }
      } else { eve.mouth.scale.set(1, 1, 1); eve.hg.rotation.x = 0; }
    }
    if (beat === 'beat4_sorrow') {
      restT += dt; const m = Math.min(1, restT / 1.8);
      skyU.topColor.value.copy(skyTgt.top).lerp(new THREE.Color(0x16071c), m); skyU.midColor.value.copy(skyTgt.mid).lerp(new THREE.Color(0x451232), m);
      skyU.horizonColor.value.copy(skyTgt.horizon).lerp(new THREE.Color(0x731832), m); scene.fog.color.copy(skyTgt.fog).lerp(new THREE.Color(0x361128), m);
      sun.intensity = 0.85 - 0.55 * m; sun.color.setHex(0xff8ca8); hemi.intensity = 0.55 - 0.25 * m;
      const dx = eve.lp.x - 1.1 - adam.lp.x, dz = eve.lp.z - 0.4 - adam.lp.z, d = Math.hypot(dx, dz);
      if (d > 0.35) { adam.lp.x += (dx / d) * 4.4 * dt; adam.lp.z += (dz / d) * 4.4 * dt; adam.lp.y = edenGround(adam.lp.x, adam.lp.z); adam.fd.set(dx / d, 0, dz / d); walkAnim(adam, dt, 0.85, el); }
      else { walkAnim(adam, dt, 0, el); adam.hg.rotation.x = eve.hg.rotation.x = 0.38; }
      syncChar(adam, CHAPTERS[0].c);
      if (restT >= 3.2) {
        if (!save.done && save.prog < 1) save.prog = 1;
        beat = 'complete'; refreshPlanetColors(); sfx.complete();
        flyTo(2.1, 1, null, () => { saveNow(true); refreshUI(); });
      }
    }
  }

  function updatePlayer(dt, el) {
    const ch = CHAPTERS[chapId], pc = player; stepJump(pc, dt);
    if (state === 'playing' && joyOn()) {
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
          pc.lp.x = nx; pc.lp.z = nz; pc.lp.y += (edenGround(nx, nz) - pc.lp.y) * Math.min(1, dt * 16); pc.fd.lerp(vM, Math.min(1, dt * 11)).normalize();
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
      if (ch.p && pc.lp.distanceTo(ch.obj) <= ch.td) {
        sfx.complete(); burstAt(pc.rt.position.x, pc.rt.position.y + 1.2, pc.rt.position.z, 18, 0xffd166, 2.2, 2.0, 2.4, 0.9);
        if (!save.done) {
          if (chapId < 5) { if (save.prog < chapId + 1) save.prog = chapId + 1; refreshPlanetColors(); flyTo(2.0, chapId + 1, null, () => { saveNow(true); refreshUI(); }); }
          else { save.prog = 5; save.done = true; refreshPlanetColors(); saveNow(true); flyTo(2.0, 0, null, refreshUI); }
        } else flyTo(1.9, 0, null, refreshUI);
      }
      if ((saveT += dt) >= 1.5) { saveT = 0; saveNow(); }
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05), el = clock.elapsedTime;
    waterU.value = el; starMat.opacity = 0.78 + 0.22 * Math.sin(el * 1.8);

    if (state === 'bigbang') {
      bbT += dt;
      if (!bbBurst) { bbBurst = true; burstAt(0, 2, 0, 56, [0xffffff, 0xffd166, 0xff85a1, 0x38cfff], 1.5, 0, 16, 1.5); }
      const k = smooth(0, 2.2, bbT), sc = k < 1 ? k + Math.sin(k * Math.PI) * 0.06 : 1;
      bbSpark.scale.setScalar(1 + bbT * 18); bbSpark.material.opacity = Math.max(0, 1 - bbT * 0.9); if (bbSpark.material.opacity <= 0) bbSpark.visible = false;
      edenGroup.scale.setScalar(Math.max(0.001, sc)); tolGroup.scale.setScalar(Math.max(0.001, smooth(0.25, 2.35, bbT)));
      if (bbT >= 2.4) { state = 'title'; $('title-screen').classList.add('visible'); }
    }

    updateEden(dt, el); updatePlayer(dt, el);

    if (gladeMarker.visible) { gladeMarker.userData.pb.rotation.y = el * 1.8; gladeMarker.userData.pb.position.y = 2.15 + Math.sin(el * 2.5) * 0.2; }
    const storm = chapId === 0 && beat === 'beat4_sorrow' ? 5.2 : 1;
    if (leavesGrp.visible) leaves.forEach(l => {
      const u = l.userData; u.y -= u.fy * dt * (storm > 1 ? 1.8 : 1); u.r += u.dr * dt * storm; u.a += (u.sw + Math.sin(el * 1.4 + u.ph) * 0.14) * dt * storm;
      const sw = Math.sin(el * 2.1 + u.ph) * 0.35 * storm; l.position.set(Math.cos(u.a) * u.r + sw, u.y, Math.sin(u.a) * u.r - sw * 0.6);
      l.rotation.set(el * 1.6 * storm + u.ph, el * 1.2 + u.ph, Math.sin(el * 2 + u.ph) * 0.65); if (u.y < -2 || u.r > 28.5) resetLeaf(l, false);
    });
    particles.forEach(s => { if (!s.act) return; if ((s.t += dt) >= s.max) { s.act = s.o.visible = false; return; } s.vy -= s.g * dt; s.o.position.x += s.vx * dt; s.o.position.y += s.vy * dt; s.o.position.z += s.vz * dt; s.m.opacity = 0.95 * (1 - s.t / s.max); });
    ripples.forEach(r => { if (!r.act) return; if ((r.t += dt) >= r.max) { r.act = r.o.visible = false; return; } const k = r.t / r.max; r.o.scale.setScalar(1 + k * 2.6); r.m.opacity = 0.8 * (1 - k); });

    wfMeshes.forEach(w => { const p = w.geometry.attributes.position, b = w.userData.base, od = w.userData.od; for (let k = 0; k < p.count; k++) { const v = b[k * 5 + 3], wv = Math.sin(v * 14 - el * 8.5 + b[k * 5 + 4] * 5) * 0.16 * v; p.setXYZ(k, b[k * 5] + od.x * wv, b[k * 5 + 1], b[k * 5 + 2] + od.z * wv); } p.needsUpdate = true; });
    foamDrops.forEach(f => { const u = f.userData, t = el * u.sp + u.ph, b = Math.sin(t); f.position.set(u.bp.x + u.od.x * Math.cos(t * 0.85) * 0.18, u.bp.y + b * (u.rim ? 0.16 : 0.28), u.bp.z + u.od.z * Math.cos(t * 0.85) * 0.18); f.scale.copy(u.bs).multiplyScalar(1 + b * 0.16); f.rotation.y += dt * 0.6; });
    for (let id = 1; id <= 5; id++) planetGrps[id].position.y = chapId === id && state !== 'title' && state !== 'bigbang' ? planetGrps[id].userData.by : planetGrps[id].userData.by + Math.sin(el * 0.6 + planetGrps[id].userData.ph) * 0.55;

    if (state === 'bigbang' || state === 'title') {
      const a = innerWidth / Math.max(1, innerHeight); tPos.set(-3.5, 9.2, a < 0.72 ? 43 : a < 1 ? 37 : 31);
      camera.up.set(0, 1, 0); camera.position.set(tPos.x + Math.sin(el * 0.22) * 1.2, tPos.y + Math.sin(el * 0.31) * 0.35, tPos.z); camera.lookAt(tLook); alignTitle();
    } else if (state === 'transition' && sweep.act) {
      sweep.t = Math.min(1, sweep.t + dt / sweep.dur); const t = sweep.t, k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(sweep.sp, sweep.ep, k); if (chapId) camera.position.y += Math.sin(k * Math.PI) * 8.5;
      sweep.cl.lerpVectors(sweep.sl, sweep.el, k); sweep.cu.lerpVectors(sweep.su, sweep.eu, k).normalize(); camera.up.copy(sweep.cu); camera.lookAt(sweep.cl);
      if (sweep.t >= 1) { sweep.act = false; state = 'playing'; if (sweep.fn) { const fn = sweep.fn; sweep.fn = null; fn(); } }
    } else {
      const sm = Math.min(1, dt * 11); orb.y += (orb.ty - orb.y) * sm; orb.p += (orb.tp - orb.p) * sm; orb.d += (orb.td - orb.d) * sm; orb.up.lerp(player.up, Math.min(1, dt * 8)).normalize();
      vL.copy(chapId === 0 && (beat === 'sculpt_adam' || beat === 'sculpt_eve') ? vP.set(GLADE.x, edenGround(GLADE.x, GLADE.z) + 0.9, GLADE.z) : chapId === 0 && beat === 'eat_fruit' ? eve.rt.position.clone().addScaledVector(orb.up, 1.32) : player.rt.position.clone().addScaledVector(orb.up, 1.35));
      orb.look.lerp(vL, Math.min(1, dt * 10)); behindPose(vP, vL, vU); camera.up.copy(orb.up); camera.position.copy(vP); camera.lookAt(orb.look);
    }
    renderer.render(scene, camera);
  }
  animate();
})();
