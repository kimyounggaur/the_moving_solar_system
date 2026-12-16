import { useCallback, useEffect, useRef, useState } from 'react';
import type { VehicleKind } from '../../cards';
import type { PilotInput } from '../../core/vehicles/state';
import type { Env } from '../../core/environment';

type Key = 'left'|'right'|'forward'|'back'|'up'|'down'|'brake'|'frontLeft'|'frontRight';
const keys:Record<string,Key> = {
  ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',
  KeyW:'forward',KeyA:'left',KeyS:'back',KeyD:'right',KeyR:'up',KeyF:'down',Space:'brake',
};
const buttons:Record<Key,[string,string]> = {
  left:['←','좌회전'],right:['→','우회전'],forward:['↑','전진'],back:['↓','후진'],
  up:['↑','오르기'],down:['↓','내리기'],brake:['■','제동'],frontLeft:['↖','좌전진'],frontRight:['↗','우전진'],
};

export function usePilot(active:boolean, vehicle:VehicleKind, jump:()=>void) {
  const held = useRef(new Map<string,Key>());
  const input = useRef<PilotInput>({});
  const [pressed,highlight] = useState<Key[]>([]);
  const jumpNow = useRef(jump);
  jumpNow.current=jump;
  const sync=useCallback(()=>{
    const values=new Set(held.current.values());
    input.current={
      throttle:Number(values.has('forward')||values.has('frontLeft')||values.has('frontRight'))-Number(values.has('back')),
      steer:Number(values.has('right')||values.has('frontRight'))-Number(values.has('left')||values.has('frontLeft')),
      vertical:Number(values.has('up'))-Number(values.has('down')),brake:values.has('brake'),
    };
    highlight([...values]);
  },[]);
  const clear=useCallback(()=>{held.current.clear();sync();},[sync]);
  const toggle=useCallback((id:string,key?:Key)=>{
    if(key&&active)held.current.set(id,key);
    else if(!held.current.delete(id))return;
    sync();
  },[active,sync]);
  useEffect(()=>{
    clear();
    if(!active)return;
    function down(e:KeyboardEvent){
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||!keys[e.code])return;
      if(e.target instanceof HTMLElement && e.target.closest('select, input, textarea, [contenteditable], summary'))return;
      if(e.code==='Space'&&e.target instanceof HTMLElement&&e.target.closest('button'))return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.code==='Space'&&vehicle==='hopper')jumpNow.current();
      else toggle(e.code,keys[e.code]);
    }
    const up=(e:KeyboardEvent)=>toggle(e.code);
    window.addEventListener('keydown',down,true);
    window.addEventListener('keyup',up,true);
    window.addEventListener('blur',clear);
    document.addEventListener('visibilitychange',clear);
    return ()=>{
      window.removeEventListener('keydown',down,true);
      window.removeEventListener('keyup',up,true);
      window.removeEventListener('blur',clear);
      document.removeEventListener('visibilitychange',clear);
    };
  },[active,vehicle,clear,toggle]);
  return {input,toggle,clear,pressed};
}

type Props = {
  pilot:ReturnType<typeof usePilot>; vehicle:VehicleKind; oneHand:boolean; big:boolean;
  toggleWing:()=>void; wingLocked:boolean; velocity:number; onVelocity:(v:number)=>void;
  onJump:(angle:number)=>void; onDust:()=>void; env:Env; onTool:()=>void;
};
export function Pad({pilot,vehicle,oneHand,big,toggleWing,wingLocked,velocity,onVelocity,onJump,onDust,env,onTool}:Props) {
  function button(id:Key){
    const [symbol,label]=buttons[id];
    return <button type="button" className="sx-hold" key={id}
      data-testid={id==='up'||id==='down'?'surface-'+id:'surface-drive-'+id} aria-pressed={pilot.pressed.includes(id)}
      aria-label={label}
      onPointerDown={event=>{
        if(event.button!==0)return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pilot.toggle('p'+event.pointerId,id);
      }}
      onPointerUp={e=>pilot.toggle('p'+e.pointerId)} onPointerCancel={e=>pilot.toggle('p'+e.pointerId)}
      onLostPointerCapture={e=>pilot.toggle('p'+e.pointerId)}
      onKeyDown={e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)pilot.toggle('keyboard'+id,id);}}}
      onKeyUp={e=>{if(e.code==='Space'||e.code==='Enter')pilot.toggle('keyboard'+id);}}
      onBlur={()=>pilot.toggle('keyboard'+id)}>
      <b aria-hidden="true">{symbol}</b><small>{label}</small>
    </button>;
  }
  const arrows = oneHand ? (['frontLeft','forward','frontRight'] as const) : (['left','forward','right'] as const);
  return <div className="sx-pad" role="group" aria-label="탐사선 조작">
    {vehicle==='wheeled'&&<>{arrows.map(button)}{button('back')}{button('brake')}<button data-testid="surface-dust" onClick={onDust}>흙 던지기</button></>}
    {vehicle==='rotor'&&<>{arrows.map(button)}{button('up')}{button('down')}<button disabled={wingLocked} aria-pressed={big} onClick={toggleWing}>큰 날개</button></>}
    {vehicle==='hopper'&&<>
      <label><span className="sx-sr">도약 속도</span><select value={velocity} onChange={e=>onVelocity(Number(e.target.value))}>
        {[.3,.5,1,2].map(value=><option key={value} value={value}>{value} m/s</option>)}
        {env.vEsc<50&&<option value={env.vEsc*1.05}>탈출 시험</option>}
      </select></label>
      <button data-testid="surface-hop" onClick={()=>onJump(90)}>제자리 뛰기</button>
      <button onClick={()=>onJump(45)}>앞으로 45°</button>
    </>}
    {vehicle==='lander'&&<button onClick={onTool}>시료 채취</button>}
    {vehicle==='probe'&&<button onClick={onTool}>강하 기록</button>}
  </div>;
}
