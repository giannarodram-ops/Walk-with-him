window.World = (() => {
  const w = window.innerWidth || 800;
  const h = window.innerHeight || 600;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 300);
  camera.position.set(0, 6, 16);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;

  const attachCanvas = () => {
    if (document.body && !renderer.domElement.parentNode) {
      document.body.appendChild(renderer.domElement);
    }
  };
  if (document.body) attachCanvas();
  else window.addEventListener('DOMContentLoaded', attachCanvas);

  window.addEventListener('resize', () => {
    const nw = window.innerWidth || 800;
    const nh = window.innerHeight || 600;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });

  let mode = 'eden';
  const rootGroup = new THREE.Group();
  const chars = [];
  const leaves = [];
  const splashes = [];
  const clouds = [];
  const planets = [];
  let treeOfKnowledge = null;
  let jesus = null;
  let audioCtx = null;
  let ambientStarted = false;
  scene.add(rootGroup);

  const M = (color, opts) => new THREE.MeshStandardMaterial(
    Object.assign({ color: color, roughness: 0.78, metalness: 0.05 }, opts || {})
  );

  function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    if (mode === 'ch1') {
      return 0.5 * Math.sin(x * 0.14) * Math.cos(z * 0.14) + 0.25 * Math.sin((x - z) * 0.22);
    }
    let y = 0.65 + 0.45 * Math.sin(x * 0.16) * Math.cos(z * 0.16) + 0.25 * Math.cos((x + z) * 0.28);
    if (r < 4.5) y += (1 - r / 4.5) * 0.65;
    if (r > 2.2) {
      const d = Math.abs(x) >= Math.abs(z)
        ? Math.abs(z - Math.sin(x * 0.22) * 1.1)
        : Math.abs(x - Math.sin(z * 0.22) * 1.1);
      const carve = Math.exp(-(d * d) / 1.45);
      y = y * (1 - carve) + (-0.42) * carve;
    }
    if (r > 32) y -= (r - 32) * 2.8;
    return y;
  }

  function clearWorld() {
    while (rootGroup.children.length) rootGroup.remove(rootGroup.children[0]);
    while (chars.length) scene.remove(chars.pop());
    leaves.length = 0;
    splashes.length = 0;
    clouds.length = 0;
    planets.length = 0;
    treeOfKnowledge = null;
    jesus = null;
  }

  function addLights(skyCol, sunCol, sunInt, fogCol, fogDens) {
    scene.background = new THREE.Color(skyCol);
    scene.fog = new THREE.FogExp2(fogCol, fogDens);
    const hemi = new THREE.HemisphereLight(skyCol, 0x6ba882, 0.85);
    const sun = new THREE.DirectionalLight(sunCol, sunInt);
    sun.position.set(18, 28, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    rootGroup.add(hemi, sun);
  }

  function buildTerrain(radius, col) {
    const size = radius * 2 + 4;
    const geo = new THREE.PlaneGeometry(size, size, 84, 84);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (radius === 32 && r > 32) {
        const s = 32.1 / r;
        x *= s;
        z *= s;
        pos.setXYZ(i, x, r > 33 ? -6.5 : -2.5, z);
      } else {
        pos.setY(i, getTerrainHeight(x, z));
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, M(col, { roughness: 0.88 }));
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
  }

  function createCharacter(opts) {
    const o = opts || {};
    const role = o.role || 'adam';
    const skin = o.skinColor || (role === 'eve' ? 0xf6d5c3 : role === 'jesus' ? 0xe5b899 : 0xedc3a7);
    const hairCol = o.hairColor || (role === 'eve' ? 0xd99b66 : role === 'jesus' ? 0x6b442a : 0x7c5035);
    const robeCol = o.robeColor || (role === 'jesus' ? 0xfaf6ee : role === 'eve' ? 0xf3d6df : 0xd5e8dc);
    const hasJaw = o.hasJaw !== undefined ? o.hasJaw : role === 'eve';

    const g = new THREE.Group();
    const torso = new THREE.Group();
    torso.position.y = 0.88;
    g.add(torso);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 7), M(robeCol));
    body.position.y = 0.31;
    body.castShadow = true;
    torso.add(body);

    if (role === 'jesus') {
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.14, 7), M(0xdcb46b));
      sash.position.y = 0.35;
      torso.add(sash);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.72, 8), M(robeCol));
      skirt.position.y = -0.32;
      torso.add(skirt);
    }

    const head = new THREE.Group();
    head.position.y = 0.74;
    torso.add(head);

    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), M(skin));
    skull.castShadow = true;
    head.add(skull);

    const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.215, 1), M(hairCol));
    hair.position.set(0, 0.05, -0.03);
    hair.scale.set(1.04, role === 'eve' ? 1.35 : 0.92, 1.05);
    head.add(hair);

    if (role === 'jesus') {
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), M(hairCol));
      beard.rotation.x = Math.PI;
      beard.position.set(0, -0.13, 0.1);
      head.add(beard);
    }

    const makeEye = (sx) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), M(0x2a2422));
      eye.position.set(sx * 0.075, 0.02, 0.175);
      head.add(eye);
      const lid = new THREE.Group();
      lid.position.set(sx * 0.075, 0.02, 0.175);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.55),
        M(skin)
      );
      lid.add(cap);
      lid.rotation.x = -0.9;
      head.add(lid);
      return lid;
    };
    const leftEyelid = makeEye(-1);
    const rightEyelid = makeEye(1);

    let jaw = null;
    if (hasJaw) {
      jaw = new THREE.Group();
      jaw.position.set(0, -0.07, 0.08);
      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.11), M(skin));
      chin.position.set(0, -0.02, 0.05);
      jaw.add(chin);
      const lips = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), M(0xd97d82));
      lips.position.set(0, 0.005, 0.105);
      jaw.add(lips);
      head.add(jaw);
    }

    const limb = (parent, px, py, r1, r2, len, col) => {
      const p = new THREE.Group();
      p.position.set(px, py, 0);
      parent.add(p);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, 6), M(col));
      m.position.y = -len / 2;
      m.castShadow = true;
      p.add(m);
      return p;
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

    g.parts = {
      torso, head, leftEyelid, rightEyelid, jaw,
      leftShoulder, leftElbow, rightShoulder, rightElbow,
      leftHip, leftKnee, rightHip, rightKnee
    };
    g.blink = (v) => {
      const val = v === undefined ? 1 : v;
      leftEyelid.rotation.x = -0.9 + val * 1.1;
      rightEyelid.rotation.x = -0.9 + val * 1.1;
    };
    g.setMouth = (v) => {
      if (jaw) jaw.rotation.x = (v || 0) * 0.45;
    };
    chars.push(g);
    scene.add(g);
    return g;
  }

  function makeTree(x, z, style, scale) {
    const s = scale || 1;
    const g = new THREE.Group();
    g.position.set(x, getTerrainHeight(x, z), z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.3 * s, 2.2 * s, 7), M(0x9a7760));
    trunk.position.y = 1.1 * s;
    trunk.castShadow = true;
    g.add(trunk);
    const cols = [0xf6b8c6, 0xa8e0c2, 0xf8d8a8, 0xcbb7f0, 0x99d9cf];
    const col = cols[style % cols.length];
    if (style % 3 === 0) {
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry((1.25 - i * 0.28) * s, 1.4 * s, 7), M(col));
        c.position.y = (1.9 + i * 0.85) * s;
        c.castShadow = true;
        g.add(c);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry((0.95 - i * 0.12) * s, 0), M(col));
        b.position.set((i - 1) * 0.45 * s, (2.2 + (i === 1 ? 0.5 : 0)) * s, (i % 2 - 0.5) * 0.3 * s);
        b.castShadow = true;
        g.add(b);
      }
    }
    rootGroup.add(g);
    return g;
  }

  function buildEden() {
    mode = 'eden';
    clearWorld();
    addLights(0xffe9ef, 0xfff3d6, 1.35, 0xf9dfe6, 0.014);
    buildTerrain(32, 0x7ec89b);
    const waterMat = M(0x45d9cd, { transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.1 });
    const foamMat = M(0xffffff, { emissive: 0xdffefe, emissiveIntensity: 0.35, roughness: 0.4 });
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((dir) => {
      const dx = dir[0], dz = dir[1];
      const geo = new THREE.PlaneGeometry(2.6, 30, 6, 36);
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getZ(i) + 17.2, bend = Math.sin(v * 0.22) * 1.1;
        p.setXYZ(i, dx ? dx * v : u + bend, -0.06, dz ? dz * v : u + bend);
      }
      geo.computeVertexNormals();
      rootGroup.add(new THREE.Mesh(geo, waterMat));
      for (let f = 0; f < 9; f++) {
        const foam = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + Math.random() * 0.28, 0), foamMat);
        const edge = 31.8, bend = Math.sin(edge * 0.22) * 1.1, spread = (f - 4) * 0.42;
        foam.position.set(dx ? dx * edge : bend + spread, -0.15 - Math.random() * 0.6, dz ? dz * edge : bend + spread);
        foam.scale.y = 0.5;
        rootGroup.add(foam);
      }
    });

    const tol = makeTree(0, 0, 1, 1.9);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), M(0xffe1ec, { emissive: 0xffb3c6, emissiveIntensity: 0.22 }));
    crown.position.y = 5.4;
    tol.add(crown);

    treeOfKnowledge = makeTree(17, 6.5, 2, 1.5);
    treeOfKnowledge.children.forEach((c, i) => { if (i > 0) c.material = M(0x476b59); });
    for (let i = 0; i < 6; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), M(0xd92638, { emissive: 0x6e0d18, emissiveIntensity: 0.4 }));
      const a = (i * Math.PI) / 3;
      fruit.position.set(Math.cos(a) * 1.1, 3.2 + (i % 2) * 0.5, Math.sin(a) * 1.1);
      treeOfKnowledge.add(fruit);
    }
    treeOfKnowledge.visible = false;

    for (let i = 0; i < 28; i++) {
      const a = i * 2.399, r = 6 + ((i * 0.85) % 23), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (getTerrainHeight(x, z) > 0.12) makeTree(x, z, i, 0.75 + (i % 3) * 0.22);
    }
    for (let i = 0; i < 36; i++) {
      const a = i * 1.73, r = 4 + ((i * 1.9) % 25), x = Math.cos(a) * r, z = Math.sin(a) * r, ty = getTerrainHeight(x, z);
      if (ty > 0.08) {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.15, 0), M(i % 2 ? 0x62b886 : 0x8ad9a4));
        bush.position.set(x, ty + 0.22, z);
        bush.scale.y = 0.65;
        rootGroup.add(bush);
      }
    }
    for (let i = 0; i < 40; i++) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), M([0xffc2d1, 0xffe5a8, 0xb8f0c8][i % 3], { side: THREE.DoubleSide }));
      leaf.position.set((Math.random() - 0.5) * 44, 3 + Math.random() * 10, (Math.random() - 0.5) * 44);
      leaf.userData.vy = 0.4 + Math.random() * 0.5;
      leaves.push(leaf);
      rootGroup.add(leaf);
    }
    camera.position.set(0, 7, 18);
  }

  function buildSkyMap() {
    mode = 'skymap';
    clearWorld();
    scene.background = new THREE.Color(0x090b20);
    scene.fog = new THREE.FogExp2(0x090b20, 0.012);
    rootGroup.add(new THREE.HemisphereLight(0xb8c4ff, 0x26294a, 0.9), new THREE.DirectionalLight(0xfff0dd, 1.1));
    const sv = [];
    for (let i = 0; i < 600; i++) sv.push((Math.random() - 0.5) * 140, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 140);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3));
    rootGroup.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff8e7, size: 0.24 })));

    [0xf6b8c6, 0xf8d89c, 0xb8d4f8, 0xa8e2c4, 0xd4bcf6].forEach((pastel, i) => {
      const p = new THREE.Group(), a = (i - 2) * 0.55;
      p.position.set(Math.sin(a) * 11, Math.cos(i * 1.4) * 2.2, -Math.cos(a) * 6);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 1), M(0x7c8088, { roughness: 0.7 }));
      const detail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 6), M(0x6e727a));
      detail.position.y = 1.55;
      p.add(core, detail);
      if (i % 2 === 0) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.08, 6, 28), M(0x6e727a));
        ring.rotation.x = 1.25;
        p.add(ring);
      }
      p.userData = {
        unlocked: false,
        pastel: pastel,
        setUnlocked(u) {
          this.unlocked = u;
          const c = new THREE.Color(u ? pastel : 0x7c8088);
          core.material.color.copy(c);
          core.material.emissive.setHex(u ? pastel : 0x000000);
          core.material.emissiveIntensity = u ? 0.22 : 0;
          detail.material.color.copy(c);
        }
      };
      planets.push(p);
      rootGroup.add(p);
    });
    camera.position.set(0, 2, 16);
  }

  function enterChapter1() {
    mode = 'ch1';
    clearWorld();
    addLights(0x8ecdf8, 0xfff5dc, 1.4, 0xbbe2fb, 0.011);
    buildTerrain(40, 0x88cf96);
    for (let i = 0; i < 12; i++) {
      const cl = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + (j === 1 ? 0.4 : 0), 1), M(0xffffff, { roughness: 0.95 }));
        puff.position.x = (j - 1) * 1.1;
        cl.add(puff);
      }
      cl.position.set((Math.random() - 0.5) * 60, 12 + Math.random() * 5, (Math.random() - 0.5) * 50);
      clouds.push(cl);
      rootGroup.add(cl);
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
      splashes.push(drop);
      rootGroup.add(drop);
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
      const pad = (f, g) => {
        const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        gn.gain.value = g;
        o.connect(gn).connect(audioCtx.destination);
        o.start();
      };
      pad(130.81, 0.025);
      pad(196.0, 0.018);
      setInterval(() => {
        const o = audioCtx.createOscillator(), gn = audioCtx.createGain();
        o.type = 'triangle';
        o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
        gn.gain.setValueAtTime(0.001, audioCtx.currentTime);
        gn.gain.exponentialRampToValueAtTime(0.025, audioCtx.currentTime + 0.4);
        gn.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 3.2);
        o.connect(gn).connect(audioCtx.destination);
        o.start();
        o.stop(audioCtx.currentTime + 3.3);
      }, 3600);
    } else if (type === 'splash') {
      const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.18), audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = audioCtx.createBufferSource(), flt = audioCtx.createBiquadFilter(), gn = audioCtx.createGain();
      src.buffer = buf;
      flt.type = 'bandpass';
      flt.frequency.value = 900;
      gn.gain.setValueAtTime(0.04, now);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      src.connect(flt).connect(gn).connect(audioCtx.destination);
      src.start(now);
    }
  }

  function update(dt) {
    const step = dt || 0.016;
    leaves.forEach((l) => {
      l.position.y -= l.userData.vy * step;
      l.rotation.z += step;
      l.position.x += Math.sin(l.position.y) * step * 0.4;
      if (l.position.y < 0.2) l.position.y = 10 + Math.random() * 4;
    });
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.userData.life -= step;
      s.userData.vy -= 6.5 * step;
      s.position.x += s.userData.vx * step;
      s.position.y += s.userData.vy * step;
      s.position.z += s.userData.vz * step;
      s.material.opacity = Math.max(0, s.userData.life * 1.5);
      if (s.userData.life <= 0) {
        rootGroup.remove(s);
        splashes.splice(i, 1);
      }
    }
    planets.forEach((p, i) => {
      p.rotation.y += step * 0.25;
      p.position.y += Math.sin(performance.now() * 0.001 + i) * 0.002;
    });
    clouds.forEach((c) => {
      c.position.x += step * 0.45;
      if (c.position.x > 35) c.position.x = -35;
    });
  }

  return {
    scene, camera, renderer, getTerrainHeight, playAudio, spawnSplash, createCharacter,
    buildEden, buildSkyMap, enterChapter1, update, planets,
    getTreeOfKnowledge: () => treeOfKnowledge, getJesus: () => jesus
  };
})();
