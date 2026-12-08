/**
 * Camp things on the ground in the soft look (wave B): the model the table holds as `station/<id>` (a Blender model
 * that lands later is used with no code change), else today's coded drawing, which the soft look restyles into its
 * own colours like every coded mesh (`view.ts`, `restyle`). Either is fitted to the thing's footprint by
 * `look/stations.ts`, so what a walker bumps into is what shows.
 */
import * as THREE from 'three';
import { PLACEABLE_IDS } from '../../data/index.ts';
import type { PlaceableId } from '../../data/index.ts';
import { codedStation } from '../stations.ts';
import type { StationMaker } from '../stations.ts';
import type { ModelLibrary } from './models.ts';

/** The model table's id for a camp thing. */
export const stationModelId = (kind: PlaceableId): string => `station/${kind}`;

/** Every id the soft look asks the table for. */
export const STATION_MODEL_IDS: readonly string[] = PLACEABLE_IDS.map(stationModelId);

/** The soft look's maker: the model where the table has one, the coded drawing where it has none. */
export function softStations(library: Pick<ModelLibrary, 'get'>): StationMaker {
  return (kind) => {
    const model = library.get(stationModelId(kind));
    if (!model) return codedStation(kind);
    const group = new THREE.Group();
    group.name = `soft_${stationModelId(kind)}`;
    for (const part of model.parts) {
      part.material.userData.soft = true;
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.name = part.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  };
}
