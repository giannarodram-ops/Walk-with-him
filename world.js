window.World = (() => {
  const w = window.innerWidth || 800, h = window.innerHeight || 600;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 350);
  camera.position.set(0, 6, 16);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;

  const attach = () => { if (document.body && !renderer.domElement.parentNode) document.body.appendChild(renderer.domElement); };
  if (document.body) attach(); else window.addEventListener('DOMContentLoaded', attach);
  window.addEventListener('resize', () => {
    const nw = window.innerWidth || 800, nh = window.innerHeight || 600;
    camera.aspect = nw / nh; camera.updateProjectionMatrix(); renderer.setSize(nw, nh);
  });

  let mode = 'eden', treeOfKnowledge = null, jesus = null, audioCtx = null, ambientStarted = false;
  const rootGroup = new THREE.Group(), chars = [], leaves = [], splashes = [], clouds = [], planets = [], starMats = [];
  scene.add(rootGroup);

  const M = (color, opts) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0.04 }, opts || {}));

  function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    if (mode === 'ch1') return 0.5 * Math.sin(x * 0.14) * Math.cos(z * 0.14) + 0.25 * Math.sin((x - z) * 0.22);
    let y = 0.65 + 0.45 * Math.sin(x * 0.16) * Math.cos(z * 0.16) + 0.25 * Math.cos((x + z) * 0.28);
    if (r < 4.5) y += (1 - r / 4.5) * 0.65;
    if (r > 2.2) {
      const d = Math.abs(x) >= Math.abs(z) ? Math.abs(z - Math.sin(x * 0.22) * 1.1) : Math.abs(x - Math.sin(z * 0.22) * 1.1);
      const carve = Math.exp(-(d * d) / 1.45);
      y = y * (1 - carve) + (-0.42) * carve;
    }
    if (r > 32) y -= (r - 32) * 2.8;
    return y;
  }

  function clearWorld() {
    while (rootGroup.children.length) rootGroup.remove(rootGroup.children[0]);
    while (chars.length) scene.remove(chars.pop());
    leaves.length = splashes.length = clouds.length = planets.length = starMats.length = 0;
    treeOfKnowledge = jesus = null;
  }

  function addLights(bgCol, fogCol, fogDens, hemiSky, hemiInt, sunCol, sunInt) {
    scene.background = new THREE.Color(bgCol);
    scene.fog = new THREE.FogExp2(fogCol, fogDens);
    const hemi = new THREE.HemisphereLight(hemiSky, 0x3b634b, hemiInt);
    const sun = new THREE.DirectionalLight(sunCol, sunInt);
    sun.position.set(18, 28, 14); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    rootGroup.add(hemi, sun);
  }

  function buildTerrain(radius, col) {
    const size = radius * 2 + 4, geo = new THREE.PlaneGeometry(size, size, 84, 84);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (radius === 32 && r > 32) {
        const s = 32.1 / r; pos.setXYZ(i, x * s, r > 33 ? -6.5 : -2.5, z * s);
      } else pos.setY(i, getTerrainHeight(x, z));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, M(col, { roughness: 0.9 }));
    mesh.receiveShadow = true; rootGroup.add(mesh);
  }

  function addCosmos(dist, yBase, pScale, lockedStart) {
    [0xfff8e7, 0xbfd4ff].forEach((col, g) => {
      const sv = [];
      for (let i = 0; i < 350; i++) {
        const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = 80 + Math.random() * 55;
        sv.push(Math.sin(b) * Math.cos(a) * r, Math.abs(Math.cos(b)) * r * 0.75 + 4, Math.sin(b) * Math.sin(a) * r);
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
      const mat = new THREE.PointsMaterial({ color: col, size: g ? 0.55 : 0.8, transparent: true, opacity: 0.9, fog: false });
      starMats.push(mat); rootGroup.add(new THREE.Points(sg, mat));
    });
    [0xe68ca6, 0xf4c96b, 0x8ec3f6, 0x6ab88a, 0xc3a6f0].forEach((pastel, i) => {
      const p = new THREE.Group(), a = (i - 2) * 0.52;
      p.position.set(Math.sin(a) * dist, yBase + (i % 2 ? 5.5 : 0) - Math.abs(i - 2) * 1.2, -Math.cos(a) * dist);
      const col = lockedStart ? 0x7c8088 : pastel;
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35 * pScale, 1), M(col, { emissive: col, emissiveIntensity: lockedStart ? 0 : 0.28, fog: false }));
      const detail = new THREE.Mesh(new THREE.ConeGeometry(0.35 * pScale, 0.95 * pScale, 6), M(col, { emissive: col, emissiveIntensity: 0.2, fog: false }));
      detail.position.y = 1.6 * pScale; p.add(core, detail);
      if (i % 2 === 0) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1 * pScale, 0.08 * pScale, 6, 28), M(0xfff1d0, { emissive: pastel, emissiveIntensity: 0.25, fog: false }));
        ring.rotation.x = 1.22; p.add(ring);
      }
      p.userData = {
        unlocked: !lockedStart, pastel,
        setUnlocked(u) {
          this.unlocked = u; const c = new THREE.Color(u ? pastel : 0x7c8088);
          core.material.color.copy(c); core.material.emissive.setHex(u ? pastel : 0x000000);
          core.material.emissiveIntensity = u ? 0.28 : 0; detail.material.color.copy(c);
        }
      };
      planets.push(p); rootGroup.add(p);
    });
  }

  function createCharacter(opts) {
    const o = opts || {}, role = o.role || 'adam';
    const skin = o.skinColor || (role === 'eve' ? 0xf6d5c3 : role === 'jesus' ? 0xe5b899 : 0xedc3a7);
    const hairCol = o.hairColor || (role === 'eve' ? 0xd99b66 : role === 'jesus' ? 0x6b442a : 0x7c5035);
    const robeCol = o.robeColor || (role === 'jesus' ? 0xfaf6ee : role === 'eve' ? 0xf3d6df : 0xd5e8dc);
    const hasJaw = o.hasJaw !== undefined ? o.hasJaw : role === 'eve';
    const g = new THREE.Group(), torso = new THREE.Group();
    torso.position.y = 0.88; g.add(torso);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 7), M(robeCol));
    body.position.y = 0.31; body.castShadow = true; torso.add(body);
    if (role === 'jesus') {
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.14, 7), M(0xdcb46b));
      sash.position.y = 0.35; torso.add(sash);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.72, 8), M(robeCol));
      skirt.position.y = -0.32; torso.add(skirt);
    }
    const head = new THREE.Group(); head.position.y = 0.74; torso.add(head);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), M(skin));
    skull.castShadow = true; head.add(skull);
    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.215, 1), M(hairCol));
    hair.position.set(0, 0.05, -0.03); hair.scale.set(1.04, role === 'eve' ? 1.35 : 0.92, 1.05); head.add(hair);
    if (role === 'jesus') {
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), M(hairCol));
      beard.rotation.x = Math.PI; beard.position.set(0, -0.13, 0.1); head.add(beard);
    }
    const makeEye = (sx) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), M(0x2a2422));
      eye.position.set(sx * 0.075, 0.02, 0.175); head.add(eye);
      const lid = new THREE.Group(); lid.position.set(sx * 0.075, 0.02, 0.175);
      lid.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), M(skin)));
      lid.rotation.x = -0.9; head.add(lid); return lid;
    };
    const leftEyelid = makeEye(-1), rightEyelid = makeEye(1);
    let jaw = null;
    if (hasJaw) {
      jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.08);
      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.11), M(skin));
      chin.position.set(0, -0.02, 0.05); jaw.add(chin);
      const lips = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), M(0xd97d82));
      lips.position.set(0, 0.005, 0.105); jaw.add(lips); head.add(jaw);
    }
    const limb = (parent, px, py, r1, r2, len, col) => {
      const p = new THREE.Group(); p.position.set(px, py, 0); parent.add(p);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, 6), M(col));
      m.position.y = -len / 2; m.castShadow = true; p.add(m); return p;
    };
    const leftShoulder = limb(torso, -0.24, 0.54, 0.055, 0.045, 0.28, robeCol);
    const leftElbow = limb(leftShoulder, 0, -0.28, 0.042, 0.035, 0.26, skin);
    const rightShoulder = limb(torso, 0.24, 0.54, 0.055, 0.045, 0.28, robeCol);
    const rightElbow = limb(rightShoulder, 0, -0.28, 0.042, 0.035, 0.26, skin);
    const legCol = role === 'jesus' ? robeCol : skin;
    const leftHip = limb(g, -0.1, 0.88, 0.07, 0.058, 0.44, legCol);
    const leftKnee = limb(leftHip, 0, -0.44, 0.056, 0.042, 0.44, legCol);
    const rightHip = limb(g, 0.1, 0.88, 0.07, 0.058, 0.44, legCol);
    const rightKnee = limb(rightHip, 0, -0.44, 0.056, 0.042, 0.44, legCol);
    g.parts = { torso, head, leftEyelid, rightEyelid, jaw, leftShoulder, leftElbow, rightShoulder, rightElbow, leftHip, leftKnee, rightHip, rightKnee };
    g.blink = (v = 1) => { leftEyelid.rotation.x = rightEyelid.rotation.x = -0.9 + v * 1.1; };
    g.setMouth = (v = 0) => { if (jaw) jaw.rotation.x = v * 0.45; };
    chars.push(g); scene.add(g); return g;
  }

  function makeTree(x, z, style, scale = 1) {
    const g = new THREE.Group(); g.position.set(x, getTerrainHeight(x, z), z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 2.2 * scale, 7), M(0x7c5842));
    trunk.position.y = 1.1 * scale; trunk.castShadow = true; g.add(trunk);
    const col = [0xe68ca6, 0x74c298, 0xf0a67e, 0xb197e0, 0xf4c96b][style % 5];
    if (style % 3 === 0) {
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry((1.25 - i * 0.28) * scale, 1.4 * scale, 7), M(col));
        c.position.y = (1.9 + i * 0.85) * scale; c.castShadow = true; g.add(c);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry((0.95 - i * 0.12) * scale, 0), M(col));
        b.position.set((i - 1) * 0.45 * scale, (2.2 + (i === 1 ? 0.5 : 0)) * scale, (i % 2 - 0.5) * 0.3 * scale);
        b.castShadow = true; g.add(b);
      }
    }
    rootGroup.add(g); return g;
  }

  function buildTreeOfLife() {
    const g = new THREE.Group(), bark = M(0x4e3222, { roughness: 0.95 });
    g.position.set(0, getTerrainHeight(0, 0) - 0.15, 0);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2, root = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 3.6, 6), bark);
      root.position.set(Math.cos(a) * 1.55, 0.35, Math.sin(a) * 1.55);
      root.rotation.set(0, -a, -1.18); root.castShadow = true; g.add(root);
    }
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.05 - i * 0.15, 1.25 - i * 0.16, 2.6, 7), bark);
      seg.position.set(Math.sin(i * 1.3) * 0.35, 1.2 + i * 2.1, Math.cos(i * 1.1) * 0.3);
      seg.rotation.set(Math.cos(i) * 0.14, i * 0.55, Math.sin(i) * 0.16); seg.castShadow = true; g.add(seg);
    }
    const puffCols = [0xf4c96b, 0xf0a67e, 0xe68ca6];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3, bough = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 4.8, 6), bark);
      bough.position.set(Math.cos(a) * 1.9, 9.1, Math.sin(a) * 1.9);
      bough.rotation.set(0, -a, -0.78); bough.castShadow = true; g.add(bough);
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399, r = i < 4 ? i * 0.9 : 2.6 + (i % 4) * 1.15, y = i < 4 ? 13.4 - i * 0.3 : 9.6 + (i % 3) * 1.35;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9 + (i % 3) * 0.45, 1), M(puffCols[i % 3], { emissive: puffCols[i % 3], emissiveIntensity: 0.08 }));
      puff.position.set(Math.cos(a) * r, y, Math.sin(a) * r); puff.scale.y = 0.72; puff.castShadow = true; g.add(puff);
    }
    rootGroup.add(g);
  }

  function buildEden() {
    mode = 'eden'; clearWorld();
    addLights(0x120e29, 0x1e1842, 0.004, 0xd8c6ff, 0.45, 0xffe8c8, 0.72);
    buildTerrain(32, 0x6ab88a);
    addCosmos(52, 17, 2.2, false);
    const waterMat = M(0x36bfb4, { transparent: true, opacity: 0.8, roughness: 0.18, metalness: 0.1 });
    const foamMat = M(0xf0ffff, { emissive: 0xbef5f5, emissiveIntensity: 0.25, roughness: 0.45 });
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      const geo = new THREE.PlaneGeometry(2.6, 30, 6, 36); geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getZ(i) + 17.2, bend = Math.sin(v * 0.22) * 1.1;
        p.setXYZ(i, dx ? dx * v : u + bend, -0.06, dz ? dz * v : u + bend);
      }
      geo.computeVertexNormals(); rootGroup.add(new THREE.Mesh(geo, waterMat));
      for (let f = 0; f < 9; f++) {
        const foam = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + Math.random() * 0.28, 0), foamMat);
        const edge = 31.8, bend = Math.sin(edge * 0.22) * 1.1, spread = (f - 4) * 0.42;
        foam.position.set(dx ? dx * edge : bend + spread, -0.15 - Math.random() * 0.6, dz ? dz * edge : bend + spread);
        foam.scale.y = 0.5; rootGroup.add(foam);
      }
    });
    buildTreeOfLife();
    treeOfKnowledge = makeTree(17, 6.5, 2, 1.5);
    treeOfKnowledge.children.forEach((c, i) => { if (i > 0) c.material = M(0x3b5e4c); });
    for (let i = 0; i < 6; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), M(0xd92638, { emissive: 0x6e0d18, emissiveIntensity: 0.4 }));
      const a = (i * Math.PI) / 3; fruit.position.set(Math.cos(a) * 1.1, 3.2 + (i % 2) * 0.5, Math.sin(a) * 1.1);
      treeOfKnowledge.add(fruit);
    }
    treeOfKnowledge.visible = false;
    for (let i = 0; i < 28; i++) {
      const a = i * 2.399, r = 7.5 + ((i * 0.85) % 21.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (getTerrainHeight(x, z) > 0.12) makeTree(x, z, i, 0.78 + (i % 3) * 0.22);
    }
    for (let i = 0; i < 36; i++) {
      const a = i * 1.73, r = 5 + ((i * 1.9) % 24), x = Math.cos(a) * r, z = Math.sin(a) * r, ty = getTerrainHeight(x, z);
      if (ty > 0.08) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.15, 0), M(i % 2 ? 0x4f9c71 : 0x6ab88a));
        bush.position.set(x, ty + 0.22, z); bush.scale.y = 0.65; rootGroup.add(bush);
      }
    }
    for (let i = 0; i < 40; i++) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), M([0xe68ca6, 0xf4c96b, 0xf0a67e][i % 3], { side: THREE.DoubleSide }));
      leaf.position.set((Math.random() - 0.5) * 44, 3 + Math.random() * 10, (Math.random() - 0.5) * 44);
      leaf.userData.vy = 0.4 + Math.random() * 0.5; leaves.push(leaf); rootGroup.add(leaf);
    }
    camera.position.set(0, 7.5, 21);
  }

  function buildSkyMap() {
    mode = 'skymap'; clearWorld();
    addLights(0x120e29, 0x1e1842, 0.008, 0xb8c4ff, 0.6, 0xfff0dd, 0.9);
    addCosmos(12, 0, 1.0, true);
    camera.position.set(0, 2, 16);
  }

  function enterChapter1() {
    mode = 'ch1'; clearWorld();
    addLights(0x8ecdf8, 0xbbe2fb, 0.011, 0x8ecdf8, 0.65, 0xfff5dc, 1.05);
    buildTerrain(40, 0x6ab88a);
    for (let i = 0; i < 12; i++) {
      const cl = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + (j === 1 ? 0.4 : 0), 1), M(0xffffff, { roughness: 0.95 }));
        puff.position.x = (j - 1) * 1.1; cl.add(puff);
      }
      cl.position.set((Math.random() - 0.5) * 60, 12 + Math.random() * 5, (Math.random() - 0.5) * 50);
      clouds.push(cl); rootGroup.add(cl);
    }
    jesus = createCharacter({ role: 'jesus' });
    jesus.position.set(2.2, getTerrainHeight(2.2, -2), -2);
    camera.position.set(0, 4.5, 11);
    return jesus;
  }

  function spawnSplash(pos) {
    for (let i = 0; i < 8; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 5), M(0xe6ffff, { transparent: true, opacity: 0.85 }));
      drop.position.set(pos.x, pos.y + 0.08, pos.z);
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 1.4;
      drop.userData = { vx: Math.cos(a) * sp, vy: 1.6 + Math.random(), vz: Math.sin(a) * sp, life: 0.55 };
      splashes.push(drop); rootGroup.add(drop);
    }
  }

  function playAudio(type) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    if (type === 'ambient' && !ambientStarted) {
      ambientStarted = true;
      const notes = [261.63, 329.63, 392.0, 523.25];
      [130.81, 196.0].forEach((f, idx) => {
        const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f; gn.gain.value = idx ? 0.018 : 0.025;
        o.connect(gn).connect(audioCtx.destination); o.start();
      });
      setInterval(() => {
        const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
        o.type = 'triangle'; o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
        gn.gain.setValueAtTime(0.001, audioCtx.currentTime);
        gn.gain.exponentialRampToValueAtTime(0.025, audioCtx.currentTime + 0.4);
        gn.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 3.2);
        o.connect(gn).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 3.3);
      }, 3600);
    } else if (type === 'splash') {
      const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.18), audioCtx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = audioCtx.createBufferSource(), flt = audioCtx.createBiquadFilter(), gn = audioCtx.createGain();
      src.buffer = buf; flt.type = 'bandpass'; flt.frequency.value = 900;
      gn.gain.setValueAtTime(0.04, now); gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      src.connect(flt).connect(gn).connect(audioCtx.destination); src.start(now);
    }
  }

  function update(dt) {
    const step = dt || 0.016, t = performance.now() * 0.001;
    starMats.forEach((m, i) => { m.opacity = 0.65 + 0.35 * Math.sin(t * (2.2 + i) + i * 1.7); });
    leaves.forEach((l) => {
      l.position.y -= l.userData.vy * step; l.rotation.z += step; l.position.x += Math.sin(l.position.y) * step * 0.4;
      if (l.position.y < 0.2) l.position.y = 10 + Math.random() * 4;
    });
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]; s.userData.life -= step; s.userData.vy -= 6.5 * step;
      s.position.x += s.userData.vx * step; s.position.y += s.userData.vy * step; s.position.z += s.userData.vz * step;
      s.material.opacity = Math.max(0, s.userData.life * 1.5);
      if (s.userData.life <= 0) { rootGroup.remove(s); splashes.splice(i, 1); }
    }
    planets.forEach((p, i) => { p.rotation.y += step * 0.25; p.position.y += Math.sin(t + i) * 0.004; });
    clouds.forEach((c) => { c.position.x += step * 0.45; if (c.position.x > 35) c.position.x = -35; });
  }

  return {
    scene, camera, renderer, getTerrainHeight, playAudio, spawnSplash, createCharacter,
    buildEden, buildSkyMap, enterChapter1, update, planets,
    getTreeOfKnowledge: () => treeOfKnowledge, getJesus: () => jesus
  };
})();
