import './style.css';
import {
  CARS,
  CAR_CLASSES,
  PAINT_PALETTE,
  MAX_UPGRADE_LEVEL,
  getCarById,
  getEffectiveStats,
  getCarRank,
  getUpgradeCost,
} from './data/cars.js';
import { HIGHWAYS, getHighwayById } from './data/highways.js';
import { saveState } from './state/saveState.js';
import { soundEngine } from './audio/SoundEngine.js';
import { GarageScene } from './game/GarageScene.js';
import { ControlsManager } from './game/ControlsManager.js';
import { RaceManager } from './game/RaceManager.js';

// ==================== SCREENS & MODALS ====================
const menuScreen = document.getElementById('menu-screen');
const garageScreen = document.getElementById('garage-screen');
const raceScreen = document.getElementById('race-screen');
const highwayModal = document.getElementById('highway-modal');
const pauseModal = document.getElementById('pause-modal');
const resultsModal = document.getElementById('results-modal');

// ==================== GARAGE DOM ====================
const inspClassEl = document.getElementById('insp-class');
const inspRankEl = document.getElementById('insp-rank');
const inspNameEl = document.getElementById('insp-name');
const inspTaglineEl = document.getElementById('insp-tagline');
const upgradeListEl = document.getElementById('upgrade-list');
const paintSwatchesEl = document.getElementById('paint-swatches');
const btnPrimaryAction = document.getElementById('btn-primary-action');
const carCarouselEl = document.getElementById('car-carousel');
const classTabsEl = document.getElementById('class-tabs');

// ==================== HUD DOM ====================
const heatBorderFx = document.getElementById('heat-border-fx');
const heatMeterEl = document.getElementById('heat-meter');
const heatStarsEl = document.getElementById('heat-stars');
const heatSubBar = document.getElementById('heat-sub-bar');
const heatSubLabel = document.getElementById('heat-sub-label');
const heatSubFill = document.getElementById('heat-sub-fill');

const hudComboEl = document.getElementById('hud-combo');
const hudDistEl = document.getElementById('hud-dist');
const hudScoreEl = document.getElementById('hud-score');
const hudProgressFill = document.getElementById('hud-progress-fill');
const hudTimerEl = document.getElementById('hud-timer');
const hudSpeedEl = document.getElementById('hud-speed');
const hudGearEl = document.getElementById('hud-gear');
const hudCarNameEl = document.getElementById('hud-car-name');
const hudRpmFill = document.getElementById('hud-rpm-fill');
const hudStuntCrEl = document.getElementById('hud-stunt-cr');
const hudFeedEl = document.getElementById('hud-feed');
const hudBannerEl = document.getElementById('hud-banner');

const pillToll = document.getElementById('pill-toll');
const pillTunnel = document.getElementById('pill-tunnel');
const pillDrift = document.getElementById('pill-drift');
const pillWrongWay = document.getElementById('pill-wrongway');
const hudTotalCrEl = document.getElementById('hud-total-cr');
const btnTransMode = document.getElementById('btn-trans-mode');
const btnGearUp = document.getElementById('btn-gear-up');
const btnGearDown = document.getElementById('btn-gear-down');

const nitroStageLabel = document.getElementById('nitro-stage-label');
const nitroHint = document.getElementById('nitro-hint');
const nitroBarShell = document.getElementById('nitro-bar-shell');
const nitroBarFill = document.getElementById('nitro-bar-fill');

const carFeaturesPanel = document.getElementById('car-features-panel');
const hudBtnSunroof = document.getElementById('hud-btn-sunroof');
const featSunroofVal = document.getElementById('feat-sunroof-val');
const featLightsVal = document.getElementById('feat-lights-val');
const featHazardsVal = document.getElementById('feat-hazards-val');

// ==================== STATE ====================
let activeClassFilter = 'ALL';
let inspectedCarId = saveState.state.selectedCarId;
let bannerTimeout = null;
let featuresExpanded = window.innerWidth > 920;
let highwayOpenedFromPause = false;
let activeSessionHighwayId = null;

// ==================== CORE CONTROLLERS ====================
const garageScene = new GarageScene(document.getElementById('garage-canvas'));

let raceManager = null;

const controlsManager = new ControlsManager({
  saveState,
  onNitroTap: () => raceManager?.handleNitroTap(),
  onDriftDoubleTap: (steer) => raceManager?.handleDriftDoubleTap(steer),
  onCameraCycle: () => raceManager?.cycleCamera(),
  onPause: () => raceManager?.togglePause(),
  onSunroofToggle: () => raceManager?.toggleSunroof(),
  onHorn: () => raceManager?.triggerHorn(),
  onLightsCycle: () => raceManager?.cycleHeadlights(),
  onShiftUp: () => raceManager?.shiftGear(1),
  onShiftDown: () => raceManager?.shiftGear(-1),
});

controlsManager.mountDOM({
  arrowsZone: document.getElementById('ctrl-arrows-zone'),
  wheelZone: document.getElementById('ctrl-wheel-zone'),
  tiltZone: document.getElementById('ctrl-tilt-zone'),
  btnLeft: document.getElementById('btn-touch-left'),
  btnRight: document.getElementById('btn-touch-right'),
  btnGas: document.getElementById('btn-touch-gas'),
  btnDrift: document.getElementById('btn-touch-drift'),
  btnNitro: document.getElementById('btn-touch-nitro'),
  wheelWrap: document.getElementById('wheel-wrap'),
  wheelGraphic: document.getElementById('wheel-graphic'),
  btnEnableTilt: document.getElementById('btn-enable-tilt'),
  tiltBarIndicator: document.getElementById('tilt-bar-indicator'),
  tiltFallbackSlider: document.getElementById('tilt-fallback-slider'),
});

raceManager = new RaceManager({
  canvas: document.getElementById('race-canvas'),
  speedLinesCanvas: document.getElementById('speedlines-canvas'),
  minimapCanvas: document.getElementById('minimap-canvas'),
  soundEngine,
  saveState,
  controlsManager,
  uiCallbacks: {
    onHudUpdate: updateHud,
    onBanner: showBanner,
    onFeed: pushFeedItem,
    onFeaturesSync: syncFeaturesUI,
    onPauseChange: (paused) => {
      pauseModal.classList.toggle('hidden', !paused);
    },
    onFinish: showResults,
  },
});

// ==================== UI SYNC HELPERS ====================
function syncFeaturesUI(f) {
  if (!f) return;
  const sunTxt = f.sunroofOpen ? 'OPEN' : 'CLOSED';
  const lightNames = ['OFF', 'DRL', 'LOW', 'HIGH'];
  const hazNames = { off: 'OFF', hazard: 'HAZARD', left: 'LEFT', right: 'RIGHT' };

  hudBtnSunroof.textContent = `SUNROOF: ${sunTxt}`;
  featSunroofVal.textContent = sunTxt;
  featLightsVal.textContent = lightNames[f.headlightMode] || 'LOW';
  featHazardsVal.textContent = hazNames[f.hazardMode] || 'OFF';
}

function syncAllUI() {
  const s = saveState.state.settings;
  const creditsText = saveState.getCredits().toLocaleString();
  for (const el of document.querySelectorAll('.credits-val')) el.textContent = creditsText;
  for (const el of document.querySelectorAll('.lbl-daynight')) el.textContent = s.isNight ? 'NIGHT MODE' : 'DAY MODE';
  for (const el of document.querySelectorAll('.lbl-autoaccel')) el.textContent = s.autoAccel ? 'ON' : 'OFF';
  for (const el of document.querySelectorAll('.lbl-mute')) el.textContent = s.muted ? 'MUTED' : 'ON';
  document.getElementById('lbl-traffic').textContent = s.trafficEnabled ? 'ON' : 'OFF';
  for (const el of document.querySelectorAll('.lbl-traffic-sync')) {
    el.textContent = s.trafficEnabled ? 'ON' : 'OFF';
  }
  document.getElementById('lbl-garage-sunroof').textContent = garageScene.sunroofOpen ? 'OPEN' : 'CLOSED';
  const gLightNames = ['OFF', 'DRL', 'LOW', 'HIGH'];
  const gHazNames = { off: 'OFF', hazard: 'HAZARD', left: 'LEFT', right: 'RIGHT' };
  document.getElementById('lbl-garage-lights').textContent = gLightNames[garageScene.headlightMode] || 'LOW';
  document.getElementById('lbl-garage-hazards').textContent = gHazNames[garageScene.hazardMode] || 'OFF';

  const ctrlLabels = { arrows: 'ARROWS', wheel: 'WHEEL', tilt: 'TILT' };
  const ctrlName = ctrlLabels[s.controlMode] || 'ARROWS';
  document.getElementById('hud-btn-ctrl').textContent = `CTRL: ${ctrlName}`;
  document.getElementById('hud-btn-autoaccel').textContent = s.autoAccel ? 'AUTO: ON' : 'AUTO: OFF';
  document.getElementById('tilt-sens-slider').value = String(s.tiltSensitivity || 1.35);

  const vol = typeof s.soundVolume === 'number' ? s.soundVolume : 0.85;
  document.getElementById('pause-volume-slider').value = String(vol);
  document.getElementById('lbl-volume-pct').textContent = `${Math.round(vol * 100)}%`;
  soundEngine.setVolume(vol);

  for (const btn of document.querySelectorAll('#pause-ctrl-pills .ctrl-pill')) {
    btn.classList.toggle('active', btn.dataset.ctrl === s.controlMode);
  }

  soundEngine.setMuted(raceManager.running && raceManager.paused ? true : s.muted);
  garageScene.setDayNight(s.isNight);
  raceManager.setDayNight(s.isNight);
  controlsManager.syncModeVisibility();

  renderMainMenu();
  renderHighwayModal();
  renderCarCarousel();
  renderInspector();
}

function renderMainMenu() {
  const s = saveState.state.settings;
  const car = getCarById(saveState.state.selectedCarId);
  const rank = getCarRank(car, saveState.getUpgrades(car.id));
  const cls = CAR_CLASSES[car.carClass];

  document.getElementById('menu-car-name').textContent = car.name;
  document.getElementById('menu-car-sub').textContent = `${cls.label} • RANK ${rank}`;

  const hw = getHighwayById(s.highwayId);
  document.getElementById('menu-hw-name').textContent = hw.name;
  document.getElementById('menu-hw-meta').textContent = `${hw.region.split('•')[0].trim()} • TRAFFIC ${s.trafficEnabled ? 'ON' : 'OFF'} • ${s.isNight ? 'NIGHT' : 'DAY'}`;

  for (const btn of document.querySelectorAll('#menu-ctrl-pills .ctrl-pill')) {
    btn.classList.toggle('active', btn.dataset.ctrl === s.controlMode);
  }
}

function renderHighwayModal() {
  const s = saveState.state.settings;
  const wrap = document.getElementById('highway-cards');
  wrap.innerHTML = '';
  for (const hw of HIGHWAYS) {
    const card = document.createElement('div');
    card.className = `hw-card ${hw.id === s.highwayId ? 'selected' : ''}`;
    card.innerHTML = `
      <span class="hw-region" style="color:${hw.accentColor}">${hw.region}</span>
      <div class="hw-title">${hw.name}</div>
      <div class="hw-badge">${hw.badge}</div>
      <p class="hw-desc">${hw.description}</p>
    `;
    card.addEventListener('click', () => {
      soundEngine.playUiClick();
      saveState.updateSettings({ highwayId: hw.id, isNight: hw.defaultNight });
      syncAllUI();
    });
    wrap.appendChild(card);
  }
}

function renderCarCarousel() {
  const filtered = activeClassFilter === 'ALL'
    ? CARS
    : CARS.filter((c) => c.carClass === activeClassFilter);

  carCarouselEl.innerHTML = '';
  for (const car of filtered) {
    const unlocked = saveState.isUnlocked(car.id);
    const cls = CAR_CLASSES[car.carClass];
    const rank = getCarRank(car, saveState.getUpgrades(car.id));

    const card = document.createElement('div');
    card.className = `car-card ${car.id === inspectedCarId ? 'selected' : ''}`;
    card.innerHTML = `
      <div class="car-card-top">
        <span style="color:${cls.color}">${cls.label}</span>
        <span>RANK ${rank}</span>
      </div>
      <div class="car-card-name">${car.shortName}</div>
      <div class="car-card-foot">
        <span class="${unlocked ? 'owned' : 'price'}">
          ${unlocked ? (saveState.state.selectedCarId === car.id ? '● EQUIPPED' : 'OWNED') : `${car.price.toLocaleString()} CR`}
        </span>
        <span>${getEffectiveStats(car, saveState.getUpgrades(car.id)).topSpeed} KM/H</span>
      </div>
    `;
    card.addEventListener('click', () => {
      soundEngine.playUiClick();
      inspectedCarId = car.id;
      if (saveState.isUnlocked(car.id)) saveState.selectCar(car.id);
      garageScene.showCar(car, saveState.getPaint(car.id), !saveState.isUnlocked(car.id));
      syncAllUI();
    });
    carCarouselEl.appendChild(card);
  }
}

function renderInspector() {
  const car = getCarById(inspectedCarId);
  const unlocked = saveState.isUnlocked(car.id);
  const upgrades = saveState.getUpgrades(car.id);
  const stats = getEffectiveStats(car, upgrades);
  const rank = getCarRank(car, upgrades);
  const cls = CAR_CLASSES[car.carClass];

  inspClassEl.textContent = `${cls.label} • ${cls.name.toUpperCase()}`;
  inspClassEl.style.color = cls.color;
  inspClassEl.style.background = cls.badgeBg;
  inspRankEl.textContent = rank;
  inspNameEl.textContent = car.name;
  inspTaglineEl.textContent = car.tagline;

  const statDefs = [
    { key: 'topSpeed', label: 'TOP SPEED', valueText: `${stats.topSpeed} KM/H`, maxRef: 465 },
    { key: 'acceleration', label: 'ACCELERATION', valueText: `${stats.acceleration} / 100`, maxRef: 100 },
    { key: 'handling', label: 'HANDLING', valueText: `${stats.handling} / 100`, maxRef: 100 },
    { key: 'nitro', label: 'NITRO', valueText: `${stats.nitro} / 100`, maxRef: 100 },
  ];

  upgradeListEl.innerHTML = '';
  for (const sd of statDefs) {
    const lvl = upgrades[sd.key] || 0;
    const cost = getUpgradeCost(car, lvl);
    const barPct = Math.min(100, (stats[sd.key] / sd.maxRef) * 100);
    const canAfford = cost !== null && saveState.getCredits() >= cost;

    let pipsHtml = '';
    for (let p = 1; p <= MAX_UPGRADE_LEVEL; p++) {
      pipsHtml += `<span class="pip ${p <= lvl ? 'filled' : ''}"></span>`;
    }

    const row = document.createElement('div');
    row.className = 'upgrade-row';
    row.innerHTML = `
      <div class="upg-top"><span>${sd.label}</span><span class="upg-val">${sd.valueText}</span></div>
      <div class="upg-bar-wrap"><div class="upg-bar-fill" style="width:${barPct}%"></div></div>
      <div class="upg-bottom">
        <div class="upg-pips">${pipsHtml}</div>
        <button class="upg-btn" ${!unlocked || cost === null || !canAfford ? 'disabled' : ''}>
          ${cost === null ? 'MAXED' : `+ UPGRADE (${cost.toLocaleString()} CR)`}
        </button>
      </div>
    `;
    row.querySelector('.upg-btn').addEventListener('click', () => {
      const res = saveState.upgradeStat(car.id, sd.key);
      if (res.ok) {
        soundEngine.playPickup(true);
        syncAllUI();
      }
    });
    upgradeListEl.appendChild(row);
  }

  const activePaint = saveState.getPaint(car.id);
  paintSwatchesEl.innerHTML = '';
  for (const swatch of PAINT_PALETTE) {
    const el = document.createElement('button');
    el.className = `swatch ${activePaint.toLowerCase() === swatch.hex.toLowerCase() ? 'selected' : ''}`;
    el.style.background = swatch.hex;
    el.title = swatch.name;
    el.addEventListener('click', () => {
      soundEngine.playUiClick();
      saveState.setPaint(car.id, swatch.hex);
      garageScene.setPaintColor(swatch.hex);
      syncAllUI();
    });
    paintSwatchesEl.appendChild(el);
  }

  if (unlocked) {
    btnPrimaryAction.textContent = 'SELECT & DRIVE';
    btnPrimaryAction.classList.remove('buy-mode');
    btnPrimaryAction.disabled = false;
  } else {
    const canBuy = saveState.getCredits() >= car.price;
    btnPrimaryAction.textContent = canBuy
      ? `UNLOCK FOR ${car.price.toLocaleString()} CR`
      : `LOCKED (${car.price.toLocaleString()} CR)`;
    btnPrimaryAction.classList.add('buy-mode');
    btnPrimaryAction.disabled = !canBuy;
  }
}

// ==================== NAVIGATION & EVENTS ====================
function showScreen(screenName) {
  menuScreen.classList.toggle('active', screenName === 'menu');
  garageScreen.classList.toggle('active', screenName === 'garage');
  raceScreen.classList.toggle('active', screenName === 'race');

  if (screenName === 'race') {
    garageScene.stop();
  } else {
    const car = getCarById(inspectedCarId);
    garageScene.showCar(car, saveState.getPaint(car.id), !saveState.isUnlocked(car.id));
    garageScene.start();
  }
}

document.querySelectorAll('#menu-ctrl-pills .ctrl-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    soundEngine.playUiClick();
    saveState.updateSettings({ controlMode: btn.dataset.ctrl });
    if (btn.dataset.ctrl === 'tilt') controlsManager.requestTiltPermission();
    syncAllUI();
  });
});

document.getElementById('btn-open-highway').addEventListener('click', () => {
  soundEngine.playUiClick();
  highwayOpenedFromPause = false;
  highwayModal.classList.remove('hidden');
});
document.getElementById('btn-close-highway').addEventListener('click', () => {
  soundEngine.playUiClick();
  highwayModal.classList.add('hidden');
  if (highwayOpenedFromPause) {
    highwayOpenedFromPause = false;
    if (saveState.state.settings.highwayId !== activeSessionHighwayId) {
      startPlaySession();
    }
  }
});

document.getElementById('btn-open-garage').addEventListener('click', () => {
  soundEngine.playUiClick();
  inspectedCarId = saveState.state.selectedCarId;
  showScreen('garage');
  syncAllUI();
});
document.getElementById('btn-garage-back').addEventListener('click', () => {
  soundEngine.playUiClick();
  inspectedCarId = saveState.state.selectedCarId;
  showScreen('menu');
  syncAllUI();
});

document.getElementById('btn-garage-sunroof').addEventListener('click', () => {
  const next = !garageScene.sunroofOpen;
  garageScene.setSunroofOpen(next);
  soundEngine.playSunroofMotor(next);
  syncAllUI();
});
document.getElementById('btn-garage-lights').addEventListener('click', () => {
  soundEngine.playUiClick();
  garageScene.setHeadlightMode((garageScene.headlightMode + 1) % 4);
  syncAllUI();
});
document.getElementById('btn-garage-hazards').addEventListener('click', () => {
  soundEngine.playUiClick();
  const order = ['off', 'hazard', 'left', 'right'];
  garageScene.setHazardMode(order[(order.indexOf(garageScene.hazardMode) + 1) % order.length]);
  syncAllUI();
});

document.getElementById('btn-menu-play').addEventListener('click', () => {
  soundEngine.init();
  startPlaySession();
});

classTabsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab-btn');
  if (!btn) return;
  soundEngine.playUiClick();
  activeClassFilter = btn.dataset.class;
  for (const t of classTabsEl.querySelectorAll('.tab-btn')) {
    t.classList.toggle('active', t === btn);
  }
  renderCarCarousel();
});

btnPrimaryAction.addEventListener('click', () => {
  soundEngine.init();
  const car = getCarById(inspectedCarId);
  if (!saveState.isUnlocked(car.id)) {
    const res = saveState.buyCar(car.id);
    if (res.ok) {
      soundEngine.playPickup(true);
      garageScene.showCar(car, saveState.getPaint(car.id), false);
      syncAllUI();
    }
    return;
  }
  saveState.selectCar(car.id);
  startPlaySession();
});

function toggleDayNight() {
  soundEngine.playUiClick();
  saveState.updateSettings({ isNight: !saveState.state.settings.isNight });
  syncAllUI();
}
function toggleAutoAccel() {
  soundEngine.playUiClick();
  saveState.updateSettings({ autoAccel: !saveState.state.settings.autoAccel });
  syncAllUI();
}
function toggleMute() {
  saveState.updateSettings({ muted: !saveState.state.settings.muted });
  syncAllUI();
}
function toggleTraffic() {
  soundEngine.playUiClick();
  const next = !saveState.state.settings.trafficEnabled;
  saveState.updateSettings({ trafficEnabled: next });
  if (raceManager.running) {
    raceManager.setTrafficEnabled(next);
  }
  syncAllUI();
}
function cycleControlMode() {
  soundEngine.playUiClick();
  const order = ['arrows', 'wheel', 'tilt'];
  const idx = order.indexOf(saveState.state.settings.controlMode || 'arrows');
  const next = order[(idx + 1) % order.length];
  saveState.updateSettings({ controlMode: next });
  if (next === 'tilt') controlsManager.requestTiltPermission();
  syncAllUI();
}

document.getElementById('menu-btn-daynight').addEventListener('click', toggleDayNight);
document.getElementById('menu-btn-mute').addEventListener('click', toggleMute);
document.getElementById('btn-toggle-daynight').addEventListener('click', toggleDayNight);
document.getElementById('btn-toggle-autoaccel').addEventListener('click', toggleAutoAccel);
document.getElementById('btn-toggle-mute').addEventListener('click', toggleMute);
document.getElementById('hw-toggle-traffic').addEventListener('click', toggleTraffic);
document.getElementById('hw-toggle-daynight').addEventListener('click', toggleDayNight);
document.getElementById('hw-toggle-autoaccel').addEventListener('click', toggleAutoAccel);
document.getElementById('tilt-sens-slider').addEventListener('input', (e) => {
  saveState.updateSettings({ tiltSensitivity: parseFloat(e.target.value) });
});

// HUD Quick Controls & Car Features Panel
document.getElementById('hud-btn-sunroof').addEventListener('click', () => raceManager.toggleSunroof());
document.getElementById('hud-btn-cam').addEventListener('click', () => raceManager.cycleCamera());
document.getElementById('hud-btn-ctrl').addEventListener('click', cycleControlMode);
document.getElementById('hud-btn-autoaccel').addEventListener('click', toggleAutoAccel);
document.getElementById('hud-btn-daynight').addEventListener('click', toggleDayNight);
document.getElementById('hud-btn-mute').addEventListener('click', toggleMute);
document.getElementById('hud-btn-pause').addEventListener('click', () => raceManager.togglePause());

document.getElementById('btn-toggle-features').addEventListener('click', () => {
  featuresExpanded = !featuresExpanded;
  carFeaturesPanel.classList.toggle('hidden', !featuresExpanded);
  document.getElementById('btn-toggle-features').textContent = featuresExpanded ? 'CAR CONTROLS ▾' : 'CAR CONTROLS ▸';
});
document.getElementById('feat-sunroof').addEventListener('click', () => raceManager.toggleSunroof());
document.getElementById('feat-lights').addEventListener('click', () => raceManager.cycleHeadlights());
document.getElementById('feat-hazards').addEventListener('click', () => raceManager.cycleHazards());
document.getElementById('feat-horn').addEventListener('click', () => raceManager.triggerHorn());

// Gear Shifter (P/R/N/D & Auto/Manual 1-6)
document.querySelectorAll('.prnd-btn').forEach((btn) => {
  btn.addEventListener('click', () => raceManager.setDriveMode(btn.dataset.gear));
});
btnTransMode.addEventListener('click', () => raceManager.toggleTransmissionMode());
btnGearUp.addEventListener('click', () => raceManager.shiftGear(1));
btnGearDown.addEventListener('click', () => raceManager.shiftGear(-1));

// Pause & Results Modals
document.getElementById('btn-resume').addEventListener('click', () => raceManager.togglePause(false));
document.getElementById('btn-pause-garage').addEventListener('click', () => {
  soundEngine.playUiClick();
  raceManager.stop();
  pauseModal.classList.add('hidden');
  heatBorderFx.classList.add('hidden');
  inspectedCarId = saveState.state.selectedCarId;
  showScreen('garage');
  syncAllUI();
});
document.getElementById('btn-pause-highway').addEventListener('click', () => {
  soundEngine.playUiClick();
  highwayOpenedFromPause = true;
  highwayModal.classList.remove('hidden');
});
document.querySelectorAll('#pause-ctrl-pills .ctrl-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    soundEngine.playUiClick();
    saveState.updateSettings({ controlMode: btn.dataset.ctrl });
    if (btn.dataset.ctrl === 'tilt') controlsManager.requestTiltPermission();
    syncAllUI();
  });
});
document.getElementById('btn-pause-daynight').addEventListener('click', toggleDayNight);
document.getElementById('btn-pause-traffic').addEventListener('click', toggleTraffic);
document.getElementById('btn-pause-mute').addEventListener('click', toggleMute);
document.getElementById('pause-volume-slider').addEventListener('input', (e) => {
  const vol = parseFloat(e.target.value);
  saveState.updateSettings({ soundVolume: vol, muted: vol === 0 });
  syncAllUI();
});
document.getElementById('btn-end-run').addEventListener('click', () => {
  pauseModal.classList.add('hidden');
  raceManager.finishRun(false);
});
document.getElementById('btn-restart').addEventListener('click', startPlaySession);
document.getElementById('btn-quit-menu').addEventListener('click', exitToMenu);
document.getElementById('btn-race-again').addEventListener('click', startPlaySession);
document.getElementById('btn-results-menu').addEventListener('click', exitToMenu);

function startPlaySession() {
  pauseModal.classList.add('hidden');
  resultsModal.classList.add('hidden');
  highwayModal.classList.add('hidden');
  hudFeedEl.innerHTML = '';
  hudBannerEl.classList.add('hidden');
  activeSessionHighwayId = saveState.state.settings.highwayId;

  const car = getCarById(saveState.state.selectedCarId);
  hudCarNameEl.textContent = car.shortName.toUpperCase();

  showScreen('race');
  raceManager.startSession();
}

function exitToMenu() {
  raceManager.stop();
  pauseModal.classList.add('hidden');
  resultsModal.classList.add('hidden');
  heatBorderFx.classList.add('hidden');
  inspectedCarId = saveState.state.selectedCarId;
  showScreen('menu');
  syncAllUI();
}

// ==================== HUD UPDATES ====================
function updateHud(d) {
  hudComboEl.textContent = `x${d.combo}`;
  hudDistEl.textContent = d.distanceMeters >= 1000
    ? `${(d.distanceMeters / 1000).toFixed(2)} km`
    : `${d.distanceMeters} m`;
  hudScoreEl.textContent = d.score.toLocaleString();
  hudProgressFill.style.width = `${d.progressPct}%`;
  hudTimerEl.textContent = formatMs(d.elapsedMs);

  hudSpeedEl.textContent = d.kmh;
  hudGearEl.textContent = d.gear;
  hudRpmFill.style.width = `${Math.min(100, (d.rpmNorm || 0.2) * 100)}%`;
  hudStuntCrEl.textContent = `+${d.creditsEarned}`;
  if (hudTotalCrEl && typeof d.totalCredits === 'number') {
    hudTotalCrEl.textContent = `₹${d.totalCredits.toLocaleString()}`;
  }

  for (const btn of document.querySelectorAll('.prnd-btn')) {
    btn.classList.toggle('active', btn.dataset.gear === d.driveMode);
  }
  btnTransMode.textContent = d.manualTransmission ? 'MANUAL' : 'AUTO';
  btnTransMode.classList.toggle('manual', Boolean(d.manualTransmission));
  btnGearUp.classList.toggle('shift-hint', Boolean(d.manualTransmission && d.rpmNorm >= 0.8 && d.manualGear < 6));

  pillToll.classList.toggle('hidden', !d.approachingToll);
  pillTunnel.classList.toggle('hidden', !d.inTunnel);
  pillDrift.classList.toggle('hidden', !d.isDrifting);
  pillWrongWay?.classList.toggle('hidden', !d.isWrongWay);

  heatMeterEl.classList.toggle('hidden', !d.policeEnabled || d.heatLevel === 0);
  heatBorderFx.classList.toggle('hidden', !d.policeEnabled || d.heatLevel < 4);
  if (d.heatLevel > 0) {
    heatStarsEl.textContent = '★'.repeat(d.heatLevel) + '☆'.repeat(5 - d.heatLevel);
    if (d.bustedPct > 2) {
      heatSubBar.classList.remove('hidden');
      heatSubLabel.textContent = 'BUSTED';
      heatSubLabel.style.color = '#ef4444';
      heatSubFill.style.width = `${d.bustedPct}%`;
      heatSubFill.style.background = '#ef4444';
    } else if (d.escapePct > 2) {
      heatSubBar.classList.remove('hidden');
      heatSubLabel.textContent = 'COOLDOWN';
      heatSubLabel.style.color = '#38bdf8';
      heatSubFill.style.width = `${d.escapePct}%`;
      heatSubFill.style.background = '#38bdf8';
    } else {
      heatSubBar.classList.add('hidden');
    }
  }

  nitroBarFill.style.width = `${Math.max(0, Math.min(100, d.nitro))}%`;
  nitroBarFill.className = 'nitro-bar-fill';
  nitroBarShell.classList.toggle('shockwave-ready', d.nitro >= 96 || d.nitroStage === 'shockwave');

  if (d.nitroStage === 'shockwave') {
    nitroBarFill.classList.add('stage-shockwave');
    nitroStageLabel.textContent = 'PURPLE SHOCKWAVE!';
    nitroStageLabel.style.color = '#d946ef';
    nitroHint.textContent = 'INSTANT KNOCKDOWN';
  } else if (d.nitroStage === 'perfect') {
    nitroBarFill.classList.add('stage-perfect');
    nitroStageLabel.textContent = 'PERFECT NITRO';
    nitroStageLabel.style.color = '#00f0ff';
    nitroHint.textContent = 'SUSTAINED BOOST';
  } else if (d.nitroStage === 'yellow') {
    nitroBarFill.classList.add('stage-yellow');
    nitroStageLabel.textContent = 'NITRO BOOST';
    nitroStageLabel.style.color = '#facc15';
    nitroHint.textContent = d.nitro >= 34 && d.nitro <= 68 ? 'TAP NOW = PERFECT!' : 'WAIT FOR BLUE ZONE';
  } else if (d.nitro >= 96) {
    nitroStageLabel.textContent = 'SHOCKWAVE READY!';
    nitroStageLabel.style.color = '#d946ef';
    nitroHint.textContent = '2× SPACE = SHOCKWAVE';
  } else if (d.nitro >= 12) {
    nitroStageLabel.textContent = 'NITRO READY';
    nitroStageLabel.style.color = '#00f0ff';
    nitroHint.textContent = 'SPACE: BOOST';
  } else {
    nitroStageLabel.textContent = 'RECHARGING';
    nitroStageLabel.style.color = '#94a3b8';
    nitroHint.textContent = 'DRIFT / NEAR MISS / BOTTLES';
  }
}

function showBanner(text, variant = 'cyan', duration = 1200) {
  hudBannerEl.textContent = text;
  hudBannerEl.className = `action-banner ${variant}`;
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => hudBannerEl.classList.add('hidden'), duration);
}

function pushFeedItem(text) {
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.textContent = text;
  hudFeedEl.prepend(item);
  while (hudFeedEl.children.length > 4) hudFeedEl.removeChild(hudFeedEl.lastChild);
}

function showResults(res) {
  heatBorderFx.classList.add('hidden');
  document.getElementById('res-pos-badge').textContent = res.busted ? 'BUSTED BY POLICE' : 'ENDLESS HIGHWAY RUN';
  document.getElementById('res-headline').textContent = res.busted ? 'BUSTED!' : 'DRIVE SAVED!';
  document.getElementById('res-val-1').textContent = `${(res.distanceMeters / 1000).toFixed(2)} KM`;
  document.getElementById('res-val-2').textContent = res.score.toLocaleString();
  document.getElementById('res-pkd').textContent = String(res.policeKnockdowns || 0);
  document.getElementById('res-kd').textContent = String(res.knockdowns || 0);
  document.getElementById('res-finish-cr').textContent = `+${res.finishBonus.toLocaleString()} CR`;
  document.getElementById('res-stunt-cr').textContent = `+${res.stuntCredits.toLocaleString()} CR`;
  document.getElementById('res-total-cr').textContent = `+${res.totalPayout.toLocaleString()} CR`;

  resultsModal.classList.remove('hidden');
  syncAllUI();
}

function formatMs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ==================== BOOT ====================
const handleViewportChange = () => {
  garageScene.resize();
  raceManager.resize();
};
window.addEventListener('resize', handleViewportChange);
window.addEventListener('orientationchange', () => setTimeout(handleViewportChange, 120));

carFeaturesPanel.classList.toggle('hidden', !featuresExpanded);
document.getElementById('btn-toggle-features').textContent = featuresExpanded ? 'CAR CONTROLS ▾' : 'CAR CONTROLS ▸';

showScreen('menu');
syncAllUI();
