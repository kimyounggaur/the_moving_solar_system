// No simulation ownership: a session guards the asynchronous handoff only.
export function createLandingSession(card, origin, trigger) {
  const controller = new AbortController();
  let transfer;
  return {
    id: globalThis.crypto?.randomUUID?.() ?? 'landing-' + Date.now() + '-' + Math.random().toString(36).slice(2),
    bodyId: card.id, siteId: card.siteId, origin, trigger, signal: controller.signal,
    cancel() { controller.abort(); },
    accept(payload) {
      if (controller.signal.aborted || transfer || payload?.card?.id !== card.id || payload?.card?.siteId !== card.siteId ||
          payload?.sessionId !== this.id || !Number.isSafeInteger(payload.attempt) || payload.attempt < 1) return false;
      if (payload.kind !== (card.vehicle === 'probe' ? 'gas-probe' : 'surface')) return false;
      if (payload.kind === 'gas-probe' ? payload.state?.result !== 'released' :
          !['soft','rough'].includes(payload.state?.result)) return false;
      transfer = Object.freeze({...payload, card, origin, state:Object.freeze({...payload.state})});
      return true;
    },
    get transfer() { return transfer; },
  };
}
