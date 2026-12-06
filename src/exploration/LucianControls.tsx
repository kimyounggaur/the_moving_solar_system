import React, {useId} from 'react';
import type {InstrumentId} from './types';
import {INSTRUMENTS} from './catalog';
import './lucian-controls.css';

// Both controls are controlled by the original observation state. No new game modes.
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
export function detent(x:number,y:number,count:number){
  const angle=clamp(Math.atan2(x,-y)*180/Math.PI,-135,135);
  return Math.round((angle+135)/270*(count-1));
}
export function InstrumentDial({instrument,choose,disabled,supported}:{instrument:InstrumentId;choose:(id:InstrumentId)=>void;disabled:boolean;supported:readonly InstrumentId[]}){
  const i=INSTRUMENTS.findIndex(item=>item.id===instrument),last=INSTRUMENTS.length-1, help=useId();
  const change=(n:number)=>{const next=INSTRUMENTS[clamp(n,0,last)];if(!disabled && next.id!==instrument)choose(next.id)};
  const point=(e:React.PointerEvent<HTMLDivElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
    if(Math.hypot(x,y)>rect.width*.13)change(detent(x,y,last+1));
  };
  return <details className="inst-disclosure lc-dial-panel">
    <summary>다이얼로 장비 선택</summary>
    <div className="lc-dial-layout">
      <div className="lc-dial" role="slider" tabIndex={disabled?-1:0} aria-disabled={disabled}
        aria-label="탐사 장비 다이얼" aria-describedby={help} aria-valuemin={1} aria-valuemax={last+1} aria-valuenow={i+1}
        aria-valuetext={INSTRUMENTS[i].name+(supported.includes(instrument)?'':' · 이 천체에서 사용 불가')}
        onPointerDown={e=>{if(disabled||e.button!==0||!e.isPrimary)return;e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);point(e);}}
        onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))point(e);}}
        onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
        onKeyDown={e=>{const n=({'ArrowRight':i+1,'ArrowUp':i+1,'ArrowLeft':i-1,'ArrowDown':i-1,'Home':0,'End':last} as Record<string,number>)[e.key];if(n!==undefined){e.preventDefault();e.stopPropagation();change(n);}}}>
        {INSTRUMENTS.map((item,n)=><i key={item.id} aria-hidden="true" data-on={n<=i} style={{transform:'rotate('+(-135+270*n/last)+'deg)'}}/>)}
        <span aria-hidden="true" style={{transform:'rotate('+(-135+270*i/last)+'deg)'}}/>
      </div>
      <div><small>장비 {i+1} / {last+1}</small><strong>{INSTRUMENTS[i].name}</strong><p id={help}>눈금을 누르거나 손잡이를 돌려 보세요. 방향키로 한 칸씩 이동합니다.</p></div>
    </div></details>;
}
export function ExposureRuler({ev,choose,disabled}:{ev:number;choose:(v:number)=>void;disabled:boolean}){
  const step=clamp(Math.round(ev*3),-3,3);
  const label=(ev>0?'+':'')+Number(ev.toFixed(2))+' EV';
  return <div className="lc-exposure"><output>{label}</output>
    <div className="lc-ruler" style={{'--stop':step} as React.CSSProperties}>
      <div className="lc-ticks" aria-hidden="true">{Array.from({length:13},(_,i)=><i key={i} data-major={i%3===0}/>)}</div>
      <b aria-hidden="true"/><input type="range" aria-label="광학 카메라 노출" aria-valuetext={label} min={-3} max={3} step={1} value={step} disabled={disabled}
        onChange={e=>choose(Number((Number(e.currentTarget.value)/3).toFixed(2)))} onDoubleClick={()=>{if(!disabled)choose(0);}}
        onKeyDown={e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))e.stopPropagation();}}/>
    </div><small>⅓스톱씩 조절 · 기본 노출은 0 EV</small></div>;
}
