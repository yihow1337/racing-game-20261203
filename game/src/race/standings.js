// Who is leading, by how much. Position is settled on total distance covered (lap plus the
// metres into it), and the gap to the car ahead is that distance converted into the seconds it
// would take the chasing car to close at its current speed — the number a timing tower shows.

import { clamp } from '../util/mathUtil.js';

/**
 * Total metres covered since the lights, used to order the field. A car that has not reached
 * the line yet is still on the grid, which sits behind it: its distance is negative, or the
 * whole field would read as a lap up on the leader for the first two seconds of the race.
 */
export function raceDistance(entrant, track) {
  if (entrant.finished) return entrant.timer.totalLaps * track.length;
  if (!entrant.started) return entrant.car.lapDistance - track.length;
  return (entrant.timer.lap - 1) * track.length + entrant.car.lapDistance;
}

/**
 * Sorts the field, writes `position`, `gapAhead` and `gapToLeader` onto every entrant and
 * returns the running order, leader first.
 */
export function updateStandings(entrants, track) {
  const order = [...entrants].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return raceDistance(b, track) - raceDistance(a, track);
  });
  for (let i = 0; i < order.length; i++) {
    const entrant = order[i];
    entrant.position = i + 1;
    if (i === 0) {
      entrant.gapAhead = 0;
      entrant.gapToLeader = 0;
      continue;
    }
    const leader = order[0];
    const ahead = order[i - 1];
    const pace = clamp(entrant.car.speed, 14, 90);
    if (entrant.finished && ahead.finished) {
      entrant.gapAhead = entrant.finishTime - ahead.finishTime;
      entrant.gapToLeader = entrant.finishTime - leader.finishTime;
    } else {
      entrant.gapAhead = Math.max(0, (raceDistance(ahead, track) - raceDistance(entrant, track)) / pace);
      entrant.gapToLeader = Math.max(0, (raceDistance(leader, track) - raceDistance(entrant, track)) / pace);
    }
  }
  return order;
}

/** `P3`, and the ordinal the result board prints. */
export function positionLabel(position) {
  return `P${position}`;
}

const SUFFIX = ['TH', 'ST', 'ND', 'RD'];

/** `1ST`, `2ND`, `3RD`, `4TH` … for the finish screen's headline. */
export function ordinal(position) {
  const last = position % 10;
  const teen = position % 100;
  if (teen >= 11 && teen <= 13) return `${position}TH`;
  return `${position}${SUFFIX[last] ?? SUFFIX[0]}`;
}

/** The fastest lap of the race so far, with whose it is. */
export function fastestLap(entrants) {
  let best = null;
  for (const entrant of entrants) {
    if (entrant.timer.bestLap === null) continue;
    if (best === null || entrant.timer.bestLap < best.time) best = { time: entrant.timer.bestLap, entrant };
  }
  return best;
}
