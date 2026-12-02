// The three circuits of the Ion Coast Series, drawn by hand as control points in metres
// (x east, y south) with the half-width of the asphalt at each one. Everything else about a
// circuit — its line, its corners, its pace — is derived in trackGeometry.js. The start/finish
// line always sits at s = 0, the first control point, so each lap opens on a straight.

import { buildTrack } from './trackGeometry.js';

/** Palette and trackside dressing for one circuit. */
const THEMES = {
  bay: {
    ground: '#1d4036',
    groundAlt: '#24523f',
    runoff: '#c3a164',
    gravel: '#8c7446',
    water: '#123a52',
    kerbA: '#d93a46',
    kerbB: '#f2f4f8',
    dust: '#d8bd8a',
    sun: -2.3,
    scenery: ['grandstand', 'tyrewall', 'mast', 'palm', 'banner', 'marshal'],
  },
  salt: {
    ground: '#9a9bad',
    groundAlt: '#b0b0bf',
    runoff: '#d8d4cb',
    gravel: '#7c7a83',
    water: '#5d6a86',
    kerbA: '#2f6ad6',
    kerbB: '#f4f6fa',
    dust: '#e6e2d6',
    sun: -2.0,
    scenery: ['spire', 'tyrewall', 'pylon', 'banner', 'marshal', 'grandstand'],
  },
  pine: {
    ground: '#1b3324',
    groundAlt: '#22402c',
    runoff: '#6d5a3c',
    gravel: '#55492f',
    water: '#1b3a46',
    kerbA: '#d9b23a',
    kerbB: '#2a2f38',
    dust: '#b89a6a',
    sun: -2.6,
    scenery: ['pine', 'logpile', 'tyrewall', 'cabin', 'banner', 'marshal'],
  },
};

const p = (x, y, hw) => ({ x, y, hw });

/** Vantor Bay: the series opener — a long harbour straight, then the Kestrel Hook. */
const VANTOR_BAY = {
  id: 'vantor-bay',
  name: 'Vantor Bay',
  locale: 'Ion Coast · Harbour Circuit',
  summary: 'Flat out past the wharf, then hard on the brakes for the Hook.',
  theme: THEMES.bay,
  laps: 3,
  // The first point is the start/finish line; it and its two neighbours are collinear, so
  // the lap opens on a genuinely straight harbour straight.
  points: [
    p(40, 64, 11.5),
    p(230, 64, 11.0),
    p(376, 80, 10.0),
    p(448, 154, 8.6),
    p(456, 254, 9.6),
    p(398, 338, 9.0),
    p(300, 372, 9.2),
    p(236, 338, 8.4),
    p(168, 372, 8.6),
    p(60, 344, 8.2),
    p(-30, 318, 7.6),
    p(-90, 262, 7.4),
    p(-116, 196, 8.4),
    p(-176, 150, 9.2),
    p(-170, 86, 10.0),
    p(-80, 56, 10.6),
    p(-40, 64, 11.0),
  ],
  corners: ['Harbour Gate', 'Tide Rail', 'Wharf Chicane', 'The Dogleg', 'Lantern Kink', 'Longwater', 'Kestrel Hook', 'Salt Esses', 'Breakwater', 'Quayside', 'Lighthouse'],
};

/** Saltspire Flats: two long straights across a dry lake, joined by banked sweepers. */
const SALTSPIRE_FLATS = {
  id: 'saltspire-flats',
  name: 'Saltspire Flats',
  locale: 'Dry Lake · Speed Circuit',
  summary: 'The fastest lap of the series: one chicane breaks a kilometre of full throttle.',
  theme: THEMES.salt,
  laps: 3,
  // A kilometre of straight either side of a dry-lake bowl, closed by one long western U.
  points: [
    p(60, 86, 12.0),
    p(300, 86, 12.0),
    p(520, 82, 10.4),
    p(614, 112, 8.2),
    p(640, 164, 8.0),
    p(676, 250, 11.0),
    p(618, 342, 10.0),
    p(430, 372, 11.0),
    p(230, 376, 11.0),
    p(110, 352, 9.6),
    p(24, 300, 10.6),
    p(-36, 214, 11.0),
    p(-30, 112, 11.4),
  ],
  corners: ['Spire Kink', 'Mirage Chicane', 'Lakeside', 'Long Mirror', 'Flats Sweep', 'Crust Bend', 'Pale Arc'],
};

/** Hollowpine Rise: short, tight and blind — grip and patience over power. */
const HOLLOWPINE_RISE = {
  id: 'hollowpine-rise',
  name: 'Hollowpine Rise',
  locale: 'Upper Pinelands · Forest Circuit',
  summary: 'Eleven corners in a kilometre, half of them blind over the crest.',
  theme: THEMES.pine,
  laps: 3,
  points: [
    p(70, 80, 9.6),
    p(250, 80, 9.6),
    p(392, 108, 8.2),
    p(442, 206, 7.6),
    p(392, 296, 7.6),
    p(270, 326, 7.4),
    p(206, 262, 7.0),
    p(124, 308, 7.6),
    p(50, 286, 8.0),
    p(-14, 232, 8.4),
    p(-44, 158, 9.0),
    p(2, 98, 9.4),
  ],
  corners: ['Sawmill', 'Timberfall', 'Needle Drop', 'Hollow Dip', 'Switchback', 'Rise', 'Cone Corner', 'Lantern Grove', 'Pine Gate'],
};

export const TRACK_DEFS = [VANTOR_BAY, SALTSPIRE_FLATS, HOLLOWPINE_RISE];

const built = new Map();

/** The built circuit for an id (geometry is derived once and cached). */
export function loadTrack(id) {
  if (!built.has(id)) {
    const def = TRACK_DEFS.find((t) => t.id === id) ?? TRACK_DEFS[0];
    built.set(id, buildTrack(def));
  }
  return built.get(id);
}

/** Every circuit, built: the menu's track carousel walks this. */
export function allTracks() {
  return TRACK_DEFS.map((def) => loadTrack(def.id));
}
