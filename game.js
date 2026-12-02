import * as THREE from 'three';

// ======== Audio System ========
function initAudio() {
  if (isAudioInitialized) return;
  
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Master gain control
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.3;
    masterGain.connect(audioContext.destination);
    
    // Engine sound setup
    createEngineSound();
    
    isAudioInitialized = true;
  } catch (error) {
    console.warn('Audio initialization failed:', error);
  }
}

function createEngineSound() {
  // Create oscillator for engine base tone
  engineOscillator = audioContext.createOscillator();
  engineOscillator.type = 'sawtooth';
  engineOscillator.frequency.value = 80; // Base idle frequency
  
  // Create filter for engine character
  engineFilter = audioContext.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 800;
  engineFilter.Q.value = 1;
  
  // Create gain for engine volume
  engineGain = audioContext.createGain();
  engineGain.gain.value = 0;
  
  // Connect audio nodes
  engineOscillator.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(masterGain);
  
  // Start the oscillator
  engineOscillator.start();
}

function updateEngineSound(dt) {
  if (!isAudioInitialized || !engineOscillator) return;
  
  const forward = keys['w'] || keys['arrowup'];
  const boostKey = keys['shift'] || keys['shiftleft'] || keys['shiftright'];
  
  // Calculate engine RPM based on speed and throttle
  const speedRatio = Math.abs(speed) / params.maxSpeed;
  const baseRPM = 80; // Idle RPM
  const maxRPM = 400; // Max RPM
  
  let targetRPM = baseRPM;
  let targetVolume = 0.1; // Idle volume
  
  if (forward) {
    // Throttle input increases RPM
    targetRPM = baseRPM + (maxRPM - baseRPM) * (0.3 + speedRatio * 0.7);
    targetVolume = 0.2 + speedRatio * 0.3;
    
    // Boost effect
    if (boostKey && boost > 0) {
      targetRPM *= 1.2;
      targetVolume *= 1.4;
    }
  } else {
    // Coasting - RPM based on speed only
    targetRPM = baseRPM + (maxRPM - baseRPM) * speedRatio * 0.5;
    targetVolume = 0.1 + speedRatio * 0.2;
  }
  
  // Smooth transitions
  const currentFreq = engineOscillator.frequency.value;
  const currentVol = engineGain.gain.value;
  
  engineOscillator.frequency.setValueAtTime(
    currentFreq + (targetRPM - currentFreq) * dt * 8, 
    audioContext.currentTime
  );
  
  engineGain.gain.setValueAtTime(
    currentVol + (targetVolume - currentVol) * dt * 6,
    audioContext.currentTime
  );
  
  // Filter frequency follows RPM for realistic engine character
  const filterFreq = 400 + targetRPM * 2;
  engineFilter.frequency.setValueAtTime(filterFreq, audioContext.currentTime);
}

function stopEngineSound() {
  if (engineOscillator) {
    engineGain.gain.setValueAtTime(0, audioContext.currentTime);
  }
}



// game.js — NASCAR oval track (flat), lap timer + start/finish, works without external assets
// Uses Three.js r160 modules from unpkg like your previous file.
// Controls: WASD / Arrow keys. Shift = boost. Esc or Exit button to leave.
// Optional: If you later want to swap the placeholder car for a GLB, uncomment these lines and load it in buildCar()
// import { GLTFLoader } from 'https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

function initGame() {
  // DOM hooks (kept to match your existing HTML)
  const toggleBtn = document.getElementById('gameToggle') || document.getElementById('startGame') || document.body;
  let _gameLayer = document.getElementById('gameLayer');
  let _exitBtn   = document.getElementById('exitBtn');
  let _canvas    = document.getElementById('gameCanvas');
  if (!_gameLayer) {
    _gameLayer = document.createElement('div');
    _gameLayer.id = 'gameLayer';
    Object.assign(_gameLayer.style, {
      position: 'fixed', inset: '0', display: 'none',
      background: 'radial-gradient(1200px 800px at 50% 50%, #0b0f18 0%, #020409 60%, #000 100%)',
      zIndex: '9999'
    });
    document.body.appendChild(_gameLayer);
  }
  if (!_exitBtn) {
    _exitBtn = document.createElement('button');
    _exitBtn.id = 'exitBtn';
    _exitBtn.textContent = 'Exit Game';
    Object.assign(_exitBtn.style, {
      position: 'fixed', top: '16px', right: '16px', zIndex: '10060',
      padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.4)',
      background: 'rgba(0,0,0,0.5)', color: '#fff', cursor: 'pointer', backdropFilter: 'blur(4px)'
    });
    _gameLayer.appendChild(_exitBtn);
  }
  if (!_canvas) {
    _canvas = document.createElement('canvas');
    _canvas.id = 'gameCanvas';
    _gameLayer.appendChild(_canvas);
  }

  const gameLayer = _gameLayer || document.getElementById('gameLayer') || document.body;
  const exitBtn   = _exitBtn || document.getElementById('exitBtn');
  const canvas    = _canvas || document.getElementById('gameCanvas');

  // Core state
  let renderer, scene, camera, clock, rafId;
  let carRig, carBody;
  let keys = {};
  let running = false;

  // Audio system
  let audioContext, engineSound, masterGain;
  let engineOscillator, engineFilter, engineGain;
  let isAudioInitialized = false;

  // Track + gameplay state
  let trackMesh, wallMesh, startFinishMesh;
  let checkpoints = [];   // {p:THREE.Vector3, n:THREE.Vector2} line normals around the oval used for lap logic
  let coinGroup, coinsCollected = 0;
  let nextCheckpoint = 0;
  let prevSide = null;
  let lap = 0;
  let lapStartTime = 0;
  let bestLap = null;

  // Countdown
  let countdown = 0;
  let countdownStepAt = 0; // performance.now() timestamp when next step fires

  // Ghost car
  let ghostFrames = [];
  let bestGhostFrames = [];
  let ghostRig = null;

  const ui = ensureUI();

  // Car physics parameters (arcade)
  const params = {
    maxSpeed: 115,         // units/s on asphalt
    accel: 60,             // units/s^2
    brake: 120,            // units/s^2
    turnRate: 1.9,         // rad/s @ full lock
    friction: 2.5,         // natural slowdown
    grip: 1.0,             // 1.0 on asphalt, ~0.5 on grass
    boostAccel: 140,       // when Shift is pressed
    boostTopSpeed: 155,    // NEW: boosted top speed on asphalt
    boostDrain: 30,        // per second
    boostRegen: 10,        // per second when not boosting
    maxBoost: 100,
  };
  let speed = 0;
  let heading = 0;         // radians
  let boost = params.maxBoost;

  // Track geometry parameters
  const TRACK_OUTER_RADIUS_X = 80;
  const TRACK_OUTER_RADIUS_Z = 80;
  const TRACK_WIDTH = 18;
  const APRON_WIDTH = 0;
  const WALL_HEIGHT = 2.2;
  const LOOP_OFFSET = 55; // centres of the two loops on Z axis — less than R so loops overlap into a figure-8

  // ======== bootstrap ========
// Don't auto-start, wait for manual trigger
window.startGame = function() {
  if (!renderer) { setup(); start(); } else { if (rafId) cancelAnimationFrame(rafId); rafId = null; running = false; keys = {}; start(); }
};

  function setup() {
    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, canvas: canvas || undefined });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.autoClear = true;
    renderer.autoClearColor = true;
    // Ensure the canvas is actually in the DOM and visible
    const mount = gameLayer || document.body;
    if (canvas) {
      // Style existing canvas to fill screen
      canvas.style.display = 'block';
      canvas.style.position = 'fixed';
      canvas.style.left = '0';
      canvas.style.top = '0';
      canvas.style.width = '100vw';
      canvas.style.height = '100vh';
      canvas.style.zIndex = '9998';
    } else {
      // Append renderer's canvas if none provided
      const cv = renderer.domElement;
      cv.style.position = 'fixed';
      cv.style.left = '0';
      cv.style.top = '0';
      cv.style.width = '100vw';
      cv.style.height = '100vh';
      cv.style.zIndex = '9998';
      mount.appendChild(cv);
    }

    renderer.shadowMap.enabled = true;

    // Scene + camera
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b6e0);

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 2000);
    camera.position.set(0, 35, 45);
    camera.lookAt(0, 0, 0);

    // Lights
    const hemi = new THREE.HemisphereLight(0xffffff, 0x557755, 0.6);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(60, 120, 30);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.left = -400;
    dir.shadow.camera.right = 400;
    dir.shadow.camera.top = 400;
    dir.shadow.camera.bottom = -400;
    scene.add(dir);

    // Ground (grass)
    const grass = new THREE.Mesh(
      new THREE.CircleGeometry(800, 128),
      new THREE.MeshStandardMaterial({ color: 0x2b7a2b })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    scene.add(grass);

    // Add initials in the infield
    const initialsGroup = buildInitials();
    scene.add(initialsGroup);

    // Build NASCAR oval (flat)
    const { track, wall, apron, startFinish, cps } = buildOvalTrack();
    trackMesh = track;
    wallMesh = wall;
    startFinishMesh = startFinish;
    checkpoints = cps;
    scene.add(trackMesh);
    scene.add(apron);
    scene.add(wallMesh);
    scene.add(startFinishMesh);

    // Coins
    coinGroup = buildCoins(TRACK_OUTER_RADIUS_X, TRACK_OUTER_RADIUS_Z, TRACK_WIDTH);
    scene.add(coinGroup);

    // Lane dashes
    scene.add(buildLaneDashes());

    // Car
    const rig = new THREE.Object3D();
    rig.position.copy(getPointOnOval(0.0)); // on start/finish
    rig.position.y = 0.3;
    carRig = rig;
    scene.add(carRig);

    carBody = buildCarPlaceholder();
    carRig.add(carBody);

    // Camera boom
    const boom = new THREE.Object3D();
    boom.position.set(0, 4, 0);
    carRig.add(boom);

    const camRig = new THREE.Object3D();
    camRig.position.set(0, 6, -14);
    boom.add(camRig);
    camRig.add(camera);

    // Clock
    clock = new THREE.Clock();

    // Events
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; if (e.key === 'Escape') stop(); });
    window.addEventListener('keyup',   (e) => { keys[e.key.toLowerCase()] = false; });

    // Toggle/start
    if (toggleBtn) toggleBtn.addEventListener('click', () => (running ? stop() : start()));
    if (exitBtn) exitBtn.addEventListener('click', stop);
  }

  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function start() {
    if (gameLayer) gameLayer.style.display = 'block';
    if (running) return;
    running = true;
    ui.root.style.display = 'block';
    lap = 0;
    bestLap = null;
    prevSide = -1;
    speed = 0;
    heading = Math.PI;
    boost = params.maxBoost;
    coinsCollected = 0;
    ghostFrames = [];
    carRig.position.copy(getPointOnOval(0.0));
    carRig.rotation.y = heading;
    // Build ghost mesh if not yet created
    if (!ghostRig) {
      ghostRig = buildGhostCar();
      scene.add(ghostRig);
    }
    ghostRig.visible = false;
    // Start countdown using wall-clock time, not frame dt
    countdown = 3;
    countdownStepAt = performance.now() + 1000;
    showCountdown(countdown);
    lapStartTime = 0;
    clock.getDelta(); // flush accumulated delta
    animate();
  }

  function stop() {
    if (gameLayer) gameLayer.style.display = 'none';
    if (exitBtn) exitBtn.style.display = 'none';
    const controls = document.getElementById('controls');
    if (controls) controls.style.display = 'none';
    hideCountdown();
    running = false;
    ui.root.style.display = 'none';
    if (rafId) cancelAnimationFrame(rafId);
    window.gameActive = false;
    window.dispatchEvent(new Event('gameExited'));
  }

  function animate() {
    const dt = Math.min(0.033, clock.getDelta()); // clamp to ~30 FPS dt
    update(dt);
    renderer.render(scene, camera);
    if (running) rafId = requestAnimationFrame(animate);
  }

  // ======== build track ========

  // Returns a point on the figure-8 centre-line.
  // The 8 is two circles of radius R offset ±LOOP_OFFSET on Z, joined at the origin.
  // progress 0→0.5 = top loop (negative Z), 0.5→1 = bottom loop (positive Z).
  function fig8CentreLine(progress01) {
    const half = TRACK_OUTER_RADIUS_X - TRACK_WIDTH * 0.5;
    if (progress01 < 0.5) {
      const t = progress01 * 2 * Math.PI * 2;          // 0 → 2π  (top loop)
      return new THREE.Vector3(Math.cos(t) * half, 0, Math.sin(t) * half - LOOP_OFFSET);
    } else {
      const t = (progress01 - 0.5) * 2 * Math.PI * 2;  // 0 → 2π  (bottom loop, reversed)
      return new THREE.Vector3(-Math.cos(t) * half, 0, Math.sin(t) * half + LOOP_OFFSET);
    }
  }

  function getPointOnOval(progress01) {
    return fig8CentreLine(progress01);
  }

  // Build a ring (annulus) shape for one loop, offset on Z
  function buildLoopMesh(R, Ri, oz, mat, steps) {
    const outerPts = [];
    const innerPts = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      outerPts.push(new THREE.Vector2(Math.cos(t) * R,  Math.sin(t) * R  + oz));
      innerPts.push(new THREE.Vector2(Math.cos(t) * Ri, Math.sin(t) * Ri + oz));
    }
    const shape = new THREE.Shape(outerPts);
    shape.holes.push(new THREE.Path(innerPts.reverse()));
    const geo = new THREE.ShapeGeometry(shape, 64);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.01;
    mesh.receiveShadow = true;
    return mesh;
  }

  function buildOvalTrack() {
    const steps = 256;
    const R  = TRACK_OUTER_RADIUS_X;
    const Ri = R - TRACK_WIDTH;
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: 0x2e2e2e, roughness: 1.0, metalness: 0.0
    });

    const trackGroup = new THREE.Group();

    // LOOP_OFFSET(55) < R(80) so the two rings overlap at the centre, forming a figure-8 crossing.
    [-LOOP_OFFSET, LOOP_OFFSET].forEach(oz => {
      trackGroup.add(buildLoopMesh(R, Ri, oz, asphaltMat, steps));
    });

    // Walls — outer edge of each loop, excluding arcs that pass through the other loop's interior
    const wallMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const wallPts = [];
    [-LOOP_OFFSET, LOOP_OFFSET].forEach(oz => {
      const otherOz = -oz;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const wx = Math.cos(t) * (R + 0.5);
        const wz = Math.sin(t) * (R + 0.5) + oz;
        // Skip this post if it sits inside the other loop's outer boundary (= it's a crossing arc, not an exterior wall)
        const distFromOther = Math.sqrt(wx * wx + (wz - otherOz) * (wz - otherOz));
        if (distFromOther <= R + 1) continue;
        wallPts.push(new THREE.Vector3(wx, 0, wz), new THREE.Vector3(wx, WALL_HEIGHT, wz));
      }
    });
    const wallLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(wallPts),
      wallMat
    );

    // Start/finish line — bottom of the top loop, with "DW" initials as the stripe
    const dwTex = makeDWTexture();
    const sfPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(TRACK_WIDTH, 4),
      new THREE.MeshBasicMaterial({ map: dwTex, transparent: true, depthWrite: false })
    );
    sfPlane.rotation.x = -Math.PI / 2;
    sfPlane.position.set(0, 0.02, -LOOP_OFFSET - R + TRACK_WIDTH * 0.5);
    sfPlane.renderOrder = 1;

    const sfZ = sfPlane.position.z;
    const cps = [{ p: new THREE.Vector3(0, 0, sfZ), n: new THREE.Vector2(0, 1) }];

    return { track: trackGroup, wall: wallLines, apron: new THREE.Group(), startFinish: sfPlane, cps };
  }

  function buildLaneDashes() {
    const R = TRACK_OUTER_RADIUS_X - TRACK_WIDTH * 0.5;
    const pts = [];
    const segments = 200;
    const dashEvery = 4;
    [-LOOP_OFFSET, LOOP_OFFSET].forEach(oz => {
      for (let i = 0; i < segments; i++) {
        if (i % dashEvery !== 0) continue;
        const t0 = (i / segments) * Math.PI * 2;
        const t1 = ((i + 0.5) / segments) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(Math.cos(t0) * R, 0.02, Math.sin(t0) * R + oz),
          new THREE.Vector3(Math.cos(t1) * R, 0.02, Math.sin(t1) * R + oz)
        );
      }
    });
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    return new THREE.LineSegments(geom, new THREE.LineBasicMaterial({ color: 0xffffff }));
  }

  function buildInitials() {
    const group = new THREE.Group();
    const letterMat = new THREE.MeshStandardMaterial({ color: 0x1976d2, roughness: 0.6 });
    
    // "D" - made from boxes
    const dGroup = new THREE.Group();
    // Vertical bar
    const dVert = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 12),
      letterMat
    );
    dVert.position.set(-4, 0.25, 0);
    dGroup.add(dVert);
    
    // Top horizontal
    const dTop = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.5, 2),
      letterMat
    );
    dTop.position.set(-1, 0.25, -5);
    dGroup.add(dTop);
    
    // Bottom horizontal
    const dBot = new THREE.Mesh(
      new THREE.BoxGeometry(6, 0.5, 2),
      letterMat
    );
    dBot.position.set(-1, 0.25, 5);
    dGroup.add(dBot);
    
    // Right vertical (shorter)
    const dRight = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 8),
      letterMat
    );
    dRight.position.set(2, 0.25, 0);
    dGroup.add(dRight);
    
    group.add(dGroup);
    
    // "W" - made from boxes
    const wGroup = new THREE.Group();
    wGroup.position.x = 15; // Space between letters
    
    // Left vertical
    const wLeft = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 12),
      letterMat
    );
    wLeft.position.set(-4, 0.25, 0);
    wGroup.add(wLeft);
    
    // Right vertical
    const wRight = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 12),
      letterMat
    );
    wRight.position.set(4, 0.25, 0);
    wGroup.add(wRight);
    
    // Middle vertical (shorter)
    const wMid = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.5, 6),
      letterMat
    );
    wMid.position.set(0, 0.25, 3);
    wGroup.add(wMid);
    
    // Left diagonal
    const wDiagL = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.5, 2),
      letterMat
    );
    wDiagL.position.set(-2, 0.25, -3);
    wDiagL.rotation.y = Math.PI / 4;
    wGroup.add(wDiagL);
    
    // Right diagonal
    const wDiagR = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.5, 2),
      letterMat
    );
    wDiagR.position.set(2, 0.25, -3);
    wDiagR.rotation.y = -Math.PI / 4;
    wGroup.add(wDiagR);
    
    group.add(wGroup);
    
    // Position in the top loop's infield centre
    group.position.set(0, 0, -LOOP_OFFSET);
    group.rotation.y = Math.PI / 2; // Rotate so it's readable from the track
    
    return group;
  }
  
  function buildCarPlaceholder() {
    // A simple boxy car with four 'wheels' so you have something to drive immediately.
    const group = new THREE.Group();
  
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.6, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x1976d2, roughness: 0.8, metalness: 0.2 })
    );
    body.castShadow = true;
    body.position.y = 0.6 * 0.5;
    group.add(body);
  
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.5, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.7 })
    );
    cabin.position.set(0, 0.6 + 0.25, -0.2);
    group.add(cabin);
  
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.5, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    
    // Store rear wheels for animation
    const rearWheels = [];
    const wheelOffsets = [
      [ 0.75, 0.3,  1.20], // front right
      [-0.75, 0.3,  1.20], // front left
      [ 0.75, 0.3, -1.20], // rear right
      [-0.75, 0.3, -1.20], // rear left
    ];
    
    wheelOffsets.forEach(([x,y,z], index) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.castShadow = true;
      w.position.set(x,y,z);
      group.add(w);
      
      // Store rear wheels (index 2 and 3)
      if (index >= 2) {
        rearWheels.push(w);
      }
    });
  
    // Store rear wheels on the group for animation
    group.userData.rearWheels = rearWheels;
  
    // Car faces forward by default (no rotation needed)
     group.rotation.y = Math.PI;
  
    return group;
  }
  
  
  function makeDWTexture() {
    const cvs = document.createElement('canvas');
    cvs.width = 512; cvs.height = 128;
    const ctx = cvs.getContext('2d');

    // Black base
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, 512, 128);

    // Checkered top and bottom strips
    const tileSize = 16;
    for (let col = 0; col < 512 / tileSize; col++) {
      const black = col % 2 === 0;
      ctx.fillStyle = black ? '#000' : '#fff';
      ctx.fillRect(col * tileSize, 0, tileSize, tileSize);
      ctx.fillStyle = black ? '#fff' : '#000';
      ctx.fillRect(col * tileSize, 128 - tileSize, tileSize, tileSize);
    }

    // Gold "DW" centred
    ctx.font = 'bold 88px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD700';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 6;
    ctx.fillText('DW', 256, 66);

    const tex = new THREE.CanvasTexture(cvs);
    tex.anisotropy = 8;
    return tex;
  }

  // ======== update ========
  function update(dt) {
    // Countdown phase — block all input
    if (countdown > 0) {
      if (performance.now() >= countdownStepAt) {
        countdown--;
        countdownStepAt += 1000;
        if (countdown === 0) {
          showCountdown('GO!');
          lapStartTime = performance.now();
          prevSide = -1;
          clock.getDelta(); // flush any accumulated delta so first physics frame is clean
          setTimeout(() => hideCountdown(), 800);
        } else {
          showCountdown(countdown);
        }
      }
      return;
    }
    // Desktop keyboard input
    const kbForward = keys['w'] || keys['arrowup'];
    const kbBack    = keys['s'] || keys['arrowdown'];
    const kbLeft    = keys['a'] || keys['arrowleft'];
    const kbRight   = keys['d'] || keys['arrowright'];
    const kbBoost   = keys[' '] || keys['space'];
    const kbBrake   = keys['shift'] || keys['shiftleft'] || keys['shiftright'];
  
    // Mobile input
    const mobileThrottle = window.mobileThrottle || 0;   // 0..1
    const mobileTurn = window.mobileTurn || 0;           // -1..1
    const mobileBoost = window.mobileBoostPressed === true;
    const mobileBrake = window.mobileBrakePressed === true;
  
    // Combined input: desktop stays, mobile gets added
    const forward = kbForward || mobileThrottle > 0.08;
    const back    = kbBack;
    const left    = kbLeft || mobileTurn < -0.12;
    const right   = kbRight || mobileTurn > 0.12;
    const boostKey = kbBoost || mobileBoost;
    const brakeKey = kbBrake || mobileBrake;
  
    // Surface grip
    const onAsphalt = pointInAsphalt(carRig.position.x, carRig.position.z);
    const grip = onAsphalt ? 1.0 : 0.55;

    const baseMaxSpeed = onAsphalt ? params.maxSpeed : params.maxSpeed * 0.5;
    const boostedMaxSpeed = onAsphalt ? params.boostTopSpeed : params.maxSpeed * 0.5;
    const isBoosting = boostKey && onAsphalt && boost > 0;

    const maxSpeed = isBoosting ? boostedMaxSpeed : baseMaxSpeed;

    // Acceleration / braking
    if (forward || isBoosting) {
      const throttleStrength = kbForward ? 1 : Math.max(0.55, mobileThrottle || (isBoosting ? 1 : 0));
      const accel = isBoosting ? params.boostAccel : params.accel;
      speed += accel * throttleStrength * dt;
    }
    if (back || brakeKey) {
      speed -= params.brake * 3 * dt;
      if (speed < 0) speed = 0;
    }
  
    // Friction
    const fr = params.friction * (onAsphalt ? 1.0 : 1.6);
    if (!forward && !back && !brakeKey) {
      if (speed > 0) speed = Math.max(0, speed - fr * dt);
      if (speed < 0) speed = Math.min(0, speed + fr * dt);
    }
  
    // Clamp speed
    speed = THREE.MathUtils.clamp(speed, -25, maxSpeed);
  
    // Boost meter
    if (boostKey && onAsphalt && boost > 0) {
      boost = Math.max(0, boost - params.boostDrain * dt);
    } else {
      boost = Math.min(params.maxBoost, boost + params.boostRegen * dt);
    }
    ui.boost.style.width = `${(boost / params.maxBoost) * 100}%`;
  
    // Steering: keyboard wins if pressed, otherwise use mobile analog turn
    let steer = 0;
    if (kbLeft) steer += 1;
    if (kbRight) steer -= 1;
  
    if (!kbLeft && !kbRight) {
      steer = -mobileTurn;
    }
  
    const turn = params.turnRate * steer * (0.6 + 0.4 * (1 - Math.abs(speed) / params.maxSpeed));
    heading += turn * dt * grip;
  
    // Integrate
    const vx = -Math.sin(heading) * speed * dt;
    const vz = -Math.cos(heading) * speed * dt;
    carRig.position.x += vx;
    carRig.position.z += vz;
    carRig.rotation.y = heading;
  
    // Animate rear wheels based on speed
    if (carBody && carBody.userData.rearWheels) {
      const wheelRotation = speed * dt * 2;
      carBody.userData.rearWheels.forEach(wheel => {
        wheel.rotation.x += wheelRotation;
      });
    }

    // Coin collection + bounce animation
    if (coinGroup) {
      const carPos = carRig.position;
      const t = performance.now() / 1000;
      coinGroup.children.forEach((coin, i) => {
        if (!coin.userData.alive) return;
        // Bounce
        coin.position.y = 1.8 + Math.sin(t * 2.5 + i * 0.4) * 0.6;
        coin.rotation.z += dt * 2;
        // Collect
        const dx = coin.position.x - carPos.x;
        const dz = coin.position.z - carPos.z;
        if (Math.sqrt(dx * dx + dz * dz) < 3.5) {
          coin.userData.alive = false;
          coin.visible = false;
          coinsCollected++;
          if (ui.coins) ui.coins.textContent = coinsCollected;
        }
      });
    }

    // Ghost recording — store elapsed time with each frame
    ghostFrames.push({ x: carRig.position.x, z: carRig.position.z, h: heading, t: performance.now() - lapStartTime });

    // Ghost playback — seek by elapsed time so ghost takes exactly as long as best lap
    if (bestGhostFrames.length > 0 && ghostRig) {
      ghostRig.visible = true;
      const elapsed = performance.now() - lapStartTime;
      // Binary search for the closest frame by time
      let lo = 0, hi = bestGhostFrames.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (bestGhostFrames[mid].t < elapsed) lo = mid + 1; else hi = mid;
      }
      const gf = bestGhostFrames[lo];
      ghostRig.position.set(gf.x, 0.3, gf.z);
      ghostRig.rotation.y = gf.h;
    }

    // Confine car to track
    confineToPlayableArea();

    // Lap + checkpoint logic
    handleCheckpointsAndLaps();

    // HUD updates
    if (ui.speed) ui.speed.textContent = Math.round(Math.abs(speed));
    if (ui.lap)   ui.lap.textContent   = lap;
    if (ui.lapTimer) ui.lapTimer.textContent = formatMs(performance.now() - lapStartTime);
    if (ui.best)  ui.best.textContent  = bestLap != null ? formatMs(bestLap) : '--:--.--';
  }

  function formatMs(ms) {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const ss = s % 60;
    const cs = Math.floor((ms % 1000) / 10);
    return `${m}:${String(ss).padStart(2,'0')}.${String(cs).padStart(2,'0')}`;
  }

  function pointInAsphalt(x, z) {
    const R = TRACK_OUTER_RADIUS_X;
    const Ri = R - TRACK_WIDTH;
    // Check if point is in either loop's ring
    const inLoop = (oz) => {
      const dx = x, dz = z - oz;
      const dist = Math.sqrt(dx * dx + dz * dz);
      return dist <= R && dist >= Ri;
    };
    // Also allow the crossing bridge area
    const inBridge = Math.abs(x) <= TRACK_WIDTH * 0.5 && Math.abs(z) <= TRACK_WIDTH * 1.1;
    return inLoop(-LOOP_OFFSET) || inLoop(LOOP_OFFSET) || inBridge;
  }

  function confineToPlayableArea() {
    const x = carRig.position.x, z = carRig.position.z;
    const R = TRACK_OUTER_RADIUS_X + 1;
    const Ri = TRACK_OUTER_RADIUS_X - TRACK_WIDTH - 1;
    // Figure-8 crossing zone: loops overlap by (R - LOOP_OFFSET) units on each side of z=0
    const crossingHalf = TRACK_OUTER_RADIUS_X - LOOP_OFFSET; // = 25

    if (Math.abs(z) < crossingHalf + 5) {
      // In the crossing zone: car is legal if it's inside either loop's ring
      const inTop = (() => { const dz = z + LOOP_OFFSET; const d = Math.sqrt(x * x + dz * dz); return d >= Ri && d <= R; })();
      const inBot = (() => { const dz = z - LOOP_OFFSET; const d = Math.sqrt(x * x + dz * dz); return d >= Ri && d <= R; })();
      if (!inTop && !inBot) {
        // Off-track in crossing: push to the nearest loop's ring centre-line
        const dTop = Math.sqrt(x * x + (z + LOOP_OFFSET) * (z + LOOP_OFFSET));
        const dBot = Math.sqrt(x * x + (z - LOOP_OFFSET) * (z - LOOP_OFFSET));
        const oz = dTop < dBot ? -LOOP_OFFSET : LOOP_OFFSET;
        const dzc = z - oz;
        const dist = Math.sqrt(x * x + dzc * dzc);
        const angle = Math.atan2(dzc, x);
        const target = THREE.MathUtils.clamp(dist, Ri + 1, R - 1);
        carRig.position.x = Math.cos(angle) * target;
        carRig.position.z = Math.sin(angle) * target + oz;
        speed *= 0.7;
      }
      return;
    }

    // Outside crossing zone: only test against the loop the car is currently in
    const oz = z < 0 ? -LOOP_OFFSET : LOOP_OFFSET;
    const dx = x, dz = z - oz;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (dist > R) {
      const angle = Math.atan2(dz, dx);
      carRig.position.x = Math.cos(angle) * (R - 1);
      carRig.position.z = Math.sin(angle) * (R - 1) + oz;
      speed *= 0.6;
    } else if (dist < Ri && Math.abs(z) > TRACK_WIDTH) {
      const angle = Math.atan2(dz, dx);
      carRig.position.x = Math.cos(angle) * (Ri + 1);
      carRig.position.z = Math.sin(angle) * (Ri + 1) + oz;
      speed *= 0.5;
    }
  }

  function buildGhostCar() {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.55, depthWrite: false });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 3.4), mat);
    body.position.y = 0.3;
    group.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.6), mat);
    cabin.position.set(0, 0.6 + 0.25, -0.2);
    group.add(cabin);
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, wireframe: true });
    const edgeBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 3.4), edgeMat);
    edgeBody.position.y = 0.3;
    group.add(edgeBody);
    group.visible = false;
    return group;
  }

  function showCountdown(val) {
    let el = document.getElementById('countdownOverlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'countdownOverlay';
      Object.assign(el.style, {
        position: 'fixed', inset: '0', display: 'flex', alignItems: 'center',
        justifyContent: 'center', zIndex: '10100', pointerEvents: 'none',
        willChange: 'opacity', backfaceVisibility: 'hidden', transform: 'translateZ(0)'
      });
      document.body.appendChild(el);
    }
    el.innerHTML = `<span style="font-size:clamp(80px,20vw,160px); font-weight:900; font-family:system-ui;
      color:${val === 'GO!' ? '#00ff41' : '#fff'}; text-shadow:0 0 40px ${val === 'GO!' ? '#00ff41' : '#fff'};
      animation:cdPop 0.25s ease-out; will-change:transform,opacity;">${val}</span>`;
    if (!document.getElementById('cdStyle')) {
      const s = document.createElement('style');
      s.id = 'cdStyle';
      s.textContent = '@keyframes cdPop{from{transform:scale(1.6);opacity:0}to{transform:scale(1);opacity:1}}';
      document.head.appendChild(s);
    }
    el.style.display = 'flex';
  }

  function hideCountdown() {
    const el = document.getElementById('countdownOverlay');
    if (el) el.style.display = 'none';
  }

  function handleCheckpointsAndLaps() {
    const cp = checkpoints[0];
    if (!cp) return;
    if (Math.abs(carRig.position.x - cp.p.x) > 60) { prevSide = null; return; }
    const side = carRig.position.z > cp.p.z ? 1 : -1;
    if (prevSide !== null && prevSide === -1 && side === 1) {
      lap += 1;
      const now = performance.now();
      const lapTime = now - lapStartTime;
      lapStartTime = now;
      if (bestLap == null || lapTime < bestLap) {
        bestLap = lapTime;
        bestGhostFrames = ghostFrames.slice();
      }
      ghostFrames = [];
      flashBanner(`Lap ${lap} — ${formatMs(lapTime)}`);
    }
    prevSide = side;
  }

  // ======== simple UI ========
  function ensureUI() {
    // Create a tiny hud if none exists
    let hud = document.getElementById('hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'hud';
      hud.style.position = 'fixed';
      hud.style.left = '12px';
      hud.style.top = '12px';
      hud.style.zIndex = '10000';
      hud.style.fontFamily = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      hud.style.color = '#fff';
      hud.style.textShadow = '0 1px 2px rgba(0,0,0,0.6)';
      hud.innerHTML = `
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <div style="background:rgba(0,0,0,0.7); padding:4px 8px; border-radius:4px; border-left:2px solid #ff6b35; font-size:12px;">Lap: <span id="hudLap" style="color:#ff6b35; font-weight:bold;">0</span></div>
          <div style="background:rgba(0,0,0,0.7); padding:4px 8px; border-radius:4px; border-left:2px solid #ffd54f; font-size:12px;">Coins: <span id="hudCoins" style="color:#ffd54f; font-weight:bold;">0</span></div>
          <div style="background:rgba(0,0,0,0.7); padding:4px 8px; border-radius:4px; border-left:2px solid #4fc3f7; font-size:12px;">Time: <span id="hudLapTimer" style="color:#4fc3f7; font-weight:bold;">0:00.00</span></div>
          <div style="background:rgba(0,0,0,0.7); padding:4px 8px; border-radius:4px; border-left:2px solid #66bb6a; font-size:12px;">Best: <span id="hudBest" style="color:#66bb6a; font-weight:bold;">--:--.--</span></div>
          <div style="background:rgba(0,0,0,0.7); padding:4px 8px; border-radius:4px; border-left:2px solid #ab47bc; font-size:12px;">Speed: <span id="hudSpeed" style="color:#ab47bc; font-weight:bold;">0</span></div>
        </div>
        <div style="background:rgba(0,0,0,0.7); padding:6px 8px; border-radius:4px; border-left:2px solid #19d27d; margin-top:6px; width:180px;">
          <div style="color:#19d27d; font-weight:bold; font-size:10px; margin-bottom:3px;">BOOST</div>
          <div style="width:100%; height:6px; background:rgba(255,255,255,0.2); border-radius:3px; overflow:hidden;">
            <div id="hudBoost" style="height:100%; width:100%; background:linear-gradient(90deg, #19d27d, #4caf50); transition:width 0.1s ease;"></div>
          </div>
        </div>
        <style>
          @media (max-width: 1200px) {
            #hud { left: 8px !important; top: 8px !important; }
            #hud > div:first-child { gap: 6px !important; }
            #hud > div:first-child > div { padding: 3px 6px !important; font-size: 11px !important; }
            #hud > div:last-child { width: 150px !important; padding: 4px 6px !important; }
            #exitBtn { top: 32px !important; }
          }
        </style>
      `;
      document.body.appendChild(hud);
      hud.style.display = 'none'; // Hide initially
    }
    // Banner
    let banner = document.getElementById('hudBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'hudBanner';
      banner.style.position = 'fixed';
      banner.style.top = '50%';
      banner.style.left = '50%';
      banner.style.transform = 'translate(-50%, -50%)';
      banner.style.padding = '10px 14px';
      banner.style.background = 'rgba(0,0,0,0.6)';
      banner.style.color = '#fff';
      banner.style.borderRadius = '8px';
      banner.style.fontWeight = '600';
      banner.style.display = 'none';
      banner.style.zIndex = '10001';
      document.body.appendChild(banner);
    }
    return {
      root: hud,
      speed: document.getElementById('hudSpeed'),
      lap: document.getElementById('hudLap'),
      lapTimer: document.getElementById('hudLapTimer'),
      best: document.getElementById('hudBest'),
      coins: document.getElementById('hudCoins'),
      boost: document.getElementById('hudBoost'),
      banner
    };
  }

  function flashBanner(text) {
    const el = document.getElementById('hudBanner');
    if (!el) return;
    el.textContent = text;
    el.style.display = 'block';
    el.style.opacity = '1';
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1800, easing: 'ease-out' }).onfinish = () => {
      el.style.display = 'none';
    };
  }


  function buildCoins(_rx, _rz, _tw, count = 40) {
    const group = new THREE.Group();
    const R = TRACK_OUTER_RADIUS_X - TRACK_WIDTH * 0.75;
    const textMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    let ci = 0;
    [-LOOP_OFFSET, LOOP_OFFSET].forEach(oz => {
      for (let i = 0; i < count / 2; i++) {
        const t = (i / (count / 2)) * Math.PI * 2;
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 0.3, 24),
          new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.3, roughness: 0.4, emissive: 0x332200, emissiveIntensity: 0.2 })
        );
        coin.rotation.x = Math.PI / 2;
        coin.position.set(Math.cos(t) * R, 1.8, Math.sin(t) * R + oz);
        coin.userData.alive = true;
        coin.userData.idx = ci++;
        const dBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.2), textMat);
        dBox.position.set(-0.5, 0, 0.16);
        coin.add(dBox);
        const wBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.2), textMat);
        wBox.position.set(0.5, 0, 0.16);
        coin.add(wBox);
        group.add(coin);
      }
    });
    return group;
  }

}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initGame);
} else {
  initGame();
}





//MOBILE JS
const section = document.getElementById("mobileSkillsGame");
const woman = document.getElementById("stickWoman");
const tags = [...document.querySelectorAll(".skill-tag")];

if (section && woman && tags.length) {
  let lastScrollY = window.scrollY;

  tags.forEach(tag => {
    tag.style.left = `${tag.dataset.x}%`;
  });

  function updateSkillGame() {
    const rect = section.getBoundingClientRect();
    const windowH = window.innerHeight;

    const start = windowH;
    const end = -rect.height;
    const progress = Math.max(0, Math.min(1, (start - rect.top) / (start - end)));

    const lane = section.querySelector(".skill-lane");
    if (!lane) return;

    const laneWidth = lane.offsetWidth;
    const womanWidth = woman.offsetWidth;
    const womanX = progress * (laneWidth - womanWidth);

    woman.style.transform = `translateX(${womanX}px)`;

    const currentScrollY = window.scrollY;
    const direction = currentScrollY > lastScrollY ? "forward" : "backward";
    woman.dataset.direction = direction;
    lastScrollY = currentScrollY;

    tags.forEach(tag => {
      if (tag.classList.contains("collected")) return;

      const tagX = (parseFloat(tag.dataset.x) / 100) * laneWidth;
      const distance = Math.abs((womanX + womanWidth * 0.7) - tagX);

      if (distance < 38) {
        tag.classList.add("collected");
      }
    });
  }

  window.addEventListener("scroll", updateSkillGame, { passive: true });
  window.addEventListener("resize", updateSkillGame);
  updateSkillGame();
}



// Joystick binding is handled by bindMobileButtons() in index.html