import type { Plan } from '../auth/index.js';

export const FREE_PLANT_LIMIT = 3;

export function canAddPlant(plan: Plan, currentPlantCount: number): boolean {
  return plan === 'premium' || currentPlantCount < FREE_PLANT_LIMIT;
}
