import { CARS, MAX_UPGRADE_LEVEL, getCarById, getUpgradeCost } from '../data/cars.js';

const STORAGE_KEY = 'asphalt_highway_sim_save_v3';

function createDefaultState() {
  const unlockedCars = {};
  const upgrades = {};
  const paintColors = {};

  for (const car of CARS) {
    unlockedCars[car.id] = Boolean(car.unlockedByDefault);
    upgrades[car.id] = { topSpeed: 0, acceleration: 0, handling: 0, nitro: 0 };
    paintColors[car.id] = car.defaultColor;
  }

  return {
    credits: 4000,
    selectedCarId: CARS[0].id,
    unlockedCars,
    upgrades,
    paintColors,
    settings: {
      highwayId: 'dwarka',   // 'dwarka' | 'coastal' | 'canyon'
      trafficEnabled: true,
      isNight: false,        // Start Dwarka Expressway in crisp daylight like reference photo!
      autoAccel: false,
      muted: false,
      soundVolume: 0.85,
      controlMode: 'arrows', // 'arrows' | 'wheel' | 'tilt'
      tiltSensitivity: 1.35,
    },
    stats: {
      runsCompleted: 0,
      knockdowns: 0,
      policeKnockdowns: 0,
      bestDistanceMeters: 0,
    },
  };
}

class SaveManager {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);

      const state = {
        ...def,
        ...parsed,
        unlockedCars: { ...def.unlockedCars, ...(parsed.unlockedCars || {}) },
        paintColors: { ...def.paintColors, ...(parsed.paintColors || {}) },
        settings: { ...def.settings, ...(parsed.settings || {}) },
        stats: { ...def.stats, ...(parsed.stats || {}) },
        upgrades: { ...def.upgrades },
      };

      for (const car of CARS) {
        state.upgrades[car.id] = {
          ...def.upgrades[car.id],
          ...((parsed.upgrades && parsed.upgrades[car.id]) || {}),
        };
      }

      if (!state.unlockedCars[state.selectedCarId]) {
        state.selectedCarId = CARS[0].id;
      }
      return state;
    } catch {
      return def;
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors
    }
    this.listeners.forEach((fn) => fn(this.state));
  }

  getCredits() {
    return this.state.credits;
  }

  addCredits(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.state.credits += Math.round(amount);
    this.save();
  }

  deductCredits(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const paid = Math.min(this.state.credits, Math.round(amount));
    this.state.credits -= paid;
    this.save();
    return paid;
  }

  isUnlocked(carId) {
    return Boolean(this.state.unlockedCars[carId]);
  }

  selectCar(carId) {
    if (!this.isUnlocked(carId)) return false;
    this.state.selectedCarId = carId;
    this.save();
    return true;
  }

  buyCar(carId) {
    const car = getCarById(carId);
    if (this.isUnlocked(carId)) return { ok: true };
    if (this.state.credits < car.price) {
      return { ok: false, reason: 'Not enough Credits' };
    }
    this.state.credits -= car.price;
    this.state.unlockedCars[carId] = true;
    this.state.selectedCarId = carId;
    this.save();
    return { ok: true };
  }

  getUpgrades(carId) {
    return this.state.upgrades[carId] || { topSpeed: 0, acceleration: 0, handling: 0, nitro: 0 };
  }

  upgradeStat(carId, statKey) {
    if (!this.isUnlocked(carId)) return { ok: false, reason: 'Car locked' };
    const car = getCarById(carId);
    const current = this.state.upgrades[carId]?.[statKey] ?? 0;
    if (current >= MAX_UPGRADE_LEVEL) return { ok: false, reason: 'Max level' };
    const cost = getUpgradeCost(car, current);
    if (this.state.credits < cost) return { ok: false, reason: 'Not enough Credits' };

    this.state.credits -= cost;
    this.state.upgrades[carId][statKey] = current + 1;
    this.save();
    return { ok: true, newLevel: current + 1 };
  }

  getPaint(carId) {
    return this.state.paintColors[carId] || getCarById(carId).defaultColor;
  }

  setPaint(carId, hex) {
    this.state.paintColors[carId] = hex;
    this.save();
  }

  updateSettings(partial) {
    this.state.settings = { ...this.state.settings, ...partial };
    this.save();
  }

  recordEndlessRun({ distanceMeters, knockdowns, policeKnockdowns }) {
    this.state.stats.runsCompleted += 1;
    this.state.stats.knockdowns += knockdowns;
    this.state.stats.policeKnockdowns += policeKnockdowns;
    if (distanceMeters > this.state.stats.bestDistanceMeters) {
      this.state.stats.bestDistanceMeters = Math.round(distanceMeters);
    }
    this.save();
  }
}

export const saveState = new SaveManager();
