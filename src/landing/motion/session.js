import { validArrival } from '../remaster/arrival.js';
// No simulation ownership: a session guards the asynchronous handoff only.
export function createLandingSession(card, origin, trigger) {
  const controller = new AbortController();
  let transfer, attempt=1;
  return {
    id: globalThis.crypto?.randomUUID?.() ?? 'landing-' + Date.now() + '-' + Math.random().toString(36).slice(2),
    bodyId: card.id, siteId: card.siteId, origin, trigger, signal: controller.signal,
    cancel() { controller.abort(); },
    retry(next) {
      if(!controller.signal.aborted&&!transfer&&next===attempt+1)attempt=next;
    },
    accept(payload) {
      if (controller.signal.aborted || transfer || payload?.card?.id !== card.id || payload?.card?.siteId !== card.siteId ||
          payload?.sessionId !== this.id || !Number.isSafeInteger(payload.attempt) || payload.attempt !== attempt) return false;
      if (payload.kind !== (card.vehicle === 'probe' ? 'gas-probe' : 'surface')) return false;
      if (payload.kind === 'gas-probe' ? payload.state?.result !== 'released' :
          !['soft','rough'].includes(payload.state?.result)) return false;
      const {arrival, state}=payload;
      if(payload.kind==='surface' && (!Number.isFinite(state.speed) || state.speed<0 || state.speed>card.rough ||
        state.result!==(state.speed<=card.soft?'soft':'rough') || (card.mode==='dock' && state.locked!==true)))return false;
      if(arrival && (payload.kind!=='surface' || !validArrival(arrival,card) || arrival.origin!==origin ||
        arrival.sessionId!==this.id || arrival.attempt!==payload.attempt || arrival.speedMps!==state.speed ||
        arrival.result!==state.result || arrival.locked!==!!state.locked))return false;
      transfer = Object.freeze({...payload, card, origin, state:Object.freeze({...payload.state})});
      return true;
    },
    get transfer() { return transfer; },
  };
}
