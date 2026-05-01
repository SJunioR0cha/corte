/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GuttaPerchaType = 
  | 'Gutta Percha Normal'
  | 'Gutta Percha Microtipped Laranja'
  | 'Gutta Percha Microtipped'
  | 'Gutta Percha Branca'
  | 'Gutta Percha PRO'
  | 'Endoflow';

export type MovementType = 
  | 'Entrada'
  | 'Saída'
  | 'Trifilação'
  | 'Corte'
  | 'Refugo';

export interface Transaction {
  id?: string;
  guttaPerchaType: GuttaPerchaType;
  movementType: MovementType;
  weight: number; // For 'Corte', this represents the INPUT weight
  inputWeight?: number; // Redundant but clearer for Corte
  outputWeight?: number; // Sum of tips weights
  refugoWeight?: number; // inputWeight - outputWeight
  employeeId?: string;
  items?: { tipId: string, name: string, weight: number }[];
  notes?: string;
  date?: string; // Informative date (YYYY-MM-DD)
  lotNumber?: string;
  createdAt: Date | any; // Firestore Timestamp
  userId: string;
}

export interface Employee {
  id?: string;
  name: string;
  active: boolean;
  createdAt: Date | any;
}

export interface GuttaTip {
  id?: string;
  productName: string;
  name: string;
  guttaPerchaType: GuttaPerchaType;
  weight: number;
  observations?: string;
  status?: 'Ativa' | 'Inativa';
  createdAt: Date | any;
  updatedAt: Date | any;
}

export const GUTTA_PERCHA_TYPES: GuttaPerchaType[] = [
  'Gutta Percha Normal',
  'Gutta Percha Microtipped Laranja',
  'Gutta Percha Microtipped',
  'Gutta Percha Branca',
  'Gutta Percha PRO',
  'Endoflow'
];

export const MOVEMENT_TYPES: MovementType[] = [
  'Entrada',
  'Saída',
  'Trifilação',
  'Corte',
  'Refugo'
];
