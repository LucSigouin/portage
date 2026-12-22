import type { BufferGeometry } from 'three';
import type { NodeTypeId } from '../../data/index.ts';
import type { FloraKind } from '../scatter.ts';

export type FieldNode = Exclude<NodeTypeId, 'attic'>;
export type FieldFlora = Exclude<FloraKind, 'reed'> | 'stone';
export function drawNode(id: FieldNode, spent: boolean): BufferGeometry;
export function drawFlora(kind: FieldFlora, variant?: number): BufferGeometry;
