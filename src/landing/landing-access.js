// Single gate shared by the flight HUD and the landing launcher. Merely
// selecting or approaching a body does not enter a mission.
import { LANDING_CARDS } from './landing-cards.js';

export function landingCardForFlight({targetId, anchorId, mode, blocked = false, opticalOpen = false, explorationEnabled = true}) {
  if (!targetId || targetId !== anchorId || mode < 1 || mode > 3 || blocked || opticalOpen) return null;
  const card = Object.hasOwn(LANDING_CARDS, targetId) ? LANDING_CARDS[targetId] : null;
  if (card && card.vehicle !== 'ship' && !explorationEnabled) return null;
  return card;
}
