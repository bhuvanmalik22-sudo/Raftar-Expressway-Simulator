export const CAR_CLASSES = {
  D: { label: 'STREET & SUV', name: 'Indian Icons', color: '#38bdf8', badgeBg: 'rgba(56, 189, 248, 0.18)' },
  C: { label: 'LUXURY SUV', name: 'Performance SUV', color: '#34d399', badgeBg: 'rgba(52, 211, 153, 0.18)' },
  B: { label: 'SUPER', name: 'Lamborghini Super', color: '#f59e0b', badgeBg: 'rgba(245, 158, 11, 0.18)' },
  S: { label: 'HYPER', name: 'Hyper Legends', color: '#e879f9', badgeBg: 'rgba(232, 121, 249, 0.22)' },
};

export const PAINT_PALETTE = [
  { name: 'Atlas White', hex: '#f1f5f9' },
  { name: 'Napoli Black', hex: '#141824' },
  { name: 'Satin Eiger Grey', hex: '#7c8594' },
  { name: 'Cyber Cyan', hex: '#00f0ff' },
  { name: 'Inferno Red', hex: '#ff1e42' },
  { name: 'Solar Gold', hex: '#ffb800' },
  { name: 'Venom Lime', hex: '#6bff2b' },
  { name: 'Shockwave Violet', hex: '#a855f7' },
  { name: 'Cobalt Blue', hex: '#2563eb' },
  { name: 'Sunset Orange', hex: '#ff5e1a' },
];

export const MAX_UPGRADE_LEVEL = 5;

/**
 * Car Roster combining attached reference images (Verna 2023, Verna 2022,
 * Scorpio-N, Range Rover Sport SVR) + Lamborghini Collection & Hyper Legends.
 */
export const CARS = [
  {
    id: 'hyundai-verna-2023',
    name: 'Hyundai Verna Turbo (2023)',
    shortName: 'Verna 2023',
    carClass: 'D',
    price: 0,
    unlockedByDefault: true,
    defaultColor: '#f1f5f9',
    accentColor: '#111827',
    bodyStyle: 'sedan-verna-2023',
    ramPower: 0.92,
    tagline: 'Horizon LED DRL bar, parametric black grille & crisp turbo agility.',
    baseStats: { topSpeed: 242, acceleration: 71, handling: 83, nitro: 69 },
    upgradeStep: { topSpeed: 6, acceleration: 4.5, handling: 3.0, nitro: 5 },
    baseUpgradeCost: 400,
  },
  {
    id: 'hyundai-verna-2022',
    name: 'Hyundai Verna SX (2022)',
    shortName: 'Verna 2022',
    carClass: 'D',
    price: 2200,
    unlockedByDefault: false,
    defaultColor: '#f1f5f9',
    accentColor: '#334155',
    bodyStyle: 'sedan-verna-2022',
    ramPower: 0.9,
    tagline: 'Iconic dark-chrome cascading mesh grille with swept projector headlamps.',
    baseStats: { topSpeed: 236, acceleration: 69, handling: 84, nitro: 70 },
    upgradeStep: { topSpeed: 6, acceleration: 4.5, handling: 3.0, nitro: 5 },
    baseUpgradeCost: 380,
  },
  {
    id: 'mahindra-scorpio-n',
    name: 'Mahindra Scorpio-N',
    shortName: 'Scorpio-N',
    carClass: 'D',
    price: 3800,
    unlockedByDefault: false,
    defaultColor: '#141824',
    accentColor: '#cbd5e1',
    bodyStyle: 'suv-scorpio',
    ramPower: 1.48,
    tagline: '6-slat chrome grille, silver roof rails & Big Daddy SUV ramming authority.',
    baseStats: { topSpeed: 252, acceleration: 73, handling: 72, nitro: 75 },
    upgradeStep: { topSpeed: 6.5, acceleration: 4.2, handling: 3.8, nitro: 4.8 },
    baseUpgradeCost: 500,
  },
  {
    id: 'range-rover-svr',
    name: 'Range Rover Sport SVR',
    shortName: 'Range Rover SVR',
    carClass: 'C',
    price: 9500,
    unlockedByDefault: false,
    defaultColor: '#7c8594',
    accentColor: '#0f172a',
    bodyStyle: 'suv-rover',
    ramPower: 1.58,
    tagline: 'Satin grey stealth SUV with floating black roof & dominant knockdown power.',
    baseStats: { topSpeed: 288, acceleration: 81, handling: 76, nitro: 79 },
    upgradeStep: { topSpeed: 7, acceleration: 3.6, handling: 3.6, nitro: 4.2 },
    baseUpgradeCost: 950,
  },
  {
    id: 'lamborghini-urus',
    name: 'Lamborghini Urus',
    shortName: 'Lambo Urus',
    carClass: 'C',
    price: 16500,
    unlockedByDefault: false,
    defaultColor: '#ffb800',
    accentColor: '#111827',
    bodyStyle: 'suv-urus',
    ramPower: 1.42,
    tagline: 'Super SUV blending Sant’Agata ferocity with unstoppable highway mass.',
    baseStats: { topSpeed: 314, acceleration: 84, handling: 80, nitro: 80 },
    upgradeStep: { topSpeed: 7, acceleration: 3.1, handling: 3.4, nitro: 3.8 },
    baseUpgradeCost: 1300,
  },
  {
    id: 'lamborghini-huracan',
    name: 'Lamborghini Huracán EVO',
    shortName: 'Huracán EVO',
    carClass: 'B',
    price: 26000,
    unlockedByDefault: false,
    defaultColor: '#6bff2b',
    accentColor: '#111827',
    bodyStyle: 'wedge-huracan',
    ramPower: 1.05,
    tagline: 'Razor-sharp naturally-aspirated V10 engineered for effortless drifts.',
    baseStats: { topSpeed: 338, acceleration: 86, handling: 88, nitro: 83 },
    upgradeStep: { topSpeed: 7.5, acceleration: 2.8, handling: 2.4, nitro: 3.4 },
    baseUpgradeCost: 1850,
  },
  {
    id: 'lamborghini-aventador-svj',
    name: 'Lamborghini Aventador SVJ',
    shortName: 'Aventador SVJ',
    carClass: 'B',
    price: 38000,
    unlockedByDefault: false,
    defaultColor: '#ff5e1a',
    accentColor: '#111827',
    bodyStyle: 'wedge-aventador',
    ramPower: 1.15,
    tagline: 'Active-aero V12 monster with blistering launch & top speed.',
    baseStats: { topSpeed: 362, acceleration: 89, handling: 84, nitro: 86 },
    upgradeStep: { topSpeed: 8, acceleration: 2.2, handling: 2.8, nitro: 2.8 },
    baseUpgradeCost: 2400,
  },
  {
    id: 'lamborghini-revuelto',
    name: 'Lamborghini Revuelto',
    shortName: 'Lambo Revuelto',
    carClass: 'S',
    price: 56000,
    unlockedByDefault: false,
    defaultColor: '#ff1e42',
    accentColor: '#111827',
    bodyStyle: 'hyper-revuelto',
    ramPower: 1.15,
    tagline: 'Flagship 1,001 HP V12 hybrid hypercar with Y-signature fangs.',
    baseStats: { topSpeed: 388, acceleration: 92, handling: 87, nitro: 89 },
    upgradeStep: { topSpeed: 8.5, acceleration: 1.6, handling: 2.4, nitro: 2.2 },
    baseUpgradeCost: 3400,
  },
  {
    id: 'bugatti-chiron',
    name: 'Bugatti Chiron',
    shortName: 'Bugatti Chiron',
    carClass: 'S',
    price: 72000,
    unlockedByDefault: false,
    defaultColor: '#00f0ff',
    accentColor: '#0f172a',
    bodyStyle: 'hyper-chiron',
    ramPower: 1.2,
    tagline: 'Quad-turbo W16 hypercar that warps the expressway at 420+ km/h.',
    baseStats: { topSpeed: 404, acceleration: 92, handling: 83, nitro: 90 },
    upgradeStep: { topSpeed: 8.5, acceleration: 1.6, handling: 2.8, nitro: 2.0 },
    baseUpgradeCost: 4000,
  },
  {
    id: 'koenigsegg-jesko',
    name: 'Koenigsegg Jesko',
    shortName: 'Jesko Absolut',
    carClass: 'S',
    price: 92000,
    unlockedByDefault: false,
    defaultColor: '#a855f7',
    accentColor: '#00f0ff',
    bodyStyle: 'hyper-jesko',
    ramPower: 1.1,
    tagline: 'Ultimate megacar with unmatched Shockwave velocity.',
    baseStats: { topSpeed: 420, acceleration: 94, handling: 89, nitro: 91 },
    upgradeStep: { topSpeed: 9, acceleration: 1.2, handling: 2.2, nitro: 1.8 },
    baseUpgradeCost: 4800,
  },
];

export function getCarById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

export function getEffectiveStats(car, upgrades = {}) {
  return {
    topSpeed: Math.round(car.baseStats.topSpeed + (upgrades.topSpeed || 0) * car.upgradeStep.topSpeed),
    acceleration: Math.min(100, Math.round(car.baseStats.acceleration + (upgrades.acceleration || 0) * car.upgradeStep.acceleration)),
    handling: Math.min(100, Math.round(car.baseStats.handling + (upgrades.handling || 0) * car.upgradeStep.handling)),
    nitro: Math.min(100, Math.round(car.baseStats.nitro + (upgrades.nitro || 0) * car.upgradeStep.nitro)),
  };
}

export function getCarRank(car, upgrades = {}) {
  const s = getEffectiveStats(car, upgrades);
  return Math.round(s.topSpeed * 3.1 + s.acceleration * 7.5 + s.handling * 6.8 + s.nitro * 6.2);
}

export function getUpgradeCost(car, currentLevel) {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  const multipliers = [1, 1.65, 2.5, 3.7, 5.2];
  return Math.round(car.baseUpgradeCost * multipliers[currentLevel]);
}
