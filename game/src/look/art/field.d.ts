import type { BufferGeometry } from 'three';
import type { NodeTypeId } from '../../data/index.ts';
import type { Builder } from '../b2/geo.js';
import type { FloraKind } from '../scatter.ts';

export type FieldNode = Exclude<NodeTypeId, 'attic'>;
export type FieldFlora = Exclude<FloraKind, 'reed'> | 'stone';
export function drawNode(id: FieldNode, spent: boolean, painted?: boolean): BufferGeometry;
export function drawFlora(kind: FieldFlora, variant?: number, painted?: boolean): BufferGeometry;

type GroundKind = 'scrub' | 'sedge' | 'reed';
export function drawGroundProp(builder: Builder, kind: GroundKind, variant: number): void;
export function groundScale(kind: GroundKind, variant: number): number;
export function drawReed(builder: Builder, x: number, z: number, height: number, rx: number, rz: number, seed: number, head: boolean, marsh?: boolean): void;
