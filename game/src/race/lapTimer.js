// Lap and sector timing for one entrant, and the clock formats the HUD and the result board
// print. A lap is three sectors; a sector quicker than the entrant's own best lights up green,
// and the quickest sector of the whole field lights up violet.

export const SECTOR_COUNT = 3;

/** A timer for a car running `totalLaps` laps. */
export function createLapTimer(totalLaps) {
  return {
    lap: 1,
    totalLaps,
    lapStartTime: 0,
    currentLap: 0,
    lastLap: null,
    bestLap: null,
    laps: [],
    sector: 0,
    sectorStartTime: 0,
    sectorTimes: [null, null, null],
    bestSectors: [null, null, null],
    lastSectorWasBest: false,
  };
}

/** Advances the running lap clock. */
export function tickLapTimer(timer, raceTime) {
  timer.currentLap = raceTime - timer.lapStartTime;
}

/**
 * Called when a car crosses into a new sector; sector 0 is the start/finish line, which also
 * closes the lap. Returns the lap time when a lap was completed, else null.
 */
export function noteSectorCrossing(timer, sectorIndex, raceTime) {
  const previous = (sectorIndex + SECTOR_COUNT - 1) % SECTOR_COUNT;
  const split = raceTime - timer.sectorStartTime;
  timer.sectorTimes[previous] = split;
  timer.lastSectorWasBest = timer.bestSectors[previous] === null || split < timer.bestSectors[previous];
  if (timer.lastSectorWasBest) timer.bestSectors[previous] = split;
  timer.sector = sectorIndex;
  timer.sectorStartTime = raceTime;
  if (sectorIndex !== 0) return null;
  const lapTime = raceTime - timer.lapStartTime;
  timer.lastLap = lapTime;
  timer.laps.push(lapTime);
  if (timer.bestLap === null || lapTime < timer.bestLap) timer.bestLap = lapTime;
  timer.lapStartTime = raceTime;
  timer.currentLap = 0;
  timer.lap += 1;
  return lapTime;
}

/** `1:04.273`, the clock the HUD and the result board use. */
export function formatLapTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  const millis = Math.floor((seconds - whole) * 1000);
  return `${minutes}:${secs < 10 ? '0' : ''}${secs}.${String(millis).padStart(3, '0')}`;
}

/** `+0.84`, or `--` when there is nobody to compare with. */
export function formatGap(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--';
  if (seconds < 0.001) return '0.00';
  return `+${seconds.toFixed(2)}`;
}

/** `12.4s` style gap for the result board's classification column. */
export function formatInterval(seconds) {
  if (seconds === null || !Number.isFinite(seconds)) return '--';
  return `+${seconds.toFixed(3)}`;
}
