export { LANDING_CARDS, MOON, type LandingCard } from './landing-core.js';
export const EARTH: Readonly<{
  id: 'earth'; name: string; gm: number; radius: number; distance: number; diameter: number;
}>;
export const MASS_KG: 2000;
export const HULL_M2: 12;
export const CHUTE_M2: 900;
export function cardForSite(card:import('./landing-core.js').LandingCard,siteId:string):import('./landing-core.js').LandingCard;
