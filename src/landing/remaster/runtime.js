import {loadAssets, limitedLoad} from './assets.js';
import {prepareGround} from './ground.js';

export function prepareRemaster(card, mobile, signal, ms) {
  return limitedLoad(signal,async active=>{
    const [assets,ground]=await Promise.all([
      loadAssets(card.id,mobile,active,'landing',card.siteId),
      card.vehicle==='probe' ? null : prepareGround(card.id,card.siteId,active),
    ]);
    if(!assets||active.aborted){assets?.dispose();return null;}
    return Object.assign(assets,{ground});
  },ms);
}
