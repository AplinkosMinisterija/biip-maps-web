import type { ColumnDef, KpiDef, TableDef } from '../types';
import { areaLabel, formatValue, municipalityLabel, STATUSES, type Survey } from './model';

interface SpeciesRow {
  id: number;
  name: string;
  tracks: Set<number>;
  surveys: number;
  footprints: number;
}

interface MunicipalityRow {
  name: string;
  done: number;
  planned: number;
  footprints: number;
  tracks: Set<number>;
}

export function summarize(surveys: Survey[], animal: number | null) {
  const species = new Map<number, SpeciesRow>();
  const places = new Map<number | null, MunicipalityRow>();
  const tracks = new Map<number, Survey[]>();
  let done = 0;
  let planned = 0;
  let footprints = 0;
  for (const row of surveys) {
    const trackId = row.track?.id;
    const placeId = row.municipality?.id ?? null;
    const place = places.get(placeId) ?? {
      name: municipalityLabel(row.municipality) ?? 'Nenurodyta',
      done: 0,
      planned: 0,
      footprints: 0,
      tracks: new Set<number>(),
    };
    places.set(placeId, place);
    if (row.status === 'ENDED') {
      done++;
      place.done++;
    }
    if (row.status === 'PLANNED') {
      planned++;
      place.planned++;
    }
    if (trackId !== undefined) {
      const byTrack = tracks.get(trackId) ?? [];
      byTrack.push(row);
      tracks.set(trackId, byTrack);
      place.tracks.add(trackId);
    }
    let selectedCount = 0;
    for (const item of row.speciesTotals) {
      if (animal !== null && item.animalId !== animal) continue;
      const total = species.get(item.animalId) ?? {
        id: item.animalId,
        name: item.animalName,
        tracks: new Set<number>(),
        surveys: 0,
        footprints: 0,
      };
      total.surveys++;
      total.footprints += item.count;
      if (trackId !== undefined) total.tracks.add(trackId);
      species.set(item.animalId, total);
      selectedCount += item.count;
    }
    const count = animal === null ? row.footprintsTotal : selectedCount;
    place.footprints += count;
    footprints += count;
  }
  return {
    done,
    planned,
    footprints,
    tracks,
    species: [...species.values()].sort((a, b) => a.name.localeCompare(b.name, 'lt')),
    places: [...places.values()].sort((a, b) => a.name.localeCompare(b.name, 'lt')),
  };
}

export function kpis(summary: ReturnType<typeof summarize>): KpiDef[] {
  const tile = (id: string, label: string, n: number): KpiDef => ({
    id,
    label,
    value: formatValue(n),
    ariaLabel: `${label}: ${formatValue(n)}`,
  });
  return [
    tile('footprints', 'Pėdsakų suskaičiuota', summary.footprints),
    tile('done', 'Apskaitų atlikta', summary.done),
    tile('planned', 'Apskaitų suplanuota', summary.planned),
    tile('tracks', 'Maršrutų', summary.tracks.size),
    tile('species', 'Rūšių', summary.species.length),
  ];
}

const column = <R>(
  id: string,
  label: string,
  value: ColumnDef<R>['value'],
  numeric = false,
): ColumnDef<R> => ({
  id,
  label,
  value,
  numeric,
  display: numeric
    ? (row) => {
        const raw = value(row);
        return formatValue(typeof raw === 'number' ? raw : null);
      }
    : undefined,
});

const surveysColumns: ColumnDef<Survey>[] = [
  column('date', 'Data', (row) => row.date),
  column('status', 'Būsena', (row) => STATUSES[row.status]),
  column('municipality', 'Savivaldybė', (row) => municipalityLabel(row.municipality)),
  column('area', 'MPV', (row) => areaLabel(row.huntingArea)),
  column('route', 'Maršruto Nr.', (row) => row.track?.routeNumber ?? null),
  column('length', 'Ilgis, km', (row) => row.track?.length ?? null, true),
  column('temperature', 'Oro temperatūra, °C', (row) => row.airTemperature, true),
  column('snowed', 'Po snygio, val.', (row) => row.snowedHoursAgo, true),
  column('snow', 'Sniego storis, cm', (row) => row.snowThickness, true),
  column('footprints', 'Visi apskaitos pėdsakai', (row) => row.footprintsTotal, true),
];

const speciesColumns: ColumnDef<SpeciesRow>[] = [
  column('species', 'Rūšis', (row) => row.name),
  column('footprints', 'Pėdsakai', (row) => row.footprints, true),
  column('surveys', 'Apskaitos, kuriose aptikta', (row) => row.surveys, true),
  column('tracks', 'Maršrutai, kuriuose aptikta', (row) => row.tracks.size, true),
];

const municipalityColumns: ColumnDef<MunicipalityRow>[] = [
  column('municipality', 'Savivaldybė', (row) => row.name),
  column('done', 'Atliktos apskaitos', (row) => row.done, true),
  column('planned', 'Suplanuotos apskaitos', (row) => row.planned, true),
  column('tracks', 'Maršrutai', (row) => row.tracks.size, true),
  column('footprints', 'Pėdsakai', (row) => row.footprints, true),
];

export function tables(
  surveys: Survey[],
  summary: ReturnType<typeof summarize>,
  season: number,
): TableDef[] {
  return [
    {
      id: 'apskaitos',
      label: 'Apskaitos',
      rows: surveys,
      columns: surveysColumns,
      footnotes: [],
      csvName: `pedsakai-${season}-apskaitos`,
    },
    {
      id: 'rusys',
      label: 'Rūšys',
      rows: summary.species,
      columns: speciesColumns,
      footnotes: [],
      csvName: `pedsakai-${season}-rusys`,
    },
    {
      id: 'savivaldybes',
      label: 'Savivaldybės',
      rows: summary.places,
      columns: municipalityColumns,
      footnotes: [],
      csvName: `pedsakai-${season}-savivaldybes`,
    },
  ];
}
