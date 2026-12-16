import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { SurfaceBodyCard } from '../cards';
import textures from '../../texture-tiers.json' with { type: 'json' };

/** A nested native dialog keeps focus and Escape in the currently visible activity. */
export function Sheet({ title, children, onClose, wide = false }: {
  title:string; children:ReactNode; onClose:()=>void; wide?:boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  }, []);
  return <dialog ref={ref} className={'sx-sheet'+(wide?' sx-wide':'')} aria-label={title}
    onCancel={event=>{event.preventDefault();onClose();}}
    onKeyDown={event=>event.stopPropagation()} onKeyUp={event=>event.stopPropagation()}>
    <header className="sx-header"><h2>{title}</h2><button type="button" onClick={onClose}>닫기 ×</button></header>
    <div className="sx-content">{children}</div>
  </dialog>;
}

export function Planet({card}:{card:SurfaceBodyCard}) {
  const colors = {'--sx-ground':card.ground.base, '--sx-light':card.ground.light,
    '--sx-dark':card.ground.dark} as CSSProperties;
  const id=card.bodyId==='earth'?'earth_day':card.bodyId==='venus'?'venus_atmo':card.bodyId;
  const texture=textures.images.find(img=>img.id===id&&img.width===256)?.url ??
    (id==='titan'?'assets/system/tex/titan_haze.webp':id==='charon'||id==='pluto'?'assets/system/tex/'+id+'.webp':undefined);
  return <span aria-hidden="true" style={colors} data-planet={card.bodyId} className="sx-planet">
    <i>{texture&&<img alt="" loading="lazy" decoding="async" src={import.meta.env.BASE_URL+texture} onError={e=>{e.currentTarget.hidden=true;}}/>}</i>
  </span>;
}

export function duration(seconds:number) {
  if(seconds < 60) return seconds.toFixed(seconds < 10 ? 2 : 1)+'초';
  const total = Math.round(seconds);
  return [total >= 3600 ? Math.floor(total / 3600)+'시간' : '',
    total >= 60 ? Math.floor(total % 3600 / 60)+'분' : '', total % 60+'초'].filter(Boolean).join(' ');
}
