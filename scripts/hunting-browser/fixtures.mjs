import Pbf from 'pbf';

const collection = (features = []) => ({ type: 'FeatureCollection', features });

const area = { mpvId: 'MPV-901', name: 'Sniego slėnis' };
const north = { id: 21, name: 'Sniego sav.' };
const south = { id: 42, name: 'Pūgos sav.' };
const firstTrack = { id: 101, routeNumber: 'SN-17', length: 4.75 };
const secondTrack = { id: 102, routeNumber: 'PG-08', length: 2.5 };
const thirdTrack = { id: 103, routeNumber: 'PG-09', length: 1.25 };

const elk = { animalId: 1, animalName: 'Briedis', count: 7 };
const hare = { animalId: 2, animalName: 'Pilkas kiškis', count: 5 };
const wolf = { animalId: 3, animalName: 'Vilkas', count: 3 };

const survey = (fields) => ({
  id: 1,
  status: 'ENDED',
  date: '2027-01-21',
  startedAt: '2027-01-21T06:05:00Z',
  endedAt: '2027-01-21T08:40:00Z',
  airTemperature: -5.5,
  snowedHoursAgo: 12.5,
  snowThickness: 18.5,
  recordsCount: 3,
  footprintsTotal: 12,
  huntingArea: area,
  municipality: north,
  track: firstTrack,
  speciesTotals: [elk, hare],
  ...fields,
});

export const point = [23.978, 55.396];
export const line = [24.42, 55.24];
const feature = (type, coordinates, properties) => ({
  type: 'Feature',
  geometry: { type, coordinates },
  properties,
});
const track = ({ id, routeNumber, length }, municipality, coordinates, type = 'LineString') =>
  feature(type, coordinates, { trackId: id, routeNumber, municipality, huntingArea: area, length });
const record = (id, coordinates, surveyId, species, count, direction) =>
  feature('Point', coordinates, {
    recordId: id,
    surveyId,
    animalId: species.animalId,
    animalName: species.animalName,
    count,
    direction,
  });

const generatedAt = '2027-02-11T12:15:00Z';
export const seasonData = {
  season: 2026,
  generatedAt,
  surveys: [
    survey({
      id: 2,
      status: 'PLANNED',
      date: '2027-02-10',
      startedAt: null,
      endedAt: null,
      airTemperature: null,
      snowedHoursAgo: null,
      snowThickness: null,
      recordsCount: 0,
      footprintsTotal: 0,
      speciesTotals: [],
    }),
    survey({
      id: 3,
      status: 'STARTED',
      date: '2027-02-06',
      startedAt: '2027-02-06T09:30:00Z',
      endedAt: null,
      municipality: south,
      track: secondTrack,
      recordsCount: 1,
      footprintsTotal: 3,
      speciesTotals: [wolf],
    }),
    survey({}),
    survey({
      id: 4,
      date: '2026-12-03',
      startedAt: '2026-12-03T08:10:00Z',
      endedAt: '2026-12-03T09:10:00Z',
      huntingArea: null,
      municipality: south,
      track: null,
      recordsCount: 1,
      footprintsTotal: 5,
      speciesTotals: [hare],
    }),
    survey({
      id: 5,
      date: '2026-11-12',
      startedAt: '2026-11-12T07:10:00Z',
      endedAt: '2026-11-12T08:10:00Z',
      municipality: south,
      track: thirdTrack,
      recordsCount: 0,
      footprintsTotal: 0,
      speciesTotals: [],
    }),
  ],
  tracks: collection([
    track(firstTrack, north, [
      [23.87, 55.27],
      [23.99, 55.37],
      [24.12, 55.46],
    ]),
    track(
      secondTrack,
      south,
      [
        [[24.31, 55.15], line, [24.52, 55.33]],
        [
          [24.54, 55.35],
          [24.58, 55.38],
        ],
      ],
      'MultiLineString',
    ),
    track(thirdTrack, south, [
      [23.44, 54.96],
      [23.68, 55.1],
    ]),
  ]),
  // The totals include SIMPLE rows as well as EXTENDED rows. One survey has no route.
  records: collection([
    record(1, point, 1, elk, 2, 'NE'),
    record(2, [24.07, 55.473], 1, hare, 1, 'W'),
    record(3, [24.55, 55.37], 3, wolf, 3, null),
  ]),
};

export const emptySeason = (season) => ({
  season,
  generatedAt,
  surveys: [],
  tracks: collection(),
  records: collection(),
});

export const nextSeason = {
  ...emptySeason(2027),
  surveys: [
    survey({
      id: 6,
      status: 'PLANNED',
      date: '2027-12-17',
      startedAt: null,
      endedAt: null,
      airTemperature: null,
      snowedHoursAgo: null,
      snowThickness: null,
      recordsCount: 0,
      footprintsTotal: 0,
      huntingArea: null,
      municipality: null,
      track: null,
      speciesTotals: [],
    }),
  ],
};

export const seasons = {
  seasons: [
    { season: 2027, surveys: 1 },
    { season: 2026, surveys: 5 },
  ],
};

// Deliberately violates the contract to prove the consumer ignores extra fields and planned times.
export const privateMarker = 'PRIVATE_FIXTURE_ONLY';
export function pollutedSeason() {
  const data = structuredClone(seasonData);
  const fields = {
    createdBy: privateMarker,
    executor: privateMarker,
    phone: privateMarker,
    email: privateMarker,
    notes: privateMarker,
    comment: privateMarker,
    photo: privateMarker,
    tenant: privateMarker,
  };
  Object.assign(data, fields);
  for (const row of data.surveys) {
    Object.assign(row, fields);
    for (const part of [row.huntingArea, row.municipality, row.track, ...row.speciesTotals]) {
      if (part) Object.assign(part, fields);
    }
    if (row.status === 'PLANNED') {
      row.startedAt = '2027-02-10T01:57:00Z';
      row.endedAt = '2027-02-10T02:58:00Z';
    }
  }
  for (const item of [...data.tracks.features, ...data.records.features])
    Object.assign(item.properties, fields);
  return data;
}

const snapshotTable = (columns, rows = []) => ({ columns: columns.split(' '), rows });
const snapshot = (tables) => ({ v: 1, snapshotDate: '2026-12-01', generatedAt, tables });

export const snapshots = {
  'meta.json': {
    ...snapshot({
      seasons: snapshotTable('season current', [[2026, true]]),
      municipalities: snapshotTable('code name county mpvCount mpvHa mpvSmall pooled', [
        [21, north.name, 'Sniego apsk.', 5, 400, false, false],
        [42, south.name, 'Pūgos apsk.', 5, 400, false, false],
      ]),
      species: snapshotTable('id name slug formType group isOther'),
    }),
    static: {
      damagesFrom: '2025-04-01',
      wolves: { window: { from: '10-15', to: '03-31' }, seasons: {} },
    },
  },
  'loots.json': snapshot({
    loots: snapshotTable('season muni sp n paper app m f j dead road'),
    kita: snapshotTable('season n dead'),
  }),
  'limits.json': snapshot({
    limits: snapshotTable('season muni mpvWithLimit limM limFj usedM usedFj leftM leftFj'),
  }),
  'damages.json': snapshot({
    season: snapshotTable('season muni grp reports reporters escalated hidden'),
    month: snapshotTable('ym grp reports reporters escalated hidden'),
    attacked: snapshotTable('season muni grp cls entries animals hidden'),
  }),
  'wolves.json': snapshot({
    located: snapshotTable('season muni located'),
  }),
};

// Empty PMTiles v3 archive for shared vector tile sources that eagerly read their header.
export const emptyTiles = Buffer.alloc(128);
emptyTiles.write('PMTiles', 0);
emptyTiles[7] = 3;
emptyTiles.writeBigUInt64LE(127n, 8);
emptyTiles.writeBigUInt64LE(1n, 16);
emptyTiles[97] = 1; // Uncompressed directory.
emptyTiles[98] = 1;
emptyTiles[99] = 1; // MVT tile type.
emptyTiles[101] = 16;

const land = [
  [21, 55.25],
  [21.5, 55.96],
  [22.75, 56.35],
  [24.8, 56.23],
  [26.5, 55.67],
  [26.75, 55.24],
  [25.55, 54.15],
  [24.3, 53.96],
  [22.65, 54.4],
  [21.35, 54.62],
];
const rivers = [
  [
    [21, 55.23],
    [22.8, 55.02],
    [23.4, 55.27],
    [24.3, 55.32],
    [25.8, 54.75],
  ],
  [
    [24.3, 55.32],
    [24, 55.5],
    [24.17, 55.78],
    [23.9, 56.1],
  ],
];
const roads = [
  [
    [22, 55.8],
    [23.24, 55.47],
    [23.7, 55.28],
    [24.05, 55.36],
    [24.9, 55.1],
    [25.7, 54.45],
  ],
  [
    [23.4, 54.65],
    [23.75, 54.9],
    [24.05, 55.36],
    [24.32, 55.66],
    [25.18, 56.1],
  ],
];

export const basemapStyle = {
  version: 8,
  sources: {
    landscape: {
      type: 'vector',
      tiles: ['https://basemap.biip.lt/synthetic/{z}/{x}/{y}.pbf'],
      maxzoom: 8,
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#edf1f3' } },
    {
      id: 'land',
      type: 'fill',
      source: 'landscape',
      'source-layer': 'land',
      paint: { 'fill-color': '#fafaf5', 'fill-outline-color': '#c5cfc5' },
    },
    {
      id: 'river',
      type: 'line',
      source: 'landscape',
      'source-layer': 'rivers',
      paint: { 'line-color': '#c1d9e3', 'line-width': 2 },
    },
    {
      id: 'road',
      type: 'line',
      source: 'landscape',
      'source-layer': 'roads',
      paint: { 'line-color': '#ddd9c9', 'line-width': 1.5 },
    },
  ],
};

// A small vector tile made of invented geometry. The map uses the same MVT reader as for its
// usual base layer. Each tile sees the shapes in its own coordinate system and clips to itself.
export function basemapTile(z, x, y) {
  const size = 4096;
  const dimension = 2 ** z;
  const layers = [
    ['land', 3, [land]],
    ['rivers', 2, rivers],
    ['roads', 2, roads],
  ];
  const tile = new Pbf();
  for (const [name, type, paths] of layers) {
    tile.writeMessage(3, (_, layer) => {
      layer.writeStringField(1, name);
      layer.writeVarintField(5, size);
      layer.writeVarintField(15, 2);
      for (const path of paths) {
        layer.writeMessage(2, (_, feature) => {
          feature.writeVarintField(3, type);
          feature.writeMessage(4, (_, geometry) => {
            geometry.writeVarint(9); // MoveTo one position.
            let previousX = 0;
            let previousY = 0;
            path.forEach(([lon, lat], index) => {
              if (index === 1) geometry.writeVarint((path.length - 1) * 8 + 2); // LineTo.
              const u = (lon + 180) / 360;
              const v = (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
              const tx = Math.round((u * dimension - x) * size);
              const ty = Math.round((v * dimension - y) * size);
              geometry.writeSVarint(tx - previousX);
              geometry.writeSVarint(ty - previousY);
              previousX = tx;
              previousY = ty;
            });
            if (type === 3) geometry.writeVarint(15); // ClosePath.
          });
        });
      }
    });
  }
  return Buffer.from(tile.finish());
}
