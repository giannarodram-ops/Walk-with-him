(() => {
  const $ = id => document.getElementById(id);
  const UI = {
    title: $('title-overlay'), start: $('btn-start'), cont: $('btn-continue'),
    settings: $('btn-settings'), joyZone: $('joystick-zone'), knob: $('joystick-knob'),
    camZone: $('camera-zone'), hint: $('control-hint'), meter: $('action-meter'), fill: $('action-meter-fill')
  };
  const SAVE_KEY = 'eden_save_v1';
  const save = (p) => localStorage.setItem(SAVE_KEY, JSON.stringify({ phase: p }));
  const load = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } };

  const W = window.World, scene = W.scene, cam = W.camera, ren = W.renderer;
  const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.72 }, o));
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), v3 = new THREE.Vector3();

  let phase = 'bigbang', bigBangT = 0, camYaw = 0, camPitch = 0.22, camDist = 20, soundOn = true;
  let joyX = 0, joyY = 0, joyId = null, camTouches = new Map(), pinchDist = 0;
  let adam = null, eve = null, jesus = null, activeChar = null, holdingHands = false;
  let clayMound = null, clayProg = 0, ribMesh = null, ribDragged = false, ribMorph = 0;
  let marker = null, stargazeT = 0, serpent = null, serpHead = null, fruitMesh = null;
  let eatProg = 0, eatHeld = false, uncannyOrbs = [], stormT = 0, splashCd = 0;
  let touchHoldTimer = null, tapTime = 0, dragTarget = null;
  const camFocus = new THREE.Vector3(0, 2.5, 0), ch1Focus = new THREE.Vector3(0, 0, 2);

  W.buildEden();
  const edenGroup = scene.children[0];
  edenGroup.scale.setScalar(0.001);
  const sparkN = 200, sparkPos = new Float32Array(sparkN * 3), sparkVel = [];
  for (let i = 0; i < sparkN; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), sp = 2.5 + Math.random() * 6.5;
    sparkVel.push(Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffd86b, size: 0.32, transparent: true, opacity: 1 }));
  scene.add(sparks);
  if (UI.title) UI.title.classList.remove('visible');

  function spawnClay() {
    if (clayMound) return;
    clayMound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), M(0x9e6b4b, { roughness: 0.95 }));
    clayMound.scale.set(1.25, 0.55, 1.15);
    clayMound.position.set(0, W.getTerrainHeight(0, 5.2) + 0.15, 5.2);
    scene.add(clayMound);
    clayProg = 0;
  }
  spawnClay();

  const tryAudio = (type = 'ambient') => { if (soundOn) try { W.playAudio(type); } catch {} };
  tryAudio('ambient');
  addEventListener('pointerdown', () => tryAudio('ambient'), { once: true });

  const setMeter = (pct, show = true) => {
    if (UI.meter) { UI.meter.style.display = show ? 'block' : 'none'; UI.meter.classList.toggle('visible', show); }
    if (UI.fill) UI.fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  };
  setMeter(0, false);
  const setHint = (txt) => { if (UI.hint) UI.hint.textContent = txt || ''; };
  const toScreen = (obj) => {
    obj.getWorldPosition(v3).project(cam);
    return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, z: v3.z };
  };
  const nearHit = (tx, ty, obj, px = 85) => {
    if (!obj) return false;
    const s = toScreen(obj);
    return s.z < 1 && Math.hypot(tx - s.x, ty - s.y) <= px;
  };

  function spawnRib() {
    ribMesh = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 18, Math.PI * 0.9), M(0xfff1c9, { emissive: 0xffcf70, emissiveIntensity: 0.9 }));
    ribMesh.position.set(adam.position.x + 0.45, adam.position.y + 1.0, adam.position.z);
    scene.add(ribMesh);
    ribMorph = 0; ribDragged = false;
  }

  function spawnMarker() {
    marker = new THREE.Group();
    const mx = -11, mz = -9;
    marker.position.set(mx, W.getTerrainHeight(mx, mz) + 0.06, mz);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 24), new THREE.MeshBasicMaterial({ color: 0x7efce0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    const plumb = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), M(0x7efce0, { emissive: 0x39e5b6, emissiveIntensity: 0.7, transparent: true, opacity: 0.75 }));
    plumb.position.y = 2.0; plumb.scale.set(0.7, 1.4, 0.7);
    marker.add(ring, plumb); scene.add(marker);
  }

  function spawnSerpent() {
    serpent = new THREE.Group();
    const tk = W.getTreeOfKnowledge();
    serpent.position.set(tk.position.x - 0.6, tk.position.y + 2.1, tk.position.z + 0.4);
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.18 - i * 0.015, 8, 8), M(i % 2 ? 0x3eb489 : 0xc7a948));
      seg.position.set(Math.sin(i * 0.7) * 0.35, -i * 0.22, Math.cos(i * 0.7) * 0.35);
      serpent.add(seg);
    }
    serpHead = new THREE.Group(); serpHead.position.set(0, 0.25, 0.35);
    const skull = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 6), M(0x2f9e73));
    skull.rotation.x = Math.PI / 2; serpHead.add(skull);
    serpent.add(serpHead); scene.add(serpent);
  }

  function startPhase(p) {
    phase = p; save(p);
    [ribMesh, marker, serpent, fruitMesh].forEach(o => o && scene.remove(o));
    ribMesh = marker = serpent = fruitMesh = null;
    if (p !== 'sculpt') setMeter(0, false);
    setHint('');
    if (p === 'explore') { spawnClay(); setHint(''); }
    if (p === 'ch1') {
      if (clayMound) scene.remove(clayMound); clayMound = null;
      jesus = W.enterChapter1(); camDist = 9; camPitch = 0.28; return;
    }
    if (!adam && !['explore', 'sculpt'].includes(p)) { adam = W.createCharacter({ role: 'adam' }); adam.position.set(0, W.getTerrainHeight(0, 5.2), 5.2); }
    if (!eve && ['walk_together', 'stargaze', 'knowledge'].includes(p)) {
      eve = W.createCharacter({ role: 'eve' }); eve.position.set(2.2, W.getTerrainHeight(2.2, 5.2), 5.2);
    }
    if (p === 'sculpt') { setMeter(clayProg * 100, true); setHint('✦'); }
    if (p === 'rib') spawnRib();
    if (p === 'walk_together') { activeChar = adam; camDist = 13; spawnMarker(); }
    if (p === 'knowledge') {
      activeChar = eve;
      const tk = W.getTreeOfKnowledge(); if (tk) tk.visible = true;
      spawnSerpent();
    }
  }

  if (UI.cont) {
    const sv = load();
    UI.cont.style.display = sv && sv.phase ? 'inline-block' : 'none';
    UI.cont.onclick = () => { if (UI.title) UI.title.classList.remove('visible'); tryAudio(); startPhase(load().phase); };
  }
  if (UI.start) UI.start.onclick = () => {
    if (UI.title) UI.title.classList.remove('visible'); tryAudio();
    startPhase('explore');
  };
  if (UI.settings) UI.settings.onclick = () => {
    soundOn = !soundOn; if (soundOn) tryAudio('ambient');
    if (/SOUND/i.test(UI.settings.textContent)) UI.settings.textContent = soundOn ? 'SOUND: ON' : 'SOUND: OFF';
  };

  const moveJoy = (cx, cy) => {
    const r = UI.joyZone.getBoundingClientRect(), mx = cx - (r.left + r.width / 2), my = cy - (r.top + r.height / 2);
    const d = Math.hypot(mx, my), cap = 36, s = d > cap ? cap / d : 1;
    joyX = (mx * s) / cap; joyY = (my * s) / cap;
    if (UI.knob) UI.knob.style.transform = `translate(${mx * s}px, ${my * s}px)`;
  };
  if (UI.joyZone) {
    UI.joyZone.addEventListener('touchstart', e => {
      e.preventDefault(); const t = e.changedTouches[0]; joyId = t.identifier; moveJoy(t.clientX, t.clientY);
    }, { passive: false });
    addEventListener('touchmove', e => {
      for (const t of e.changedTouches) if (t.identifier === joyId) moveJoy(t.clientX, t.clientY);
    }, { passive: true });
    const endJoy = e => { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; joyX = joyY = 0; if (UI.knob) UI.knob.style.transform = ''; } };
    addEventListener('touchend', endJoy); addEventListener('touchcancel', endJoy);
  }

  const updateRay = (x, y) => { ptr.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ptr, cam); };
  const checkMoundHit = (x, y) => {
    if (!clayMound) return false;
    updateRay(x, y);
    return ray.intersectObject(clayMound).length > 0 || nearHit(x, y, clayMound, 85);
  };

  const onTouchStart = (x, y, id) => {
    if (phase === 'explore' && checkMoundHit(x, y)) { startPhase('sculpt'); }
    if (phase === 'rib' && nearHit(x, y, ribMesh, 85)) { dragTarget = 'rib'; return; }
    if (phase === 'eat_closeup' && nearHit(x, y, fruitMesh, 95)) { dragTarget = 'fruit'; return; }
    if (phase === 'walk_together' && (nearHit(x, y, adam, 85) || nearHit(x, y, eve, 85))) {
      touchHoldTimer = setTimeout(() => { holdingHands = true; touchHoldTimer = null; }, 280);
      return;
    }
    camTouches.set(id, { x, y });
    if (camTouches.size === 2) {
      const [a, b] = [...camTouches.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onTouchMove = (x, y, id) => {
    if (phase === 'explore' && checkMoundHit(x, y)) startPhase('sculpt');
    if (phase === 'sculpt' && clayMound) {
      updateRay(x, y);
      if (ray.intersectObject(clayMound).length || nearHit(x, y, clayMound, 75)) {
        clayProg = Math.min(1, clayProg + 0.032);
        setMeter(clayProg * 100, true);
        clayMound.scale.setScalar(1 - clayProg * 0.35);
        if (clayProg >= 1) {
          adam = W.createCharacter({ role: 'adam' });
          adam.position.copy(clayMound.position); adam.position.y = W.getTerrainHeight(adam.position.x, adam.position.z);
          scene.remove(clayMound); clayMound = null;
          startPhase('rib');
        }
      }
      return;
    }
    if (dragTarget === 'rib' && ribMesh) {
      updateRay(x, y);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(adam.position.y + 0.5));
      if (ray.ray.intersectPlane(plane, v3)) {
        ribMesh.position.set(v3.x, W.getTerrainHeight(v3.x, v3.z) + 0.35, v3.z);
        if (Math.hypot(v3.x - adam.position.x, v3.z - adam.position.z) > 1.85) ribDragged = true;
      }
      return;
    }
    if (dragTarget === 'fruit' && fruitMesh) {
      const mouthS = toScreen(eve.parts.head);
      if (Math.hypot(x - mouthS.x, y - (mouthS.y + 24)) < 70) { eatHeld = true; fruitMesh.position.set(0, -0.04, 0.2); }
      else eatHeld = false;
      return;
    }
    if (camTouches.has(id)) {
      const prev = camTouches.get(id);
      if (camTouches.size === 1) {
        camYaw -= (x - prev.x) * 0.0065;
        camPitch = Math.max(-0.45, Math.min(1.35, camPitch + (y - prev.y) * 0.0055));
      }
      camTouches.set(id, { x, y });
      if (camTouches.size === 2) {
        const [a, b] = [...camTouches.values()], nd = Math.hypot(a.x - b.x, a.y - b.y);
        camDist = Math.max(3.5, Math.min(38, camDist - (nd - pinchDist) * 0.04));
        pinchDist = nd;
      }
    }
  };
  const onTouchEnd = (x, y, id) => {
    if (touchHoldTimer) {
      clearTimeout(touchHoldTimer); touchHoldTimer = null;
      const now = performance.now();
      if (now - tapTime < 340) holdingHands = false;
      else if (activeChar && !activeChar.userData.vy) activeChar.userData.vy = 4.6;
      tapTime = now;
    }
    dragTarget = null; eatHeld = false; camTouches.delete(id);
  };
  const cz = UI.camZone || ren.domElement;
  cz.addEventListener('touchstart', e => { for (const t of e.changedTouches) onTouchStart(t.clientX, t.clientY, t.identifier); }, { passive: true });
  cz.addEventListener('touchmove', e => { for (const t of e.changedTouches) onTouchMove(t.clientX, t.clientY, t.identifier); }, { passive: true });
  cz.addEventListener('touchend', e => { for (const t of e.changedTouches) onTouchEnd(t.clientX, t.clientY, t.identifier); });
  cz.addEventListener('mousedown', e => onTouchStart(e.clientX, e.clientY, 'm'));
  addEventListener('mousemove', e => { if (e.buttons) onTouchMove(e.clientX, e.clientY, 'm'); });
  addEventListener('mouseup', e => onTouchEnd(e.clientX, e.clientY, 'm'));
  addEventListener('wheel', e => { camDist = Math.max(3.5, Math.min(38, camDist + e.deltaY * 0.01)); }, { passive: true });

  function stepChar(c, mx, mz, dt, t) {
    if (!c) return;
    const spd = 2.75, nx = c.position.x + mx * spd * dt, nz = c.position.z + mz * spd * dt;
    if (Math.hypot(nx, nz) < 31) { c.position.x = nx; c.position.z = nz; }
    const gh = W.getTerrainHeight(c.position.x, c.position.z);
    c.userData.vy = (c.userData.vy || 0) - 12 * dt;
    c.position.y += c.userData.vy * dt;
    if (c.position.y <= gh) {
      if (c.userData.vy < -2 && gh < -0.02) { W.spawnSplash(c.position); tryAudio('splash'); }
      c.position.y = gh; c.userData.vy = 0;
    }
    const moving = Math.hypot(mx, mz) > 0.08;
    if (moving) {
      c.rotation.y = Math.atan2(mx, mz);
      if (gh < -0.02 && splashCd <= 0) { W.spawnSplash(c.position); tryAudio('splash'); splashCd = 0.35; }
    }
    c.userData.animState = moving ? 'walk' : (holdingHands ? 'clasp' : 'idle');
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000), t = now * 0.001; last = now;
    splashCd -= dt; W.update(dt);

    if (phase === 'bigbang') {
      bigBangT += dt;
      const k = Math.min(1, bigBangT / 2.2), ease = 1 - Math.pow(1 - k, 3);
      edenGroup.scale.setScalar(0.001 + 0.999 * ease);
      const p = sparkGeo.attributes.position;
      for (let i = 0; i < sparkN; i++) p.setXYZ(i, sparkVel[i * 3] * bigBangT, sparkVel[i * 3 + 1] * bigBangT + 2, sparkVel[i * 3 + 2] * bigBangT);
      p.needsUpdate = true; sparks.material.opacity = Math.max(0, 1 - k);
      if (k >= 1) {
        scene.remove(sparks); phase = 'title';
        if (UI.title) UI.title.classList.add('visible');
      }
    }

    if (phase === 'rib' && ribDragged && ribMesh) {
      ribMorph = Math.min(1, ribMorph + dt * 0.7);
      ribMesh.scale.setScalar(1 + ribMorph * 2.4); ribMesh.rotation.y += dt * 4;
      if (!eve) { eve = W.createCharacter({ role: 'eve' }); eve.position.copy(ribMesh.position); eve.scale.setScalar(0.01); }
      eve.scale.setScalar(ribMorph);
      if (ribMorph >= 1) { eve.scale.setScalar(1); startPhase('walk_together'); }
    }

    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw), rgtX = Math.cos(camYaw), rgtZ = -Math.sin(camYaw);
    const mx = rgtX * joyX - fwdX * joyY, mz = rgtZ * joyX - fwdZ * joyY;

    if (phase === 'explore') {
      camDist += (16 - camDist) * dt * 1.5;
      camPitch += (0.28 - camPitch) * dt * 1.5;
      camFocus.x += mx * 8 * dt; camFocus.z += mz * 8 * dt;
      if (Math.hypot(camFocus.x, camFocus.z) > 28) camFocus.setLength(28);
      camFocus.y = W.getTerrainHeight(camFocus.x, camFocus.z) + 1.8;
    }

    if (phase === 'walk_together' || phase === 'knowledge') {
      stepChar(activeChar, mx, mz, dt, t);
      if (phase === 'walk_together' && eve && adam) {
        const dx = adam.position.x - eve.position.x, dz = adam.position.z - eve.position.z, d = Math.hypot(dx, dz);
        const gap = holdingHands ? 0.62 : 1.7;
        if (d > gap) stepChar(eve, dx / d * 0.9, dz / d * 0.9, dt, t);
        else stepChar(eve, 0, 0, dt, t);
        if (holdingHands) {
          adam.userData.animState = 'clasp'; eve.userData.animState = 'clasp';
        }
        if (marker) {
          marker.children[1].rotation.y += dt * 2;
          if (Math.hypot(adam.position.x - marker.position.x, adam.position.z - marker.position.z) < 2.0) {
            scene.remove(marker); marker = null; phase = 'stargaze'; stargazeT = 0; holdingHands = false;
          }
        }
      }
      if (phase === 'knowledge' && serpent && eve) {
        serpHead.lookAt(eve.position.x, eve.position.y + 1.2, eve.position.z);
        const tk = W.getTreeOfKnowledge();
        if (Math.hypot(eve.position.x - tk.position.x, eve.position.z - tk.position.z) < 3.4) {
          phase = 'eat_closeup'; eatProg = 0; setMeter(0, true);
          fruitMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), M(0xd92638, { emissive: 0x6e0d18, emissiveIntensity: 0.4 }));
          eve.parts.rightElbow.add(fruitMesh); fruitMesh.position.set(0, -0.26, 0.08);
          camYaw = eve.rotation.y + Math.PI; camPitch = 0.08; camDist = 1.45;
        }
      }
    }

    if (phase === 'stargaze') {
      stargazeT += dt;
      [adam, eve].forEach(c => { c.userData.animState = 'sit'; });
      if (stargazeT > 2.2) {
        adam.rotation.x = Math.max(-Math.PI / 2, adam.rotation.x - dt * 1.8);
        adam.userData.animState = 'sleep';
      }
      if (stargazeT > 4.6) {
        eve.rotation.x = 0; eve.userData.animState = 'idle';
        startPhase('knowledge');
      }
    }

    if (phase === 'eat_closeup' && eatHeld) {
      eatProg = Math.min(1, eatProg + dt * 0.45);
      setMeter(eatProg * 100, true);
      eve.userData.animState = 'chew'; eve.blink(-0.45);
      if (!uncannyOrbs.length) {
        [-0.075, 0.075].forEach(sx => {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), M(0xffffff, { emissive: 0xffe49e, emissiveIntensity: 1.4 }));
          orb.position.set(sx, 0.02, 0.18); eve.parts.head.add(orb); uncannyOrbs.push(orb);
        });
      }
      uncannyOrbs.forEach(o => o.scale.setScalar(1 + eatProg * 0.7));
      if (eatProg >= 1) { phase = 'storm'; stormT = 0; setMeter(0, false); }
    }

    if (phase === 'storm') {
      stormT += dt;
      scene.background.lerp(new THREE.Color(stormT % 0.6 < 0.08 ? 0x6b6099 : 0x16122b), 0.35);
      if (scene.fog) scene.fog.color.copy(scene.background);
      if (stormT > 2.4) startPhase('ch1');
    }

    if (phase === 'ch1' && jesus) {
      ch1Focus.x += mx * 2.8 * dt; ch1Focus.z += mz * 2.8 * dt;
      ch1Focus.y = W.getTerrainHeight(ch1Focus.x, ch1Focus.z);
      const tx = ch1Focus.x + 1.8, tz = ch1Focus.z - 1.4;
      const dx = tx - jesus.position.x, dz = tz - jesus.position.z, d = Math.hypot(dx, dz);
      if (d > 0.35) stepChar(jesus, dx / d * 0.85, dz / d * 0.85, dt, t);
      else { stepChar(jesus, 0, 0, dt, t); jesus.lookAt(ch1Focus.x, jesus.position.y, ch1Focus.z); }
    }

    let targetFocus = camFocus;
    if (phase === 'sculpt' && clayMound) targetFocus = clayMound.position;
    else if (phase === 'eat_closeup' && eve) targetFocus = eve.parts.head.getWorldPosition(v3);
    else if (phase === 'ch1') targetFocus = ch1Focus;
    else if (activeChar) targetFocus = activeChar.position;
    else if (phase === 'title') targetFocus = new THREE.Vector3(0, 3.8, 0);

    const lerpK = phase === 'explore' ? 1.0 : Math.min(1, dt * 4.5);
    camFocus.lerp(targetFocus, lerpK);
    if (phase === 'sculpt') { camDist += (8.5 - camDist) * dt * 2; camPitch += (0.32 - camPitch) * dt * 2; }

    const fy = phase === 'eat_closeup' ? camFocus.y : camFocus.y + 1.25;
    cam.position.set(
      camFocus.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      fy + Math.sin(camPitch) * camDist,
      camFocus.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist
    );
    cam.lookAt(camFocus.x, fy, camFocus.z);
    ren.render(scene, cam);
  }
  requestAnimationFrame(loop);
})();
