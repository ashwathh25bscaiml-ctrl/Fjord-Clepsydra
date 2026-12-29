(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const hudLevel = document.getElementById('hud-level');
  const hudFlow = document.getElementById('hud-flow');
  const hudMeter = document.getElementById('hud-meter');
  const hudTarget = document.getElementById('hud-target');
  const hudGates = document.getElementById('hud-gates');
  const hudCombo = document.getElementById('hud-combo');
  const hudScore = document.getElementById('hud-score');
  const hudTime = document.getElementById('hud-time');
  const hintFact = document.getElementById('hint-fact');

  const overlays = {
    TITLE: document.getElementById('overlay-title'),
    LEVEL_SELECT: document.getElementById('overlay-level-select'),
    TUTORIAL: document.getElementById('overlay-tutorial'),
    PAUSED: document.getElementById('overlay-paused'),
    LEVEL_COMPLETE: document.getElementById('overlay-level-complete'),
    GAME_OVER: document.getElementById('overlay-gameover'),
    VICTORY: document.getElementById('overlay-victory'),
  };

  const lcLevelEl = document.getElementById('lc-level');
  const lcScoreEl = document.getElementById('lc-score');
  const finalScoreEl = document.getElementById('final-score');
  const finalLevelEl = document.getElementById('final-level');
  const finalMessageEl = document.getElementById('final-message');
  const victoryScoreEl = document.getElementById('victory-score');
  const victoryLevelEl = document.getElementById('victory-level');

  const btnStart = document.getElementById('btn-start');
  const btnLevelSelect = document.getElementById('btn-level-select');
  const btnTutorial = document.getElementById('btn-tutorial');
  const btnHelp = document.getElementById('btn-help');
  const btnContinueTutorial = document.getElementById('btn-continue-tutorial');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnSound = document.getElementById('btn-sound');

  const restartButtons = [
    document.getElementById('btn-restart-pause'),
    document.getElementById('btn-restart-lc'),
    document.getElementById('btn-restart-go'),
    document.getElementById('btn-restart-victory'),
  ];

  const mainMenuButtons = [
    document.getElementById('btn-menu-from-levels'),
    document.getElementById('btn-menu-from-tutorial'),
    document.getElementById('btn-menu-from-pause'),
    document.getElementById('btn-menu-from-lc'),
    document.getElementById('btn-menu-from-go'),
    document.getElementById('btn-menu-from-victory'),
  ];

  const levelButtons = Array.from(document.querySelectorAll('.level-btn'));

  const STATES = {
    TITLE: 'TITLE',
    LEVEL_SELECT: 'LEVEL_SELECT',
    TUTORIAL: 'TUTORIAL',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER',
    VICTORY: 'VICTORY',
  };

  const MAX_LEVEL = 4;
  const TIME_BONUS_SECONDS = 5;
  const MAX_TIMER_SECONDS = 45;
  const COMBO_SCORE_STEP = 10;

  // Per-level configurable clepsydra unit definitions
  const LEVEL_CONFIGS = [
    {
      level: 1,
      name: 'Calm Fjord',
      duration: 20,
      passScore: 60,
      dripRate: 24,
      storedWater: 52,
      vesselCapacity: 100,
      outflowFactor: 16.5,
      bandHalf: 0.11,
      bandSpeed: 0.36,
      bandAmplitude: 0.15,
      siphonFlow: 0.5,
      gateAOpen: false,
      gateBOpen: true,
    },
    {
      level: 2,
      name: 'Spring Melt',
      duration: 20,
      passScore: 70,
      dripRate: 27,
      storedWater: 48,
      vesselCapacity: 100,
      outflowFactor: 17.5,
      bandHalf: 0.095,
      bandSpeed: 0.44,
      bandAmplitude: 0.17,
      siphonFlow: 0.5,
      gateAOpen: false,
      gateBOpen: true,
    },
    {
      level: 3,
      name: 'Tidal Drift',
      duration: 20,
      passScore: 80,
      dripRate: 30,
      storedWater: 45,
      vesselCapacity: 100,
      outflowFactor: 18.5,
      bandHalf: 0.082,
      bandSpeed: 0.52,
      bandAmplitude: 0.19,
      siphonFlow: 0.55,
      gateAOpen: true,
      gateBOpen: false,
    },
    {
      level: 4,
      name: 'Glacial Gale',
      duration: 20,
      passScore: 90,
      dripRate: 34,
      storedWater: 42,
      vesselCapacity: 100,
      outflowFactor: 19.5,
      bandHalf: 0.07,
      bandSpeed: 0.6,
      bandAmplitude: 0.21,
      siphonFlow: 0.6,
      gateAOpen: false,
      gateBOpen: true,
    },
  ];

  // Reusable Clepsydra unit model (independent of rendering)
  class ClepsydraUnit {
    constructor(id, label, config) {
      this.id = id;
      this.label = label;
      this.configure(config);
    }

    configure(cfg) {
      this.dripRate = cfg.dripRate;
      this.vesselCapacity = Math.max(1, cfg.vesselCapacity);
      this.storedWater = Math.max(0, Math.min(this.vesselCapacity, cfg.storedWater));
      this.siphon = {
        active: true,
        flowFactor: Math.max(0, Math.min(1, cfg.siphonFlow)),
        pulseTimer: 0,
      };
      this.gates = {
        aOpen: Boolean(cfg.gateAOpen),
        bOpen: Boolean(cfg.gateBOpen),
      };
      this.calibration = {
        outflowFactor: cfg.outflowFactor,
        bandHalf: cfg.bandHalf,
        tolerance: cfg.bandHalf,
        targetLevel: 0.5,
        bandSpeed: cfg.bandSpeed,
        bandAmplitude: cfg.bandAmplitude,
        targetMin: 0.5 - cfg.bandHalf,
        targetMax: 0.5 + cfg.bandHalf,
      };
    }

    get currentLevel() {
      return Math.max(0, Math.min(1, this.storedWater / this.vesselCapacity));
    }

    setFlowFactor(value) {
      this.siphon.flowFactor = Math.max(0, Math.min(1, value));
    }

    toggleGate(which) {
      if (which === 'A') this.gates.aOpen = !this.gates.aOpen;
      if (which === 'B') this.gates.bOpen = !this.gates.bOpen;
    }

    pulse(amount = 4.5, duration = 0.28) {
      this.storedWater = Math.min(this.vesselCapacity, this.storedWater + amount);
      this.siphon.pulseTimer = duration;
    }

    validateTargetRange() {
      const current = this.currentLevel;
      const target = this.calibration.targetLevel;
      const tolerance = this.calibration.tolerance;
      const delta = current - target;
      return {
        inRange: Math.abs(delta) <= tolerance,
        current,
        target,
        tolerance,
        delta,
      };
    }

    isInTargetBand() {
      return this.validateTargetRange().inRange;
    }

    step(dt, elapsed) {
      // Safe deterministic delta-time clamp
      const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));

      if (this.siphon.pulseTimer > 0) {
        this.siphon.pulseTimer = Math.max(0, this.siphon.pulseTimer - safeDt);
      }

      // Deterministic calibrated target level & tolerance band
      const center = 0.5 + Math.sin(elapsed * this.calibration.bandSpeed) * this.calibration.bandAmplitude;
      this.calibration.targetLevel = Math.max(0.15, Math.min(0.85, center));
      this.calibration.tolerance = this.calibration.bandHalf;
      this.calibration.targetMin = Math.max(0.05, this.calibration.targetLevel - this.calibration.tolerance);
      this.calibration.targetMax = Math.min(0.95, this.calibration.targetLevel + this.calibration.tolerance);

      // Single deterministic accumulation & outflow integration per frame
      const gateFactor = (this.gates.aOpen ? 0.5 : 0) + (this.gates.bOpen ? 0.5 : 0);
      const inflowRate = this.siphon.active
        ? this.dripRate * this.siphon.flowFactor * (0.45 + gateFactor * 0.55)
        : 0;
      const currentLvl = this.currentLevel;
      const outflowRate = Math.sqrt(Math.max(0, currentLvl)) * this.calibration.outflowFactor;

      const nextWater = this.storedWater + (inflowRate - outflowRate) * safeDt;
      this.storedWater = Math.max(0, Math.min(this.vesselCapacity, nextWater));
      this.lastInflowRate = inflowRate;
      this.lastOutflowRate = outflowRate;
    }
  }

  const FACTS = [
    'Fact: Ancient water clocks used tapered bowls to keep flow rates constant.',
    'Fact: Hydrostatic pressure depends on water depth, not the total width of the vessel.',
    'Fact: Glacial fjords form when retreating ice carves deep U-shaped valleys.',
    'Fact: The word "clepsydra" comes from Greek roots meaning "water thief".',
  ];

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const mainUnit = new ClepsydraUnit('main', 'Primary Glacial Clepsydra', LEVEL_CONFIGS[0]);
  const laneAUnit = new ClepsydraUnit('laneA', 'West Fjord Rig', {
    ...LEVEL_CONFIGS[1],
    dripRate: 26,
    storedWater: 46,
    siphonFlow: 0.55,
    bandHalf: 0.075,
    bandSpeed: 0.46,
    bandAmplitude: 0.17,
  });
  const laneBUnit = new ClepsydraUnit('laneB', 'East Fjord Rig', {
    ...LEVEL_CONFIGS[1],
    dripRate: 30,
    storedWater: 58,
    siphonFlow: 0.45,
    bandHalf: 0.07,
    bandSpeed: 0.56,
    bandAmplitude: 0.18,
  });

  // Game state (strictly separate from rendering)
  const state = {
    mode: STATES.TITLE,
    returnModeFromTutorial: STATES.TITLE,
    unit: mainUnit,
    laneUnits: [laneAUnit, laneBUnit],
    laneHazards: [
      { phase: 'COOLDOWN', timer: 5.0, slide: 0 },
      { phase: 'COOLDOWN', timer: 9.0, slide: 0 },
    ],
    levelConfig: LEVEL_CONFIGS[0],
    // Viewport metrics in CSS pixels
    viewWidth: LOGICAL_WIDTH,
    viewHeight: LOGICAL_HEIGHT,
    dpr: 1,
    // Logical playfield transform (preserves 16:9 proportions)
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    // Single animation loop & listener guards
    rafId: null,
    listenersBound: false,
    lastFrameTime: 0,
    elapsed: 0,
    timeLeft: LEVEL_CONFIGS[0].duration,
    level: 1,
    score: 0,
    combo: 0,
    bestCombo: 0,
    levelStartScore: 0,
    // Selection & input lock state
    selectedControl: 'VALVE', // 'VALVE' | 'GATE_A' | 'GATE_B'
    selectedLane: 0, // Level 2: 0=West Rig A, 1=East Rig B
    transitionLock: 0, // seconds remaining after state change
    gateAAnim: 1, // smooth open animation 0..1
    gateBAnim: 1, // smooth open animation 0..1
    gateARewarded: false, // prevents duplicate success rewards
    gateBRewarded: false,
    levelClearAwarded: false, // prevents duplicate stage clear bonus
    feedbackText: '',
    feedbackColor: '#79f0d8',
    feedbackTimer: 0,
    // Controlled Level 1 guided tutorial state
    tutStep: 0, // 0=ALIGN, 1=DRIP, 2=READ, 3=GATE, 4=DONE
    tutTimer: 0,
    tutInitialFlow: 0.5,
    // Calving iceberg hazard state (COOLDOWN -> WARNING -> ACTIVE -> COOLDOWN)
    hazard: {
      phase: 'COOLDOWN',
      channel: 'A', // 'A' (left) | 'B' (right)
      timer: 5.5, // grace period at start so no sudden unavoidable hazard
      slide: 0, // 0=clear, 1=blocking channel
    },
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

  function setMode(nextMode) {
    state.mode = nextMode;
    state.transitionLock = 0.25;
    state.keys.up = false;
    state.keys.down = false;
    state.dragging = false;
    Object.values(overlays).forEach((el) => {
      if (el) el.classList.remove('active');
    });
    const active = overlays[nextMode];
    if (active) active.classList.add('active');
    updateHUD();
  }

  function updateHUD() {
    const cal = state.unit.calibration;
    hudLevel.textContent = `${state.level}/${MAX_LEVEL}`;
    if (hudFlow) hudFlow.textContent = `${Math.round(state.unit.siphon.flowFactor * 100)}%`;
    if (hudMeter) {
      if (state.level === 2) {
        const wPct = Math.round(state.laneUnits[0].currentLevel * 100);
        const ePct = Math.round(state.laneUnits[1].currentLevel * 100);
        hudMeter.textContent = `W:${wPct}% E:${ePct}%`;
      } else {
        hudMeter.textContent = `${Math.round(state.unit.currentLevel * 100)}%`;
      }
    }
    if (hudTarget) {
      if (state.level === 2) {
        const wt = Math.round(state.laneUnits[0].calibration.targetLevel * 100);
        const et = Math.round(state.laneUnits[1].calibration.targetLevel * 100);
        hudTarget.textContent = `W:${wt}% E:${et}%`;
      } else {
        hudTarget.textContent = `${Math.round(cal.targetLevel * 100)}% ±${Math.round(cal.tolerance * 100)}%`;
      }
    }
    if (hudGates) {
      if (state.level === 2) {
        const wOk = state.laneUnits[0].isInTargetBand() ? 'OK' : 'OFF';
        const eOk = state.laneUnits[1].isInTargetBand() ? 'OK' : 'OFF';
        hudGates.textContent = `W:${wOk} E:${eOk}`;
      } else {
        const a = state.unit.gates.aOpen ? 'Open' : 'Shut';
        const b = state.unit.gates.bOpen ? 'Open' : 'Shut';
        hudGates.textContent = `A:${a} B:${b}`;
      }
    }
    if (hudCombo) hudCombo.textContent = `${state.combo}×`;
    hudScore.textContent = String(Math.floor(state.score));
    hudTime.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
    btnPause.disabled = state.mode !== STATES.PLAYING && state.mode !== STATES.PAUSED;
  }

  function startLevel(levelNum, preserveScore = false) {
    state.level = Math.max(1, Math.min(MAX_LEVEL, levelNum));
    const cfg = LEVEL_CONFIGS[state.level - 1];
    state.levelConfig = cfg;
    state.unit.configure(cfg);
    state.timeLeft = cfg.duration;
    if (!preserveScore) {
      state.score = 0;
      state.combo = 0;
      state.bestCombo = 0;
    }
    state.levelStartScore = state.score;
    state.gateAAnim = cfg.gateAOpen ? 1 : 0;
    state.gateBAnim = cfg.gateBOpen ? 1 : 0;
    state.gateARewarded = false;
    state.gateBRewarded = false;
    state.levelClearAwarded = false;
    state.feedbackText = '';
    state.feedbackTimer = 0;
    state.tutStep = state.level === 1 ? 0 : 4;
    state.tutTimer = 0;
    state.tutInitialFlow = cfg.siphonFlow;
    state.hazard.phase = 'COOLDOWN';
    state.hazard.channel = 'A';
    state.hazard.timer = state.level === 1 ? 8.0 : 5.0;
    state.hazard.slide = 0;
    // Reset dual-lane Level 2 rigs & hazards (deterministic precision tuning)
    state.laneUnits[0].configure({
      ...LEVEL_CONFIGS[1],
      dripRate: 26,
      storedWater: 46,
      siphonFlow: 0.55,
      bandHalf: 0.075,
      bandSpeed: 0.46,
      bandAmplitude: 0.17,
    });
    state.laneUnits[1].configure({
      ...LEVEL_CONFIGS[1],
      dripRate: 30,
      storedWater: 58,
      siphonFlow: 0.45,
      bandHalf: 0.07,
      bandSpeed: 0.56,
      bandAmplitude: 0.18,
    });
    state.laneHazards[0] = { phase: 'COOLDOWN', timer: 5.0, slide: 0 };
    state.laneHazards[1] = { phase: 'COOLDOWN', timer: 9.0, slide: 0 };
    state.droplets = [];
    hintFact.textContent = FACTS[(state.level - 1) % FACTS.length];
    setMode(STATES.PLAYING);
    playBeep(660, 0.08);
  }

  function startGame() {
    startLevel(1, false);
  }

  function restartLevel() {
    state.score = state.levelStartScore;
    startLevel(state.level, true);
  }

  function pauseGame() {
    if (state.mode !== STATES.PLAYING) return;
    setMode(STATES.PAUSED);
  }

  function resumeGame() {
    if (state.mode !== STATES.PAUSED) return;
    setMode(STATES.PLAYING);
  }

  function goToMainMenu() {
    state.keys.up = false;
    state.keys.down = false;
    state.dragging = false;
    setMode(STATES.TITLE);
  }

  function openTutorial() {
    if (state.mode === STATES.TUTORIAL) return;
    state.returnModeFromTutorial = state.mode;
    setMode(STATES.TUTORIAL);
  }

  function continueFromTutorial() {
    if (state.returnModeFromTutorial === STATES.PLAYING || state.returnModeFromTutorial === STATES.PAUSED) {
      setMode(STATES.PLAYING);
    } else {
      startGame();
    }
  }

  function finishLevel() {
    if (state.levelClearAwarded) return;
    const levelEarned = state.score - state.levelStartScore;
    const required = state.levelConfig.passScore;
    if (levelEarned < required) {
      finalScoreEl.textContent = String(Math.floor(state.score));
      finalLevelEl.textContent = String(state.level);
      finalMessageEl.textContent = `Scored ${Math.floor(levelEarned)} this stage (need ${required}). Recalibrate and try again!`;
      setMode(STATES.GAME_OVER);
      playBeep(330, 0.14);
      return;
    }

    // Award stage clear bonus once
    state.levelClearAwarded = true;
    state.score += 50;

    if (state.level >= MAX_LEVEL) {
      victoryScoreEl.textContent = String(Math.floor(state.score));
      victoryLevelEl.textContent = String(MAX_LEVEL);
      setMode(STATES.VICTORY);
      playBeep(784, 0.14);
      return;
    }

    lcLevelEl.textContent = String(state.level);
    lcScoreEl.textContent = String(Math.floor(state.score));
    setMode(STATES.LEVEL_COMPLETE);
    playBeep(587, 0.12);
  }

  function isInputLocked() {
    return (
      state.mode !== STATES.PLAYING ||
      state.transitionLock > 0 ||
      state.unit.siphon.pulseTimer > 0
    );
  }

  function cycleSelection() {
    if (isInputLocked()) return;
    if (state.level === 2) {
      state.selectedLane = state.selectedLane === 0 ? 1 : 0;
      const rigLabel = state.selectedLane === 0 ? 'West Rig A' : 'East Rig B';
      state.feedbackText = `Selected ${rigLabel}`;
      state.feedbackColor = '#79f0d8';
      state.feedbackTimer = 0.9;
      playBeep(520, 0.03, 0.02);
      return;
    }
    const order = ['VALVE', 'GATE_A', 'GATE_B'];
    const idx = order.indexOf(state.selectedControl);
    state.selectedControl = order[(idx + 1) % order.length];
    playBeep(520, 0.03, 0.02);
  }

  function toggleGate(which) {
    if (isInputLocked()) return;
    const isA = which === 'A';
    const isCurrentlyOpen = isA ? state.unit.gates.aOpen : state.unit.gates.bOpen;
    const alreadyRewarded = isA ? state.gateARewarded : state.gateBRewarded;
    state.selectedControl = isA ? 'GATE_A' : 'GATE_B';

    // Attempting to OPEN a shut gate: validate exact timing (Early / Late / Accurate)
    if (!isCurrentlyOpen) {
      const check = state.unit.validateTargetRange();
      const fillPct = Math.round(check.current * 100);
      if (!check.inRange) {
        // Inaccurate/missed attempt breaks the combo
        const hadCombo = state.combo > 0;
        state.combo = 0;
        if (check.delta < 0) {
          state.feedbackText = hadCombo
            ? `Gate ${which} Early — Combo Reset (0×)!`
            : `Gate ${which} Early — Fill Too Low (${fillPct}%)`;
          state.feedbackColor = '#7ce5ff';
        } else {
          state.feedbackText = hadCombo
            ? `Gate ${which} Late — Combo Reset (0×)!`
            : `Gate ${which} Late — Fill Too High (${fillPct}%)`;
          state.feedbackColor = '#ff8e72';
        }
        state.feedbackTimer = 1.6;
        updateHUD();
        playBeep(check.delta < 0 ? 310 : 220, 0.09, 0.03);
        return;
      }

      // Accurate opening! Increment combo, extend timer, award bonus once per gate per level
      state.unit.toggleGate(which);
      if (!alreadyRewarded) {
        state.combo += 1;
        state.bestCombo = Math.max(state.bestCombo, state.combo);
        const bonusPts = 25 + (state.combo - 1) * COMBO_SCORE_STEP;
        state.score += bonusPts;
        const nextTime = Math.min(MAX_TIMER_SECONDS, state.timeLeft + TIME_BONUS_SECONDS);
        const appliedBonus = Math.max(0, nextTime - state.timeLeft);
        state.timeLeft = nextTime;
        if (isA) state.gateARewarded = true;
        else state.gateBRewarded = true;
        const timeText =
          appliedBonus < TIME_BONUS_SECONDS
            ? `+${appliedBonus.toFixed(1)}s (CAP ${MAX_TIMER_SECONDS}s)`
            : `+${TIME_BONUS_SECONDS}s`;
        state.feedbackText = `Gate ${which} Accurate! Combo ${state.combo}× · ${timeText} · +${bonusPts}`;
        playBeep(740, 0.1, 0.035);
      } else {
        state.feedbackText = `Gate ${which} Re-opened (Already Scored)`;
        playBeep(560, 0.05, 0.025);
      }
      state.feedbackColor = '#79f0d8';
      state.feedbackTimer = 1.6;
      updateHUD();
      return;
    }

    // Closing an open gate is always allowed
    state.unit.toggleGate(which);
    state.feedbackText = `Gate ${which} Closed`;
    state.feedbackColor = '#e4b85e';
    state.feedbackTimer = 1.0;
    playBeep(410, 0.05, 0.025);
  }

  function pulseDroplets() {
    if (isInputLocked()) return;
    state.unit.pulse(4.5, 0.28);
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
    state.unit.setFlowFactor(normY);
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

    // Decay transition lock & feedback banner
    if (state.transitionLock > 0) state.transitionLock = Math.max(0, state.transitionLock - dt);
    if (state.feedbackTimer > 0) state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);

    if (state.mode !== STATES.PLAYING) return;

    // Keyboard siphon flow control (ignored during action/transition lock)
    if (!isInputLocked()) {
      const valveSpeed = 0.85;
      if (state.level === 2) {
        const activeRig = state.laneUnits[state.selectedLane];
        const rigLabel = state.selectedLane === 0 ? 'West Rig A' : 'East Rig B';
        if (state.keys.up) {
          activeRig.setFlowFactor(activeRig.siphon.flowFactor + valveSpeed * dt);
          state.feedbackText = `${rigLabel} Flow: ${Math.round(activeRig.siphon.flowFactor * 100)}%`;
          state.feedbackColor = '#7ce5ff';
          state.feedbackTimer = 0.5;
        }
        if (state.keys.down) {
          activeRig.setFlowFactor(activeRig.siphon.flowFactor - valveSpeed * dt);
          state.feedbackText = `${rigLabel} Flow: ${Math.round(activeRig.siphon.flowFactor * 100)}%`;
          state.feedbackColor = '#7ce5ff';
          state.feedbackTimer = 0.5;
        }
      } else {
        if (state.keys.up) {
          state.unit.setFlowFactor(state.unit.siphon.flowFactor + valveSpeed * dt);
        }
        if (state.keys.down) {
          state.unit.setFlowFactor(state.unit.siphon.flowFactor - valveSpeed * dt);
        }
      }
    }

    // Timer & level completion
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      finishLevel();
      return;
    }

    // Smoothly animate gate shutters toward their model state
    const targetA = state.unit.gates.aOpen ? 1 : 0;
    const targetB = state.unit.gates.bOpen ? 1 : 0;
    const animRate = 4.2 * dt;
    state.gateAAnim += Math.max(-animRate, Math.min(animRate, targetA - state.gateAAnim));
    state.gateBAnim += Math.max(-animRate, Math.min(animRate, targetB - state.gateBAnim));

    // Step calving iceberg hazard state machine (only after Level 1 tutorial completes)
    const hz = state.hazard;
    const hzEnabled = state.level >= 2 || state.tutStep >= 4;
    if (hzEnabled) {
      hz.timer -= dt;
      if (hz.phase === 'COOLDOWN' && hz.timer <= 0) {
        hz.phase = 'WARNING';
        hz.timer = state.level === 1 ? 3.8 : Math.max(2.5, 3.5 - state.level * 0.25);
        playBeep(360, 0.08, 0.025);
      } else if (hz.phase === 'WARNING' && hz.timer <= 0) {
        hz.phase = 'ACTIVE';
        hz.timer = state.level === 1 ? 3.2 : 3.4 + state.level * 0.3;
        playBeep(240, 0.12, 0.03);
      } else if (hz.phase === 'ACTIVE' && hz.timer <= 0) {
        hz.phase = 'COOLDOWN';
        hz.channel = hz.channel === 'A' ? 'B' : 'A';
        hz.timer = state.level === 1 ? 8.0 : Math.max(3.8, 6.5 - state.level * 0.6);
      }
    }
    const targetSlide = hz.phase === 'ACTIVE' ? 1 : 0;
    const slideStep = 3.2 * dt;
    hz.slide += Math.max(-slideStep, Math.min(slideStep, targetSlide - hz.slide));

    // Step reusable clepsydra unit physics (each Level 2 rig is independent)
    if (state.level === 2) {
      state.laneUnits.forEach((u, idx) => {
        u.step(dt, state.elapsed);
        const lh = state.laneHazards[idx];
        lh.timer -= dt;
        if (lh.phase === 'COOLDOWN' && lh.timer <= 0) {
          lh.phase = 'WARNING';
          lh.timer = 3.0;
        } else if (lh.phase === 'WARNING' && lh.timer <= 0) {
          lh.phase = 'ACTIVE';
          lh.timer = 3.5;
        } else if (lh.phase === 'ACTIVE' && lh.timer <= 0) {
          lh.phase = 'COOLDOWN';
          lh.timer = 6.0;
        }
        const tSlide = lh.phase === 'ACTIVE' ? 1 : 0;
        lh.slide += Math.max(-3.2 * dt, Math.min(3.2 * dt, tSlide - lh.slide));
        if (lh.phase === 'ACTIVE') {
          u.storedWater = Math.max(0, u.storedWater - 3.5 * dt);
        }
        if (u.isInTargetBand()) {
          state.score += (8 + state.level * 2) * dt;
        }
      });
    } else {
      state.unit.step(dt, state.elapsed);
    }

    // Apply route-blocking flow penalty if hazard actively blocks an open channel
    if (hz.phase === 'ACTIVE') {
      const blockedOpen =
        (hz.channel === 'A' && state.unit.gates.aOpen) ||
        (hz.channel === 'B' && state.unit.gates.bOpen);
      if (blockedOpen) {
        state.unit.storedWater = Math.max(0, state.unit.storedWater - 4.5 * dt);
      }
    }

    // Controlled Level 1 tutorial progression (one mechanic at a time)
    if (state.level === 1 && state.tutStep < 4) {
      if (state.tutStep === 0) {
        if (state.unit.isInTargetBand()) state.tutTimer += dt;
        if (state.tutTimer >= 1.5) {
          state.tutStep = 1;
          state.tutTimer = 0;
          state.tutInitialFlow = state.unit.siphon.flowFactor;
        }
      } else if (state.tutStep === 1) {
        if (Math.abs(state.unit.siphon.flowFactor - state.tutInitialFlow) >= 0.08) {
          state.tutStep = 2;
          state.tutTimer = 0;
        }
      } else if (state.tutStep === 2) {
        state.tutTimer += dt;
        if (state.tutTimer >= 3.2) {
          state.tutStep = 3;
          state.tutTimer = 0;
        }
      } else if (state.tutStep === 3) {
        if (state.unit.gates.aOpen) {
          state.tutStep = 4;
          state.feedbackText = 'Tutorial Complete — Balance to Finish!';
          state.feedbackColor = '#79f0d8';
          state.feedbackTimer = 2.0;
        }
      }
    }

    // Score when inside calibrated target band
    if (state.unit.isInTargetBand()) {
      state.score += (12 + state.level * 4) * dt;
    }

    // Ambient meltwater droplets scaled by siphon flow
    const flow = state.unit.siphon.flowFactor;
    if (Math.random() < flow * 0.45) {
      state.droplets.push({
        xOffset: (Math.random() - 0.5) * 14,
        y: 0.28,
        vy: 0.35 + flow * 0.35,
        r: 2 + Math.random() * 2.2,
      });
    }

    for (let i = state.droplets.length - 1; i >= 0; i--) {
      const d = state.droplets[i];
      d.y += d.vy * dt;
      if (d.y > 0.78 - state.unit.currentLevel * 0.32) {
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

  function drawCalvingZones() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const waterY = h * 0.78;
    const pulse = 0.6 + Math.sin(state.elapsed * 3.2) * 0.25;

    // Left and right calving danger zones
    const zones = [
      { x: 24, width: 175, label: 'CALVING ZONE' },
      { x: w - 199, width: 175, label: 'CALVING ZONE' },
    ];

    zones.forEach((z, idx) => {
      // Subtle warning wash on water
      ctx.save();
      ctx.fillStyle = `rgba(255, 118, 92, ${0.1 * pulse})`;
      ctx.fillRect(z.x, waterY - 120, z.width, 150);

      // Dashed hazard border
      ctx.strokeStyle = `rgba(255, 146, 102, ${0.55 + pulse * 0.25})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(z.x, waterY - 110, z.width, 128);
      ctx.setLineDash([]);

      // Calving iceberg silhouette
      const bob = Math.sin(state.elapsed * 0.9 + idx * 2.1) * 4;
      const bx = z.x + z.width * 0.5;
      const by = waterY - 12 + bob;
      ctx.fillStyle = '#d9f3ff';
      ctx.beginPath();
      ctx.moveTo(bx - 56, by + 18);
      ctx.lineTo(bx - 40, by - 48);
      ctx.lineTo(bx - 8, by - 68);
      ctx.lineTo(bx + 26, by - 36);
      ctx.lineTo(bx + 54, by - 12);
      ctx.lineTo(bx + 44, by + 22);
      ctx.closePath();
      ctx.fill();

      // Iceberg shadow facet
      ctx.fillStyle = 'rgba(42, 128, 168, 0.45)';
      ctx.beginPath();
      ctx.moveTo(bx - 8, by - 68);
      ctx.lineTo(bx + 26, by - 36);
      ctx.lineTo(bx + 54, by - 12);
      ctx.lineTo(bx + 44, by + 22);
      ctx.lineTo(bx + 4, by + 18);
      ctx.closePath();
      ctx.fill();

      // Small falling ice shard animation
      const shardY = by - 18 + ((state.elapsed * 55 + idx * 40) % 44);
      ctx.fillStyle = '#eaf9ff';
      ctx.fillRect(bx + (idx === 0 ? 34 : -38), shardY, 6, 8);

      // Floating buoy marker
      ctx.fillStyle = '#ff765c';
      ctx.beginPath();
      ctx.arc(z.x + (idx === 0 ? z.width - 14 : 14), waterY + 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff3ed';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Zone label
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb59c';
      ctx.fillText(z.label, bx, waterY - 120);
      ctx.restore();
    });
  }

  function drawArrowWaterChannels() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const cx = w * 0.5;

    const channels = [
      { startX: 255, startY: 165, endX: cx - 108, endY: 295, color: '#5ed7f2' },
      { startX: w - 255, startY: 165, endX: cx + 108, endY: 295, color: '#68f0c6' },
    ];

    channels.forEach((ch, idx) => {
      ctx.save();
      // Channel trough border
      ctx.strokeStyle = 'rgba(139, 217, 242, 0.38)';
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ch.startX, ch.startY);
      ctx.lineTo(ch.endX, ch.endY);
      ctx.stroke();

      // Inner flowing water
      ctx.strokeStyle = idx === 0 ? '#1b6d96' : '#186b73';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(ch.startX, ch.startY);
      ctx.lineTo(ch.endX, ch.endY);
      ctx.stroke();

      // Animated directional arrows along channel
      const dx = ch.endX - ch.startX;
      const dy = ch.endY - ch.startY;
      const angle = Math.atan2(dy, dx);
      const count = 4;
      const speed = 0.35 + state.unit.siphon.flowFactor * 0.85;

      for (let i = 0; i < count; i++) {
        const t = ((state.elapsed * speed + i / count) % 1);
        const ax = ch.startX + dx * t;
        const ay = ch.startY + dy * t;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, -7);
        ctx.lineTo(5, 0);
        ctx.lineTo(-7, 7);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });

    // Telegraph / active calving iceberg blocking the targeted channel
    const hz = state.hazard;
    if (hz.phase === 'WARNING' || hz.phase === 'ACTIVE' || hz.slide > 0.02) {
      const chIdx = hz.channel === 'A' ? 0 : 1;
      const ch = channels[chIdx];
      const mx = (ch.startX + ch.endX) * 0.5;
      const my = (ch.startY + ch.endY) * 0.5;
      const pulse = 0.65 + Math.sin(state.elapsed * 8) * 0.35;

      ctx.save();
      if (hz.phase === 'WARNING') {
        ctx.strokeStyle = `rgba(255, 146, 102, ${pulse})`;
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(mx - 42, my - 30, 84, 60);
        ctx.setLineDash([]);
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb59c';
        ctx.fillText(`ICEBERG IN ${Math.max(0, hz.timer).toFixed(1)}s`, mx, my - 38);
      }

      if (hz.slide > 0.02) {
        ctx.translate(mx, my - (1 - hz.slide) * 55);
        ctx.fillStyle = '#e8f8ff';
        ctx.strokeStyle = '#ff765c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-36, 16);
        ctx.lineTo(-26, -18);
        ctx.lineTo(4, -26);
        ctx.lineTo(32, -8);
        ctx.lineTo(38, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff765c';
        ctx.fillText(
          `BLOCKED (${Math.max(0, Math.ceil(hz.timer))}s)`,
          0,
          30
        );
      }
      ctx.restore();
    }
  }

  function drawSluiceGates() {
    const w = LOGICAL_WIDTH;
    const cx = w * 0.5;
    const gates = [
      { id: 'GATE_A', x: cx - 178, y: 242, label: 'GATE A', open: state.unit.gates.aOpen, anim: state.gateAAnim },
      { id: 'GATE_B', x: cx + 178, y: 242, label: 'GATE B', open: state.unit.gates.bOpen, anim: state.gateBAnim },
    ];

    gates.forEach((g) => {
      const isSelected = state.selectedControl === g.id;
      ctx.save();
      ctx.translate(g.x, g.y);

      // Visible selection ring
      if (isSelected) {
        ctx.strokeStyle = '#79f0d8';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(-33, -37, 66, 74);
        ctx.setLineDash([]);
      }

      // Slate stone frame
      ctx.fillStyle = '#25394a';
      ctx.strokeStyle = isSelected ? '#79f0d8' : '#9ac6db';
      ctx.lineWidth = 2;
      ctx.fillRect(-26, -30, 52, 60);
      ctx.strokeRect(-26, -30, 52, 60);

      // Sliding brass gate shutter (smoothly animated by g.anim)
      const lift = g.anim * 26;
      ctx.fillStyle = g.open ? '#c89b44' : '#7a5926';
      ctx.fillRect(-20, -24 + (26 - lift) * 0.4, 40, 26);
      ctx.strokeStyle = '#f5d48a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-20, -24 + (26 - lift) * 0.4, 40, 26);

      // Status dot
      ctx.fillStyle = g.open ? '#79f0d8' : '#ff8e72';
      ctx.beginPath();
      ctx.arc(0, 18, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected ? '#79f0d8' : '#e8f8ff';
      ctx.fillText(g.open ? `${g.label} (OPEN)` : `${g.label} (SHUT)`, 0, -42);
      ctx.restore();
    });
  }

  function drawMatchingVessels() {
    const w = LOGICAL_WIDTH;
    const vessels = [
      { x: 255, y: 455, label: 'VESSEL I', color: '#5ed7f2', level: Math.min(0.95, Math.max(0.1, state.unit.currentLevel * 0.92)) },
      { x: w - 255, y: 455, label: 'VESSEL II', color: '#e4b85e', level: Math.min(0.95, Math.max(0.1, (state.unit.calibration.targetMin + state.unit.calibration.targetMax) * 0.5)) },
    ];

    vessels.forEach((v) => {
      const vw = 96;
      const vh = 128;
      const vx = v.x - vw * 0.5;
      const vy = v.y - vh * 0.5;

      ctx.save();
      // Vessel pedestal
      ctx.fillStyle = '#1b3144';
      ctx.fillRect(vx - 10, vy + vh - 2, vw + 20, 14);

      // Liquid inside
      ctx.beginPath();
      ctx.roundRect(vx + 6, vy + 6, vw - 12, vh - 12, 10);
      ctx.save();
      ctx.clip();
      const fillH = vh * v.level;
      ctx.fillStyle = v.color;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(vx, vy + vh - fillH, vw, fillH);
      ctx.globalAlpha = 1;
      ctx.restore();

      // Vessel glass frame
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(vx, vy, vw, vh, 12);
      ctx.stroke();

      // Brass rim
      ctx.fillStyle = '#c89b44';
      ctx.fillRect(vx - 4, vy - 5, vw + 8, 8);

      // Label
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#eef8fc';
      ctx.fillText(v.label, v.x, vy + vh + 30);
      ctx.restore();
    });
  }

  function drawGlacierFloesAndRig() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const waterY = h * 0.78;

    // Background drifting glacier floes on water line
    const floes = [
      { x: 390 + state.floeDrift * 0.8, y: waterY + 26, scale: 0.78 },
      { x: 890 - state.floeDrift * 0.65, y: waterY + 32, scale: 0.85 },
      { x: 640 + state.floeDrift * 0.35, y: waterY + 62, scale: 1.05 },
    ];
    floes.forEach((f) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale, f.scale);
      ctx.fillStyle = '#3b8fb3';
      ctx.beginPath();
      ctx.moveTo(-78, 0);
      ctx.lineTo(78, 0);
      ctx.lineTo(62, 18);
      ctx.lineTo(-64, 16);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#d9f3ff';
      ctx.beginPath();
      ctx.moveTo(-74, 0);
      ctx.lineTo(-50, -16);
      ctx.lineTo(28, -14);
      ctx.lineTo(76, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Timber & brass clepsydra support rig behind main vessel
    const cx = w * 0.5;
    ctx.save();
    ctx.strokeStyle = '#6f5532';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - 172, h * 0.78);
    ctx.lineTo(cx - 142, h * 0.25);
    ctx.moveTo(cx + 172, h * 0.78);
    ctx.lineTo(cx + 142, h * 0.25);
    ctx.moveTo(cx - 156, h * 0.39);
    ctx.lineTo(cx + 156, h * 0.39);
    ctx.stroke();

    // Water-drip siphon pipes from side channels to main vessel
    ctx.strokeStyle = '#c89b44';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 115, 295);
    ctx.quadraticCurveTo(cx - 75, 295, cx - 64, 326);
    ctx.moveTo(cx + 115, 295);
    ctx.quadraticCurveTo(cx + 75, 295, cx + 64, 326);
    ctx.stroke();
    ctx.restore();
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
    const flow = state.unit.siphon.flowFactor;
    ctx.fillStyle = '#c89b44';
    ctx.fillRect(-16, 18, 32, 16);
    ctx.fillStyle = '#f0cb7a';
    ctx.fillRect(-24 * (0.4 + flow * 0.6), 28, 48 * (0.4 + flow * 0.6), 8);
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

    // Vessel water fill (read-only from unit model)
    const level = state.unit.currentLevel;
    const cal = state.unit.calibration;
    const fillH = vh * level;
    const fillY = vy + vh - fillH;
    const inTarget = state.unit.isInTargetBand();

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
    const bandTop = vy + vh - vh * cal.targetMax;
    const bandH = vh * (cal.targetMax - cal.targetMin);
    const targetY = vy + vh - vh * cal.targetLevel;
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

    // Solid centerline for exact target vessel level
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vx + 6, targetY);
    ctx.lineTo(vx + vw - 6, targetY);
    ctx.stroke();
    ctx.restore();

    // External side labels for Target Level & Current Fill Level
    ctx.save();
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e4b85e';
    ctx.fillText(
      `TARGET ${Math.round(cal.targetLevel * 100)}% ±${Math.round(cal.tolerance * 100)}%`,
      vx + vw + 14,
      targetY + 4
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = inTarget ? '#79f0d8' : '#7ce5ff';
    ctx.fillText(`FILL ${Math.round(level * 100)}%`, vx - 14, fillY + 4);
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

    // Visible selection highlight around central valve when selected
    if (state.selectedControl === 'VALVE') {
      ctx.save();
      ctx.strokeStyle = '#79f0d8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(vx - 12, vy - 12, vw + 24, vh + 24);
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Status label & exact simulation meter readout beneath vessel
    const pulsing = state.unit.siphon.pulseTimer > 0;
    const storedRounded = state.unit.storedWater.toFixed(1);
    const capRounded = state.unit.vesselCapacity.toFixed(0);
    const pctRounded = Math.round(level * 100);
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const statusText =
      state.feedbackTimer > 0
        ? state.feedbackText
        : pulsing
        ? 'Siphon Pulse Active…'
        : inTarget
        ? 'Flow Balanced — Within Target Range!'
        : 'Adjust Valve / Gates to Match Target Band';
    ctx.fillStyle =
      state.feedbackTimer > 0
        ? state.feedbackColor
        : pulsing
        ? '#7ce5ff'
        : inTarget
        ? '#79f0d8'
        : '#e4b85e';
    ctx.fillText(statusText, cx, vy + vh + 26);
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#d9f3ff';
    ctx.fillText(
      `Meter: ${storedRounded} / ${capRounded} u (${pctRounded}%)`,
      cx,
      vy + vh + 46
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

  function drawTutorialPrompt() {
    if (state.mode !== STATES.PLAYING || state.level !== 1 || state.tutStep >= 4) return;
    const cx = LOGICAL_WIDTH * 0.5;
    const steps = [
      {
        text: 'Step 1/4 · Alignment: Keep the water level inside the glowing brass band.',
        hx: cx,
        hy: 438,
        hw: 276,
        hh: 280,
      },
      {
        text: 'Step 2/4 · Drip Rate: Press ↑ / ↓ (or drag) to adjust siphon flow.',
        hx: cx,
        hy: 185,
        hw: 240,
        hh: 90,
      },
      {
        text: 'Step 3/4 · Read Meter: Compare FILL % against TARGET % beside the vessel.',
        hx: cx,
        hy: 604,
        hw: 270,
        hh: 56,
      },
      {
        text: 'Step 4/4 · Gate Timing: Press A (or click Gate A) when FILL matches TARGET!',
        hx: cx - 178,
        hy: 242,
        hw: 96,
        hh: 100,
      },
    ];
    const current = steps[state.tutStep];
    if (!current) return;

    const pulse = 0.65 + Math.sin(state.elapsed * 5) * 0.3;
    ctx.save();
    // Pulsing spotlight box on active mechanic
    ctx.strokeStyle = `rgba(121, 240, 216, ${pulse})`;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(
      current.hx - current.hw * 0.5,
      current.hy - current.hh * 0.5,
      current.hw,
      current.hh
    );
    ctx.setLineDash([]);

    // Compact instruction banner near top of canvas
    const bw = 620;
    const bh = 36;
    const bx = cx - bw * 0.5;
    const by = 22;
    ctx.fillStyle = 'rgba(7, 20, 33, 0.9)';
    ctx.strokeStyle = '#79f0d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef8fc';
    ctx.fillText(current.text, cx, by + 23);
    ctx.restore();
  }

  function drawDualLaneLevel2() {
    const w = LOGICAL_WIDTH;
    const h = LOGICAL_HEIGHT;
    const bothMatched =
      state.laneUnits[0].isInTargetBand() && state.laneUnits[1].isInTargetBand();

    // Clear simultaneous target success-rule banner
    ctx.save();
    ctx.fillStyle = 'rgba(7, 20, 33, 0.9)';
    ctx.strokeStyle = bothMatched ? '#79f0d8' : '#e4b85e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 310, 18, 620, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = bothMatched ? '#79f0d8' : '#eef8fc';
    ctx.fillText(
      bothMatched
        ? 'BOTH LANES MATCHED — Open Gates A & B for Simultaneous Bonus!'
        : 'Rule: Match BOTH West & East targets simultaneously to open both gates.',
      w * 0.5,
      39
    );
    ctx.restore();

    const lanes = [
      { x: w * 0.3, unit: state.laneUnits[0], hz: state.laneHazards[0], title: 'WEST LANE · RIG A' },
      { x: w * 0.7, unit: state.laneUnits[1], hz: state.laneHazards[1], title: 'EAST LANE · RIG B' },
    ];

    lanes.forEach((lane) => {
      const vw = 180;
      const vh = 230;
      const vx = lane.x - vw * 0.5;
      const vy = h * 0.36;
      const u = lane.unit;
      const cal = u.calibration;
      const level = u.currentLevel;
      const inTarget = u.isInTargetBand();

      ctx.save();
      // Narrow fjord lane corridor backdrop
      ctx.fillStyle = 'rgba(13, 47, 74, 0.42)';
      ctx.strokeStyle = 'rgba(139, 217, 242, 0.28)';
      ctx.lineWidth = 2;
      ctx.fillRect(lane.x - 145, 70, 290, h - 120);
      ctx.strokeRect(lane.x - 145, 70, 290, h - 120);

      // Lane title
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d9f3ff';
      ctx.fillText(lane.title, lane.x, 102);

      // Hazard warning / active slab per lane
      if (lane.hz.phase === 'WARNING') {
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#ffb59c';
        ctx.fillText(`ICEBERG IN ${Math.max(0, lane.hz.timer).toFixed(1)}s`, lane.x, 134);
      } else if (lane.hz.phase === 'ACTIVE') {
        ctx.fillStyle = 'rgba(255, 118, 92, 0.25)';
        ctx.fillRect(lane.x - 135, 116, 270, 28);
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#ff765c';
        ctx.fillText(`LANE BLOCKED (${Math.max(0, Math.ceil(lane.hz.timer))}s)`, lane.x, 135);
      } else {
        ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#79f0d8';
        ctx.fillText(`DRIP ${u.dripRate} u/s · CLEAR`, lane.x, 134);
      }

      // Vessel fill
      ctx.beginPath();
      ctx.roundRect(vx + 6, vy + 6, vw - 12, vh - 12, 12);
      ctx.save();
      ctx.clip();
      const fillH = vh * level;
      ctx.fillStyle = inTarget ? '#79f0d8' : '#5ed7f2';
      ctx.globalAlpha = 0.78;
      ctx.fillRect(vx, vy + vh - fillH, vw, fillH);
      ctx.globalAlpha = 1;

      const bandTop = vy + vh - vh * cal.targetMax;
      const bandH = vh * (cal.targetMax - cal.targetMin);
      ctx.fillStyle = inTarget ? 'rgba(121, 240, 216, 0.25)' : 'rgba(228, 184, 94, 0.25)';
      ctx.fillRect(vx, bandTop, vw, bandH);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      const ty = vy + vh - vh * cal.targetLevel;
      ctx.beginPath();
      ctx.moveTo(vx, ty);
      ctx.lineTo(vx + vw, ty);
      ctx.stroke();
      ctx.restore();

      // Vessel frame
      ctx.strokeStyle = inTarget ? '#79f0d8' : '#d9f3ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(vx, vy, vw, vh, 14);
      ctx.stroke();

      // Per-lane meter & target readout
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#eef8fc';
      ctx.fillText(
        `Meter: ${u.storedWater.toFixed(0)}/${u.vesselCapacity} (${Math.round(level * 100)}%)`,
        lane.x,
        vy + vh + 28
      );
      ctx.fillStyle = '#e4b85e';
      ctx.fillText(
        `Target: ${Math.round(cal.targetLevel * 100)}% ±${Math.round(cal.tolerance * 100)}%`,
        lane.x,
        vy + vh + 48
      );
      ctx.restore();
    });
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
    if (state.level === 2) {
      drawDualLaneLevel2();
    } else {
      drawCalvingZones();
      drawArrowWaterChannels();
      drawSluiceGates();
      drawGlacierFloesAndRig();
      drawMatchingVessels();
      drawIceFloeAndClepsydra();
      drawTutorialPrompt();
    }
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

  // Event listeners (guarded against duplicate registration)
  function bindEvents() {
    if (state.listenersBound) return;
    state.listenersBound = true;

    window.addEventListener('resize', resizeCanvas);
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      const resizeObserver = new ResizeObserver(() => resizeCanvas());
      resizeObserver.observe(canvas.parentElement);
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (state.mode === STATES.TUTORIAL) {
          setMode(state.returnModeFromTutorial);
        } else if (state.mode === STATES.PLAYING) {
          pauseGame();
        } else if (state.mode === STATES.PAUSED) {
          resumeGame();
        }
        return;
      }

      if (isInputLocked()) return;

      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        state.keys.up = true;
        state.selectedControl = 'VALVE';
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        state.keys.down = true;
        state.selectedControl = 'VALVE';
      } else if (e.code === 'Tab') {
        e.preventDefault();
        cycleSelection();
      } else if (e.code === 'KeyA' || e.code === 'KeyQ') {
        toggleGate('A');
      } else if (e.code === 'KeyD' || e.code === 'KeyE') {
        toggleGate('B');
      } else if (e.code === 'Space') {
        e.preventDefault();
        pulseDroplets();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') state.keys.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') state.keys.down = false;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (isInputLocked()) return;
      const rect = canvas.getBoundingClientRect();
      const lx = (e.clientX - rect.left - state.offsetX) / Math.max(0.0001, state.scale);
      const ly = (e.clientY - rect.top - state.offsetY) / Math.max(0.0001, state.scale);
      const cx = LOGICAL_WIDTH * 0.5;

      // Click hit-testing for Gate A & Gate B
      if (Math.abs(lx - (cx - 178)) <= 40 && Math.abs(ly - 242) <= 42) {
        toggleGate('A');
        return;
      }
      if (Math.abs(lx - (cx + 178)) <= 40 && Math.abs(ly - 242) <= 42) {
        toggleGate('B');
        return;
      }

      // Otherwise select and adjust central valve/siphon flow
      state.selectedControl = 'VALVE';
      state.dragging = true;
      setValveFromPointer(e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      if (!state.dragging || isInputLocked()) return;
      setValveFromPointer(e.clientY);
    });

    window.addEventListener('pointerup', () => {
      state.dragging = false;
    });

    btnStart.addEventListener('click', startGame);
    btnLevelSelect.addEventListener('click', () => setMode(STATES.LEVEL_SELECT));
    btnTutorial.addEventListener('click', openTutorial);
    btnHelp.addEventListener('click', openTutorial);
    btnContinueTutorial.addEventListener('click', continueFromTutorial);
    btnPause.addEventListener('click', () => {
      if (state.mode === STATES.PLAYING) pauseGame();
      else if (state.mode === STATES.PAUSED) resumeGame();
    });
    btnResume.addEventListener('click', resumeGame);
    btnNextLevel.addEventListener('click', () => startLevel(state.level + 1, true));

    restartButtons.forEach((btn) => {
      if (btn) btn.addEventListener('click', restartLevel);
    });

    mainMenuButtons.forEach((btn) => {
      if (btn) btn.addEventListener('click', goToMainMenu);
    });

    levelButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.dataset.level) || 1;
        startLevel(chosen, false);
      });
    });

    btnSound.addEventListener('click', () => {
      state.soundOn = !state.soundOn;
      btnSound.textContent = state.soundOn ? '🔊' : '🔇';
    });
  }

  // Boot
  initSnow();
  resizeCanvas();
  bindEvents();
  setMode(STATES.TITLE);
  startLoop();
})();
