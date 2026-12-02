import { formatTime, isValidDay, seasonInterval } from '@/utils/hunting/dates';
import { foldLt } from '@/components/hunting/hub/shell/shell';
import type { Coordinate } from 'ol/coordinate';

export const QUESTION = 'Ką parodė pėdsakų sniege apskaitos?';
export const EMPTY_SEASON = 'Šį sezoną apskaitų nėra. Pėdsakų sniege apskaitos vyksta žiemą.';
export const EMPTY_FILTERS = 'Apskaitų pagal pasirinktus filtrus nėra.';

export const STATUSES = {
  PLANNED: 'Suplanuota',
  STARTED: 'Vykdoma',
  ENDED: 'Atlikta',
} as const;
export type Status = keyof typeof STATUSES;

// Okabe–Ito colors, with different line patterns to distinguish overlapping statuses.
export const STATUS_STYLE: Record<Status, { color: string; dash?: number[] }> = {
  PLANNED: { color: '#0072b2', dash: [8, 5] },
  STARTED: { color: '#d55e00', dash: [2, 5] },
  ENDED: { color: '#007b5d' },
};

export const DIRECTIONS = {
  N: 'Šiaurė',
  NE: 'Šiaurės rytai',
  E: 'Rytai',
  SE: 'Pietryčiai',
  S: 'Pietūs',
  SW: 'Pietvakariai',
  W: 'Vakarai',
  NW: 'Šiaurės vakarai',
} as const;
type Direction = keyof typeof DIRECTIONS;
export const BEARINGS = Object.keys(DIRECTIONS) as Direction[];

interface SpeciesTotal {
  animalId: number;
  animalName: string;
  count: number;
}
interface Municipality {
  id: number;
  name: string;
}
export interface Survey {
  id: number;
  status: Status;
  date: string | null;
  startedAt: string | null;
  endedAt: string | null;
  airTemperature: number | null;
  snowedHoursAgo: number | null;
  snowThickness: number | null;
  footprintsTotal: number;
  huntingArea: { mpvId: string | null; name: string } | null;
  municipality: Municipality | null;
  track: { id: number; routeNumber: string | null; length: number | null } | null;
  speciesTotals: SpeciesTotal[];
}

export interface TrackFeature {
  trackId: number;
  lines: Coordinate[][];
}
export interface Footprint extends SpeciesTotal {
  recordId: number;
  surveyId: number;
  direction: Direction | null;
  coordinates: Coordinate;
}
export interface SeasonData {
  generatedAt: string;
  surveys: Survey[];
  tracks: TrackFeature[];
  records: Footprint[];
}

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const id = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
const string = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const instant = (value: unknown): string | null =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function parseStatus(value: unknown): Status | null {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(STATUSES, value)
    ? (value as Status)
    : null;
}

function speciesTotal(value: unknown): SpeciesTotal[] {
  const part = object(value);
  const animalId = id(part?.animalId);
  const animalName = string(part?.animalName);
  const count = number(part?.count);
  return animalId && animalName && count !== null ? [{ animalId, animalName, count }] : [];
}

// Build only the fields used by the public UI. Guard status-dependent times here,
// before a record reaches a card, table, or map layer.
function parseSurvey(value: unknown): Survey[] {
  const row = object(value);
  const surveyId = id(row?.id);
  const status = parseStatus(row?.status);
  if (!row || !surveyId || !status) return [];
  const huntingArea = object(row.huntingArea);
  const municipality = object(row.municipality);
  const track = object(row.track);
  const areaName = string(huntingArea?.name);
  const savId = id(municipality?.id);
  const savName = string(municipality?.name);
  const trackId = id(track?.id);
  return [
    {
      id: surveyId,
      status,
      date: isValidDay(row.date) ? row.date : null,
      startedAt: status === 'PLANNED' ? null : instant(row.startedAt),
      endedAt: status === 'ENDED' ? instant(row.endedAt) : null,
      airTemperature: number(row.airTemperature),
      snowedHoursAgo: number(row.snowedHoursAgo),
      snowThickness: number(row.snowThickness),
      footprintsTotal: number(row.footprintsTotal) ?? 0,
      huntingArea: areaName !== null ? { name: areaName, mpvId: string(huntingArea?.mpvId) } : null,
      municipality: savId && savName !== null ? { id: savId, name: savName } : null,
      track: trackId
        ? { id: trackId, routeNumber: string(track?.routeNumber), length: number(track?.length) }
        : null,
      speciesTotals: list(row.speciesTotals).flatMap(speciesTotal),
    },
  ];
}

function position(value: unknown): Coordinate | null {
  const [lon, lat] = list(value);
  const x = number(lon);
  const y = number(lat);
  return x !== null && y !== null && Math.abs(x) <= 180 && Math.abs(y) <= 90 ? [x, y] : null;
}

function parseTrack(value: unknown): TrackFeature[] {
  const feature = object(value);
  const geom = object(feature?.geometry);
  const trackId = id(object(feature?.properties)?.trackId);
  if (!trackId || !geom) return [];
  const coords =
    geom.type === 'LineString'
      ? [geom.coordinates]
      : geom.type === 'MultiLineString'
        ? list(geom.coordinates)
        : [];
  const lines = coords.flatMap((line) => {
    const points = list(line).map(position);
    return points.length >= 2 && points.every((point): point is Coordinate => point !== null)
      ? [points]
      : [];
  });
  return lines.length ? [{ trackId, lines }] : [];
}

function parseRecord(value: unknown): Footprint[] {
  const feature = object(value);
  const geom = object(feature?.geometry);
  const props = object(feature?.properties);
  const coordinates = geom?.type === 'Point' ? position(geom.coordinates) : null;
  const recordId = id(props?.recordId);
  const surveyId = id(props?.surveyId);
  const [species] = speciesTotal(props);
  if (!coordinates || !recordId || !surveyId || !species) return [];
  const direction = BEARINGS.find((key) => key === props?.direction) ?? null;
  return [{ recordId, surveyId, ...species, direction, coordinates }];
}

function features(value: unknown): unknown[] {
  const fc = object(value);
  if (fc?.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    throw new Error('Invalid public footprint feature collection');
  }
  return fc.features;
}

export function parseSeasonData(value: unknown, season: number): SeasonData {
  const payload = object(value);
  const generatedAt = instant(payload?.generatedAt);
  if (payload?.season !== season || !generatedAt || !Array.isArray(payload.surveys)) {
    throw new Error('Invalid public footprint season');
  }
  return {
    generatedAt,
    surveys: payload.surveys.flatMap(parseSurvey),
    tracks: features(payload.tracks).flatMap(parseTrack),
    records: features(payload.records).flatMap(parseRecord),
  };
}

export function parseSeasonList(value: unknown): number[] {
  const seasons = object(value)?.seasons;
  if (!Array.isArray(seasons)) throw new Error('Invalid public footprint seasons');
  return seasons.flatMap((item) => {
    const season = id(object(item)?.season);
    return season && season >= 1900 && season < 9999 ? [season] : [];
  });
}

export interface Filters {
  from: string;
  to: string;
  status: Status | null;
  animal: number | null;
  municipality: number | null;
  search: string;
}

export function filterSurveys(surveys: Survey[], filters: Filters, season: number) {
  const interval = seasonInterval(season);
  const search = foldLt(filters.search.trim());
  const fullPeriod = filters.from === interval.from && filters.to === interval.to;
  return surveys.filter((row) => {
    if (!fullPeriod && (!row.date || row.date < filters.from || row.date > filters.to))
      return false;
    if (filters.status && row.status !== filters.status) return false;
    if (filters.municipality !== null && row.municipality?.id !== filters.municipality)
      return false;
    if (
      filters.animal !== null &&
      !row.speciesTotals.some((item) => item.animalId === filters.animal)
    )
      return false;
    return (
      !search ||
      [row.huntingArea?.mpvId, row.huntingArea?.name, row.track?.routeNumber].some(
        (value) => value && foldLt(value).includes(search),
      )
    );
  });
}

export function surveyTimes(survey: Survey) {
  return [survey.startedAt, survey.endedAt]
    .flatMap((value) => (value ? [formatTime(new Date(value))] : []))
    .join('–');
}

export const areaLabel = (area: Survey['huntingArea']) =>
  area ? [area.name, area.mpvId].filter(Boolean).join(' · ') : null;

export const municipalityLabel = (municipality: Survey['municipality']) =>
  municipality ? municipality.name || `Savivaldybė Nr. ${municipality.id}` : null;

const decimal = new Intl.NumberFormat('lt-LT', { maximumFractionDigits: 2 });
export const formatValue = (value: number | null, unit = '') =>
  value === null ? '–' : `${decimal.format(value)}${unit ? ` ${unit}` : ''}`;

export const routeLabel = (track: Survey['track']) =>
  track?.routeNumber ? `Maršrutas Nr. ${track.routeNumber}` : 'Apskaitos maršrutas';
