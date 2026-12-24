// Shared time-axis presentation. Lesson rules supply all bands, dots and verdicts.
export const amount = (value, places = 1) => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: places });
export const minutesText = (value, places = 1) => `${amount(value, places)}분`;
export const signedText = (value, places = 1) => Math.abs(value) < .5 * 10 ** -places ? '0분' : `${minutesText(Math.abs(value), places)} ${value < 0 ? '일찍' : '늦게'}`;
export function bandText(low, high) {
  if (typeof low === 'object') ({low, high} = low);
  if (low >= 0) return `${amount(low)}~${minutesText(high)} 늦게`;
  if (high <= 0) return `${amount(Math.abs(low))}~${minutesText(Math.abs(high))} 일찍`;
  return `${signedText(low)}~${signedText(high)}`;
}
export const chanceOf = (overlap, width = 28) => width > 0 ? Math.min(1,Math.max(0,overlap/width)) : 0;
export const chanceWhy = (overlap, width = 28) => `띠 ${minutesText(width)} 중 ${minutesText(overlap)}이 겹쳐요`;
export const positionOf = (minute, extent = 21) => (minute + extent) / (extent * 2) * 100;
const bounded = v => Math.min(100, Math.max(0,v));
export function createTimeRuler({dots=false, glide=false, prefix='tr'} = {}) {
  const element=document.createElement('section');
  element.className='tr-ruler';
  element.setAttribute('aria-label','도착 시각 자');
  element.dataset.glide=String(glide);
  element.innerHTML=`<div class="tr-head"><span>← 일찍</span><strong>지구 칸 7분</strong><span>늦게 →</span></div>
    <div class="tr-track" aria-hidden="true"><div class="tr-axis"></div>
      ${[-14,-7,0,7,14].map(n=>`<span class="tr-tick" style="left:${positionOf(n)}%"><span>${n===0?'제때':minutesText(Math.abs(n))}</span></span>`).join('')}
      <div class="tr-earth"><span>🌍</span></div>
      <div class="tr-band tr-origin" hidden></div><div class="tr-band ce-band" id="${prefix}-band" hidden></div>
      <div class="tr-band tr-preview" id="${prefix}-preview" hidden></div>
      ${dots?`<div class="tr-points">${Array.from({length:28},()=>'<span class="tr-dot" hidden></span>').join('')}</div>`:''}
      <div class="tr-white" hidden></div><div class="tr-scan" hidden></div><span class="tr-off" id="${prefix}-band-off" hidden></span>
    </div><p class="tr-note" id="${prefix}-band-note" role="status"></p>`;
  const find = s=>element.querySelector(s);
  const band=find('.tr-band.ce-band'), origin=find('.tr-origin'), preview=find('.tr-preview'), off=find('.tr-off');
  const note=find('.tr-note'), points=[...element.querySelectorAll('.tr-dot')], white=find('.tr-white'), scan=find('.tr-scan');
  function drawBand(node,b){
    node.hidden=!b || b.high < -21 || b.low > 21;
    if(node.hidden)return;
    const left=bounded(positionOf(b.low)), right=bounded(positionOf(b.high));
    node.style.left=`${left}%`;node.style.width=`${Math.max(.7,right-left)}%`;
  }
  function drawMarker(node,value){
    node.hidden=!Number.isFinite(value)||value < -21||value > 21;
    if(!node.hidden)node.style.left=`${positionOf(value)}%`;
  }
  function draw(model={}){
    const b=model.band;
    drawBand(band,b);drawBand(origin,model.origin);drawBand(preview,model.preview);
    band.dataset.kind=model.kind||'wide';band.dataset.shifted=String(!!model.shifted);
    band.dataset.clear=String(model.kind==='clear');band.dataset.unknown=String(model.kind==='wide');
    points.forEach((node,i)=>{
      const p=model.points?.[i];
      drawMarker(node,p?.currentMin);
      if(p&&!node.hidden){node.dataset.originalHit=String(p.originalHit);node.dataset.hit=String(p.hit);}
    });
    drawMarker(white,model.whiteMin);drawMarker(scan,model.scanMin);
    const outside=b&&(b.low<-21||b.high>21);
    off.hidden=!outside;
    if(outside){const left=b.low<-21;off.textContent=left?'◀':'▶';off.style.left=left?'0':'auto';off.style.right=left?'auto':'0';}
    const value=(outside?`자 밖 · ${signedText((b.low+b.high)/2)} · `:'')+(model.note??'');
    if(note.textContent!==value)note.textContent=value;
  }
  return {element,draw};
}
