(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hudLevel = document.getElementById('hud-level');
  const hudFlow = document.getElementById('hud-flow');
  const hudScore = document.getElementById('hud-score');
  const hudTime = document.getElementById('hud-time');
  const hintFact = document.getElementById('hint-fact');

  const overlayMenu = document.getElementById('overlay-menu');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayHelp = document.getElementById('overlay-help');
  const overlayGameOver = document.getElementById('overlay-gameover');

  const finalScoreEl = document.getElementById('final-score');
  const finalLevelEl = document.getElementById('final-level');
  const finalMessageEl = document.getElementById('final-message');

  const btnStart = document.getElementById('btn-start');
  const btnHow = document.getElementById('btn-how');
  const btnHelp = document.getElementById('btn-help');
  const btnCloseHelp = document.getElementById('btn-close-help');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnSound = document.getElementById('btn-sound');

  const FACTS = [
    'Fact: Ancient water clocks used tapered bowls to keep flow rates constant.',
    'Fact: Hydrostatic pressure depends on water depth, not the total width of the vessel.',
    'Fact: Glacial fjords form when retreating ice carves deep U-shaped valleys.',
    'Fact: The word "clepsydra" comes from Greek roots meaning "water thief".',
  ];

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  // Game state
  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'paused' | 'gameover'
    prevModeBeforeHelp: 'menu',
    // Viewport metrics in CSS pixels
    viewWidth: LOGICAL_WIDTH,
    viewHeight: LOGICAL_HEIGHT,
    dpr: 1,
    // Logical playfield transform (preserves 16:9 proportions)
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    // Single animation loop handle
    rafId: null,
    lastFrameTime: 0,
    elapsed: 0,
    timeLeft: 60,
    level: 1,
    score: 0,
    valveOpen: 0.5, // 0..1
    waterLevel: 0.52, // 0..1 inside clepsydra basin
    targetMin: 0.42,
    targetMax: 0.62,
    targetSpeed: 0.18,
    floeDrift: 0,
    soundOn: true,
    droplets: [],
    snowflakes: [],
    keys: {
      up: false,
      down: false,
    },
    dragging: false,
    audioCtx: null,
  };

  function initSnow() {
    state.snowflakes = Array.from({ length: 48 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 2.2,
      speed: 0.02 + Math.random() * 0.045,
      drift: (Math.random() - 0.5) * 0.02,
      alpha: 0.25 + Math.random() * 0.55,
    }));
  }

  function resizeCanvas() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.viewWidth = Math.max(320, Math.floor(rect.width));
    state.viewHeight = Math.max(240, Math.floor(rect.height));

    canvas.width = Math.floor(state.viewWidth * state.dpr);
    canvas.height = Math.floor(state.viewHeight * state.dpr);
    canvas.style.width = `${state.viewWidth}px`;
    canvas.style.height = `${state.viewHeight}px`;

    // Uniform scale to preserve logical playfield aspect ratio
    state.scale = Math.min(
      state.viewWidth / LOGICAL_WIDTH,
      state.viewHeight / LOGICAL_HEIGHT
    );
    state.offsetX = (state.viewWidth - LOGICAL_WIDTH * state.scale) * 0.5;
    state.offsetY = (state.viewHeight - LOGICAL_HEIGHT * state.scale) * 0.5;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function playBeep(freq = 520, duration = 0.06, gainValue = 0.03) {
    if (!state.soundOn) return;
    try {
      if (!state.audioCtx) {
        state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = gainValue;
      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start();
      osc.stop(state.audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors when autoplay is restricted
    }
  }

  function setOverlay(activeEl) {
    [overlayMenu, overlayPause, overlayHelp, overlayGameOver].forEach((el) => {
      el.classList.toggle('active', el === activeEl);
    });
  }

  function updateHUD() {
    hudLevel.textContent = String(state.level);
    hudFlow.textContent = `${Math.round(state.valveOpen * 100)}%`;
    hudScore.textContent = String(Math.floor(state.score));
    hudTime.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
    btnPause.disabled = state.mode !== 'playing' && state.mode !== 'paused';
  }

  function resetGame() {
    state.elapsed = 0;
    state.timeLeft = 60;
    state.level = 1;
    state.score = 0;
    state.valveOpen = 0.5;
    state.waterLevel = 0.52;
    state.targetMin = 0.42;
    state.targetMax = 0.62;
    state.droplets = [];
    hintFact.textContent = FACTS[0];
    updateHUD();
  }

  function startGame() {
    resetGame();
    state.mode = 'playing';
    setOverlay(null);
    updateHUD();
    playBeep(660, 0.08);
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    setOverlay(overlayPause);
    updateHUD();
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    setOverlay(null);
    updateHUD();
  }

  function endGame() {
    state.mode = 'gameover';
    finalScoreEl.textContent = String(Math.floor(state.score));
    finalLevelEl.textContent = String(state.level);
    finalMessageEl.textContent =
      state.score >= 300
        ? 'Master timekeeper! Your flow control matched the glacial rhythm.'
        : 'Solid calibration! Keep the water band centered to build your score faster.';
    setOverlay(overlayGameOver);
    updateHUD();
    playBeep(392, 0.14);
  }

  function openHelp() {
    if (overlayHelp.classList.contains('active')) return;
    state.prevModeBeforeHelp = state.mode;
    if (state.mode === 'playing') {
      state.mode = 'paused';
    }
    setOverlay(overlayHelp);
    updateHUD();
  }

  function closeHelp() {
    if (state.prevModeBeforeHelp === 'playing') {
      state.mode = 'playing';
      setOverlay(null);
    } else if (state.prevModeBeforeHelp === 'paused') {
      state.mode = 'paused';
      setOverlay(overlayPause);
    } else if (state.prevModeBeforeHelp === 'gameover') {
      setOverlay(overlayGameOver);
    } else {
      setOverlay(overlayMenu);
    }
    updateHUD();
  }

  function pulseDroplets() {
    if (state.mode !== 'playing') return;
    state.waterLevel = Math.min(0.96, state.waterLevel + 0.045);
    for (let i = 0; i < 6; i++) {
      state.droplets.push({
        xOffset: (Math.random() - 0.5) * 18,
        y: 0.28,
        vy: 0.35 + Math.random() * 0.25,
        r: 2.5 + Math.random() * 2.5,
      });
    }
    playBeep(740, 0.04, 0.025);
  }

  function setValveFromPointer(clientY) {
    const rect = canvas.getBoundingClientRect();
    const localY = clientY - rect.top - state.offsetY;
    const logicalY = localY / Math.max(0.0001, state.scale);
    const normY = 1 - Math.max(0, Math.min(1, logicalY / LOGICAL_HEIGHT));
    state.valveOpen = normY;
  }

  // Simulation update
  function update(dt) {
    state.elapsed += dt;
    state.floeDrift = Math.sin(state.elapsed * 0.45) * 18;

    // Snow always drifts gently
    for (const s of state.snowflakes) {
      s.y += s.speed * dt;
      s.x += s.drift * dt;
      if (s.y > 1.02) {
        s.y = -0.02;
        s.x = Math.random();
      }
      if (s.x < -0.02) s.x = 1.02;
      if (s.x > 1.02) s.x = -0.02;
    }

    if (state.mode !== 'playing') return;

    // Keyboard valve control
    const valveSpeed = 0.85;
    if (state.keys.up) state.valveOpen = Math.min(1, state.valveOpen + valveSpeed * dt);
    if (state.keys.down) state.valveOpen = Math.max(0, state.valveOpen - valveSpeed * dt);

    // Timer & level progression
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      endGame();
      return;
    }

    const nextLevel = 1 + Math.floor((60 - state.timeLeft) / 15);
    if (nextLevel !== state.level) {
      state.level = nextLevel;
      hintFact.textContent = FACTS[(state.level - 1) % FACTS.length];
      playBeep(587, 0.09, 0.035);
    }

    // Moving target band (gentle harmonic challenge)
    const bandHalf = Math.max(0.065, 0.11 - (state.level - 1) * 0.012);
    const center = 0.5 + Math.sin(state.elapsed * (0.28 + state.level * 0.08)) * 0.18;
    state.targetMin = center - bandHalf;
    state.targetMax = center + bandHalf;

    // Simple clepsydra physics: inflow from valve vs hydrostatic outflow (~sqrt(depth))
    const inflow = state.valveOpen * 0.24;
    const outflow = Math.sqrt(Math.max(0.01, state.waterLevel)) * 0.165;
    state.waterLevel = Math.max(0.04, Math.min(0.98, state.waterLevel + (inflow - outflow) * dt));

    // Score when inside target band
    if (state.waterLevel >= state.targetMin && state.waterLevel <= state.targetMax) {
      state.score += (12 + state.level * 4) * dt;
    }

    // Ambient meltwater droplets scaled by valve opening
    if (Math.random() < state.valveOpen * 0.45) {
      state.droplets.push({
        xOffset: (Math.random() - 0.5) * 14,
        y: 0.28,
        vy: 0.35 + state.valveOpen * 0.35,
        r: 2 + Math.random() * 2.2,
      });
    }

    for (let i = state.droplets.length - 1; i >= 0; i--) {
      const d = state.droplets[i];
      d.y += d.vy * dt;
      if (d.y > 0.78 - state.waterLevel * 0.32) {
        state.droplets.splice(i, 1);
      }
    }

    updateHUD();
  }

  // Rendering (draws inside logical LOGICAL_WIDTH x LOGICAL_HEIGHT space)
  function drawSky() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#061321');
    sky.addColorStop(0.52, '#0f3049');
    sky.addColorStop(1, '#091f30');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle aurora ribbon
    ctx.save();
    ctx.globalAlpha = 0.18;
    const aurora = ctx.createLinearGradient(0, h * 0.08, w, h * 0.32);
    aurora.addColorStop(0, 'rgba(94, 215, 242, 0)');
    aurora.addColorStop(0.4, 'rgba(94, 215, 242, 0.7)');
    aurora.addColorStop(0.7, 'rgba(104, 240, 198, 0.55)');
    aurora.addColorStop(1, 'rgba(94, 215, 242, 0)');
    ctx.fillStyle = aurora;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.22);
    for (let x = 0; x <= w; x += 40) {
      const y = h * 0.16 + Math.sin(x * 0.006 + state.elapsed * 0.4) * 26;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h * 0.32);
    ctx.lineTo(0, h * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFjordMountains() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    // Far peaks
    ctx.fillStyle = '#0c2336';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w * 0.18, h * 0.36);
    ctx.lineTo(w * 0.34, h * 0.58);
    ctx.lineTo(w * 0.56, h * 0.3);
    ctx.lineTo(w * 0.78, h * 0.54);
    ctx.lineTo(w * 0.92, h * 0.38);
    ctx.lineTo(w, h * 0.56);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Near peaks
    ctx.fillStyle = '#113048';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w * 0.12, h * 0.5);
    ctx.lineTo(w * 0.28, h * 0.68);
    ctx.lineTo(w * 0.48, h * 0.48);
    ctx.lineTo(w * 0.72, h * 0.7);
    ctx.lineTo(w * 0.88, h * 0.52);
    ctx.lineTo(w, h * 0.66);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Fjord water plane
    const waterY = h * 0.78;
    const waterGrad = ctx.createLinearGradient(0, waterY, 0, h);
    waterGrad.addColorStop(0, '#134766');
    waterGrad.addColorStop(1, '#071b2b');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, waterY, w, h - waterY);

    // Subtle shimmer lines
    ctx.strokeStyle = 'rgba(170, 232, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = waterY + 14 + i * 18;
      const offset = Math.sin(state.elapsed * 0.8 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(w * 0.12 + offset, y);
      ctx.lineTo(w * 0.34 + offset, y);
      ctx.stroke();
    }
  }

  function drawIceFloeAndClepsydra() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const cx = w * 0.5;
    const floeY = h * 0.24 + Math.sin(state.elapsed * 0.7) * 4;
    const floeX = cx + state.floeDrift * 0.35;

    // Upper drifting glacial floe
    ctx.save();
    ctx.translate(floeX, floeY);
    const floeGrad = ctx.createLinearGradient(0, -28, 0, 26);
    floeGrad.addColorStop(0, '#e8f8ff');
    floeGrad.addColorStop(1, '#79c9e3');
    ctx.fillStyle = floeGrad;
    ctx.beginPath();
    ctx.moveTo(-115, 0);
    ctx.lineTo(-82, -26);
    ctx.lineTo(42, -22);
    ctx.lineTo(108, -6);
    ctx.lineTo(94, 18);
    ctx.lineTo(16, 26);
    ctx.lineTo(-84, 20);
    ctx.closePath();
    ctx.fill();

    // Brass valve spout
    ctx.fillStyle = '#c89b44';
    ctx.fillRect(-16, 18, 32, 16);
    ctx.fillStyle = '#f0cb7a';
    ctx.fillRect(-24 * (0.4 + state.valveOpen * 0.6), 28, 48 * (0.4 + state.valveOpen * 0.6), 8);
    ctx.restore();

    // Falling droplets
    ctx.fillStyle = '#7ce5ff';
    for (const d of state.droplets) {
      const dx = cx + d.xOffset;
      const dy = h * d.y;
      ctx.beginPath();
      ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main Clepsydra vessel (glass + brass frame)
    const vw = Math.min(240, w * 0.42);
    const vh = Math.min(250, h * 0.38);
    const vx = cx - vw / 2;
    const vy = h * 0.42;

    // Vessel water fill
    const fillH = vh * state.waterLevel;
    const fillY = vy + vh - fillH;
    const inTarget = state.waterLevel >= state.targetMin && state.waterLevel <= state.targetMax;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(vx + 8, vy + 8, vw - 16, vh - 16, 14);
    ctx.clip();

    const liquidGrad = ctx.createLinearGradient(0, fillY, 0, vy + vh);
    liquidGrad.addColorStop(0, inTarget ? '#79f0d8' : '#5ed7f2');
    liquidGrad.addColorStop(1, '#125c82');
    ctx.fillStyle = liquidGrad;
    ctx.fillRect(vx, fillY, vw, fillH + 12);

    // Target band indicator inside vessel
    const bandTop = vy + vh - vh * state.targetMax;
    const bandH = vh * (state.targetMax - state.targetMin);
    ctx.fillStyle = inTarget ? 'rgba(121, 240, 216, 0.22)' : 'rgba(228, 184, 94, 0.22)';
    ctx.fillRect(vx, bandTop, vw, bandH);
    ctx.strokeStyle = inTarget ? '#79f0d8' : '#e4b85e';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vx, bandTop);
    ctx.lineTo(vx + vw, bandTop);
    ctx.moveTo(vx, bandTop + bandH);
    ctx.lineTo(vx + vw, bandTop + bandH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Vessel outer glass/brass border
    ctx.strokeStyle = '#d9f3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(vx, vy, vw, vh, 16);
    ctx.stroke();

    // Brass collar rings
    ctx.fillStyle = '#c89b44';
    ctx.fillRect(vx - 8, vy - 6, vw + 16, 10);
    ctx.fillRect(vx - 10, vy + vh - 4, vw + 20, 12);

    // Graduation ticks
    ctx.strokeStyle = 'rgba(238, 248, 252, 0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 4; i++) {
      const ty = vy + (vh / 5) * i;
      ctx.beginPath();
      ctx.moveTo(vx + 10, ty);
      ctx.lineTo(vx + 24, ty);
      ctx.moveTo(vx + vw - 24, ty);
      ctx.lineTo(vx + vw - 10, ty);
      ctx.stroke();
    }

    // Status label beneath vessel
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = inTarget ? '#79f0d8' : '#e4b85e';
    ctx.fillText(
      inTarget ? 'Flow Balanced — Scoring!' : 'Adjust Valve to Match Target Band',
      cx,
      vy + vh + 28
    );
  }

  function drawSnow() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    ctx.fillStyle = '#eef8fc';
    for (const s of state.snowflakes) {
      ctx.globalAlpha = s.alpha;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    // Clear and fill outer viewport so letterbox/pillarbox margins blend seamlessly
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, state.viewHeight);
    bg.addColorStop(0, '#061321');
    bg.addColorStop(1, '#071b2b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, state.viewWidth, state.viewHeight);

    // Draw logical playfield with preserved aspect ratio
    ctx.save();
    ctx.translate(state.offsetX, state.offsetY);
    ctx.scale(state.scale, state.scale);
    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();

    drawSky();
    drawFjordMountains();
    drawIceFloeAndClepsydra();
    drawSnow();
    ctx.restore();
  }

  // Single requestAnimationFrame loop with delta-time clamping
  function loop(now) {
    const rawDt = (now - state.lastFrameTime) / 1000;
    state.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    update(dt);
    render();
    state.rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (state.rafId !== null) return;
    state.lastFrameTime = performance.now();
    state.rafId = requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
    const resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(canvas.parentElement);
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      state.keys.up = true;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      state.keys.down = true;
    } else if (e.code === 'Space') {
      if (state.mode === 'playing') {
        e.preventDefault();
        pulseDroplets();
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (overlayHelp.classList.contains('active')) {
        closeHelp();
      } else if (state.mode === 'playing') {
        pauseGame();
      } else if (state.mode === 'paused') {
        resumeGame();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') state.keys.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') state.keys.down = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    state.dragging = true;
    setValveFromPointer(e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.dragging || state.mode !== 'playing') return;
    setValveFromPointer(e.clientY);
  });

  window.addEventListener('pointerup', () => {
    state.dragging = false;
  });

  btnStart.addEventListener('click', startGame);
  btnHow.addEventListener('click', openHelp);
  btnHelp.addEventListener('click', openHelp);
  btnCloseHelp.addEventListener('click', closeHelp);
  btnPause.addEventListener('click', () => {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  });
  btnResume.addEventListener('click', resumeGame);
  btnRestartPause.addEventListener('click', startGame);
  btnPlayAgain.addEventListener('click', startGame);
  btnSound.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    btnSound.textContent = state.soundOn ? '🔊' : '🔇';
  });

  // Boot
  initSnow();
  resizeCanvas();
  updateHUD();
  startLoop();
})();
