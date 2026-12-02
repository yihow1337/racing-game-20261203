// The six cars of the Ion Coast Series. Each is a different silhouette seen from above and a
// different compromise: the Kestrel turns, the Marlin runs, the Brindle stops. Numbers here
// are the physics' own units — m/s for speed, m/s^2 for drive, brake and lateral hold — so a
// spec change is felt rather than scaled.

/** Grid order on the first lap of a race follows this list. */
export const CARS = [
  {
    id: 'kestrel',
    number: 7,
    name: 'Kestrel VX',
    tag: 'KES',
    team: 'Arcwing Racing',
    driver: 'V. Solane',
    silhouette: 'wedge',
    blurb: 'Downforce wedge. Carries the most speed through a long corner.',
    livery: { body: '#1ec8e8', dark: '#0b6d85', accent: '#f4fbff', glass: '#06303d', trim: '#ff5bb0' },
    spec: { power: 13.4, topSpeed: 69, grip: 12.6, brake: 15.2, handling: 1.12, mass: 880 },
  },
  {
    id: 'marlin',
    number: 12,
    name: 'Marlin GT',
    tag: 'MAR',
    team: 'Tidewright Motors',
    driver: 'D. Brack',
    silhouette: 'gt',
    blurb: 'Long-nose GT. Fastest down the Longwater, lazy in the tight stuff.',
    livery: { body: '#ff8a1f', dark: '#8a3c05', accent: '#231c17', glass: '#2b1a0c', trim: '#ffd9a0' },
    spec: { power: 12.6, topSpeed: 76, grip: 11.5, brake: 13.6, handling: 0.99, mass: 1010 },
  },
  {
    id: 'brindle',
    number: 4,
    name: 'Brindle 9',
    tag: 'BRN',
    team: 'Kopper Hollow',
    driver: 'J. Ferris',
    silhouette: 'rally',
    blurb: 'Stubby rally shell. Brakes latest and shrugs off the gravel.',
    livery: { body: '#b8f03a', dark: '#4e6a0d', accent: '#17200a', glass: '#1d2a10', trim: '#ffffff' },
    spec: { power: 13.0, topSpeed: 67, grip: 12.0, brake: 16.4, handling: 1.08, mass: 920 },
  },
  {
    id: 'vexel',
    number: 23,
    name: 'Vexel Torq',
    tag: 'VEX',
    team: 'Nullspire Works',
    driver: 'A. Reyn',
    silhouette: 'dart',
    blurb: 'Twin-fin dart. No weakness, no gift either.',
    livery: { body: '#ff3da6', dark: '#8a0f55', accent: '#1a0b22', glass: '#2a0b2c', trim: '#ffd1ec' },
    spec: { power: 13.1, topSpeed: 72, grip: 11.8, brake: 14.6, handling: 1.02, mass: 940 },
  },
  {
    id: 'harrow',
    number: 31,
    name: 'Harrow S2',
    tag: 'HAR',
    team: 'Saltcross Union',
    driver: 'P. Idoko',
    silhouette: 'widebody',
    blurb: 'Wide-body bruiser. Holds a line even when it is being leaned on.',
    livery: { body: '#ffd33d', dark: '#8d6b00', accent: '#13203a', glass: '#1b2740', trim: '#1b2740' },
    spec: { power: 12.9, topSpeed: 71, grip: 11.9, brake: 14.0, handling: 0.98, mass: 1050 },
  },
  {
    id: 'noctis',
    number: 88,
    name: 'Noctis Ray',
    tag: 'NOC',
    team: 'Umbral Collective',
    driver: 'K. Sable',
    silhouette: 'coupe',
    blurb: 'Teardrop coupe. Slippery, nervous, quick on a clear lap.',
    livery: { body: '#9b6cff', dark: '#3f1f7a', accent: '#efe6ff', glass: '#1a1030', trim: '#35e0ff' },
    spec: { power: 13.2, topSpeed: 73, grip: 11.5, brake: 14.2, handling: 1.05, mass: 900 },
  },
];

/** The car with that id, or the Kestrel. */
export function carById(id) {
  return CARS.find((car) => car.id === id) ?? CARS[0];
}

/** The five rivals that line up against the player's choice, in grid order. */
export function rivalsFor(playerId) {
  return CARS.filter((car) => car.id !== playerId);
}

/** 0..1 bars for the menu's spec panel: speed, grip, brakes, drive. */
export function specBars(car) {
  const { power, topSpeed, grip, brake } = car.spec;
  return [
    { label: 'TOP SPEED', value: (topSpeed - 64) / 14 },
    { label: 'CORNERING', value: (grip - 10.8) / 2.0 },
    { label: 'BRAKING', value: (brake - 13.0) / 3.6 },
    { label: 'DRIVE', value: (power - 12.2) / 1.5 },
  ];
}
