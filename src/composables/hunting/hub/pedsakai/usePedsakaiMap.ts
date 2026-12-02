import { inject, onBeforeUnmount, onMounted, toRaw, watch, type Ref } from 'vue';
import Feature from 'ol/Feature';
import type OlMap from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import { boundingExtent } from 'ol/extent';
import MultiLineString from 'ol/geom/MultiLineString';
import Point from 'ol/geom/Point';
import VectorLayer from 'ol/layer/Vector';
import VectorTileLayer from 'ol/layer/VectorTile';
import { fromLonLat } from 'ol/proj';
import Cluster from 'ol/source/Cluster';
import VectorSource from 'ol/source/Vector';
import { Circle, Fill, RegularShape, Stroke, Style, Text } from 'ol/style';
import { huntingFootprintTracksServiceVT } from '@/utils';
import { S } from '@/utils/hunting/hub/strings';
import {
  BEARINGS,
  STATUS_STYLE,
  type Footprint,
  type SeasonData,
  type Status,
  type Survey,
} from '@/utils/hunting/hub/pedsakai/model';

const DETAIL_ZOOM = 12;
const ZOOM_TRANSITION = 250;
const speciesPalette = [
  '#7b327b',
  '#a64b00',
  '#1369a7',
  '#08735d',
  '#a02846',
  '#705511',
  '#3b54a3',
  '#375725',
  '#9c3d20',
  '#007074',
  '#5e4374',
  '#70434c',
];

export function footprintColors(records: Footprint[]) {
  // Use the entire season so the same species keeps its color through filter changes.
  const species = [...new Set(records.map((record) => record.animalId))].sort((a, b) => a - b);
  return new Map(
    species.map((id, i) => [id, speciesPalette[i] ?? `hsl(${(i * 137.5) % 360}, 65%, 35%)`]),
  );
}

export type Selection = { trackId: number } | { record: Footprint };

const routeStyle = (status: Status, selected = false) => {
  const { color, dash } = STATUS_STYLE[status];
  return [
    new Style({ stroke: new Stroke({ color: '#fff', width: selected ? 9 : 6 }) }),
    new Style({ stroke: new Stroke({ color, width: selected ? 6 : 3.5, lineDash: dash }) }),
  ];
};
const routeStyles = Object.fromEntries(
  Object.keys(STATUS_STYLE).map((key) => [
    key,
    [routeStyle(key as Status), routeStyle(key as Status, true)],
  ]),
) as Record<Status, Style[][]>;

function recordStyle(record: Footprint, color: string, detail: boolean) {
  const fill = new Fill({ color });
  const stroke = new Stroke({ color: '#fff', width: 1.5 });
  if (detail && record.direction) {
    return new Style({
      image: new RegularShape({
        fill,
        stroke,
        points: 3,
        radius: 8,
        rotation: (BEARINGS.indexOf(record.direction) * Math.PI) / 4,
        rotateWithView: true,
      }),
    });
  }
  return new Style({ image: new Circle({ radius: 6, fill, stroke }) });
}

function clusterStyle(size: number) {
  return new Style({
    image: new Circle({
      radius: 12 + Math.min(String(size).length - 1, 3) * 3,
      fill: new Fill({ color: '#344956' }),
      stroke: new Stroke({ color: '#fff', width: 2 }),
    }),
    text: new Text({
      text: String(size),
      font: 'bold 12px sans-serif',
      fill: new Fill({ color: '#fff' }),
    }),
  });
}

export function usePedsakaiMap(options: {
  data: Ref<SeasonData | null>;
  byTrack: Ref<MapByTrack>;
  records: Ref<Footprint[]>;
  colors: Ref<Map<number, string>>;
  selection: Ref<Selection | null>;
  showAll: Ref<boolean>;
  visible: Ref<boolean>;
  padding: Ref<number[]>;
  hasUrlPosition: () => boolean;
  answer: Ref<string>;
}) {
  const registry = inject<{ map?: OlMap; waitForLoaded: Promise<void>; centerMap?: () => void }>(
    'mapLayers',
  )!;
  const routeSource = new VectorSource<Feature<MultiLineString>>();
  const pointSource = new VectorSource<Feature<Point>>();
  const clusterSource = new Cluster({ source: pointSource, distance: 33 });
  const allRoutes = new VectorTileLayer({
    source: huntingFootprintTracksServiceVT.layer.getSource()!,
    style: new Style({ stroke: new Stroke({ color: 'rgba(77, 89, 107, 0.4)', width: 2 }) }),
    visible: false,
    zIndex: 21,
  });
  const routeLayer = new VectorLayer({
    source: routeSource,
    zIndex: 22,
    style: (feature) => {
      const selection = options.selection.value;
      const selected = selection && 'trackId' in selection && selection.trackId === feature.getId();
      return routeStyles[feature.get('status') as Status][selected ? 1 : 0];
    },
  });
  const points = new VectorLayer({
    source: pointSource,
    minZoom: DETAIL_ZOOM,
    zIndex: 24,
    style: (feature) => feature.get('detailStyle'),
  });
  const clusters = new VectorLayer({
    source: clusterSource,
    maxZoom: DETAIL_ZOOM,
    zIndex: 24,
    style: (feature) => {
      const members: Feature[] = feature.get('features');
      const count = members.length;
      if (count === 1) return members[0].get('pointStyle');
      if (!clusterStyles.has(count)) clusterStyles.set(count, clusterStyle(count));
      return clusterStyles.get(count);
    },
  });
  const clusterStyles = new Map<number, Style>();
  allRoutes.set('id', 'pedsakai-all-routes');
  routeLayer.set('id', 'pedsakai-routes');
  points.set('id', 'pedsakai-points');
  clusters.set('id', 'pedsakai-clusters');
  const layers = [allRoutes, routeLayer, points, clusters];
  let map: OlMap | undefined;
  let previousPadding: number[] | undefined;
  let disposed = false;
  let mapLabel = '';
  function labelMap(answer: string) {
    const target = map?.getTargetElement();
    if (!target) return;
    mapLabel = S.mapRegion(answer);
    target.setAttribute('role', 'region');
    target.setAttribute('aria-label', mapLabel);
  }
  watch(options.answer, labelMap);

  watch(
    [options.data, options.byTrack],
    ([data, byTrack]) => {
      routeSource.clear(true);
      routeSource.addFeatures(
        (data?.tracks ?? []).flatMap((track) => {
          const survey = byTrack.get(track.trackId)?.[0];
          if (!survey) return [];
          const feature = new Feature({
            geometry: new MultiLineString(
              track.lines.map((line) => line.map((coord) => fromLonLat(coord))),
            ),
            status: survey.status,
          });
          feature.setId(track.trackId);
          return [feature];
        }),
      );
    },
    { immediate: true },
  );

  watch(
    [options.records, options.colors],
    ([records, colors]) => {
      pointSource.clear(true);
      pointSource.addFeatures(
        records.map((record) => {
          const color = colors.get(record.animalId) ?? speciesPalette[0];
          return new Feature({
            geometry: new Point(fromLonLat(record.coordinates)),
            record,
            detailStyle: recordStyle(record, color, true),
            pointStyle: recordStyle(record, color, false),
          });
        }),
      );
    },
    { immediate: true },
  );
  watch(options.selection, () => routeLayer.changed());

  watch(
    [options.showAll, options.visible],
    ([showAll, visible]) => {
      allRoutes.setVisible(visible && showAll);
      [routeLayer, points, clusters].forEach((layer) => layer.setVisible(visible));
    },
    { immediate: true },
  );

  const hitLayers = (layer: unknown) =>
    layer === points || layer === clusters || layer === routeLayer;
  const hitOptions = { layerFilter: hitLayers, hitTolerance: 6 };
  const clearCursor = () => {
    const target = map?.getTargetElement();
    if (target) target.style.cursor = '';
  };
  function pointer(event: MapBrowserEvent<UIEvent>) {
    if (!map || !options.visible.value || event.dragging) return clearCursor();
    const target = map.getTargetElement();
    if (target)
      target.style.cursor = map.hasFeatureAtPixel(event.pixel, hitOptions) ? 'pointer' : '';
  }
  function click(event: MapBrowserEvent<UIEvent>) {
    if (!map || !options.visible.value) return;
    const hit = map.forEachFeatureAtPixel(
      event.pixel,
      (feature, layer) => ({ feature, layer }),
      hitOptions,
    );
    if (!hit) {
      options.selection.value = null;
      return;
    }
    const { feature, layer } = hit;
    if (layer === routeLayer) {
      options.selection.value = { trackId: feature.getId() as number };
      return;
    }
    const members: Feature<Point>[] =
      layer === clusters ? feature.get('features') : [feature as Feature<Point>];
    if (members.length === 1) {
      options.selection.value = { record: members[0].get('record') };
      return;
    }
    options.selection.value = null;
    const extent = boundingExtent(
      members.flatMap((item) => {
        const coord = item.getGeometry()?.getCoordinates();
        return coord ? [coord] : [];
      }),
    );
    map.getView().fit(extent, {
      maxZoom: DETAIL_ZOOM + 1,
      padding: [32, 32, 32, 32],
      duration: ZOOM_TRANSITION,
    });
  }

  watch(options.padding, (padding) => {
    const view = map?.getView();
    if (view) view.padding = padding;
  });
  onMounted(async () => {
    await registry.waitForLoaded;
    if (disposed || !registry.map) return;
    map = toRaw(registry.map);
    previousPadding = map.getView().padding;
    map.getView().padding = options.padding.value;
    layers.forEach((layer) => map?.addLayer(layer));
    labelMap(options.answer.value);
    map.on('singleclick', click);
    map.on('pointermove', pointer);
    map.getViewport().addEventListener('pointerleave', clearCursor);
    if (!options.hasUrlPosition()) registry.centerMap?.();
  });
  onBeforeUnmount(() => {
    disposed = true;
    clusterSource.setSource(null);
    if (!map) return;
    map.un('singleclick', click);
    map.un('pointermove', pointer);
    map.getViewport().removeEventListener('pointerleave', clearCursor);
    clearCursor();
    layers.forEach((layer) => map?.removeLayer(layer));
    map.getView().padding = previousPadding ?? [0, 0, 0, 0];
    const target = map.getTargetElement();
    if (target?.getAttribute('aria-label') === mapLabel) {
      target.removeAttribute('aria-label');
      target.removeAttribute('role');
    }
  });
}

type MapByTrack = Map<number, Survey[]>;
