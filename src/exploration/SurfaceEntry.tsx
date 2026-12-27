import { Component, useEffect, useState, type ComponentProps } from 'react';
import surfaceUrl from 'virtual:surface-entry-url';
import { returnToOrigin } from '../surface/ui/probe-handoff';
import {retryableImport,retryEntry} from './retryable-import';
import './mars-surface/surface.css';
import '../surface/ui/expedition.css';
import '../surface/ui/comparison.css';
import '../surface/ui/landing.css';

type Module = typeof import('../surface/ui/SurfaceScreen');
type Props = ComponentProps<Module['default']>;
const load = retryableImport(
  ()=>retryEntry<Module>(surfaceUrl,0),
  attempt=>retryEntry<Module>(surfaceUrl,attempt),
);

function Status({mars,onBack,retry,returnLabel}:{mars:boolean;onBack:()=>void;retry?:()=>void;returnLabel:string}) {
  useEffect(()=>{
    const escape=(event:KeyboardEvent)=>{
      if(!event.defaultPrevented && event.key==='Escape'){event.preventDefault();onBack();}
    };
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[onBack]);
  return <section className="exploration-surface-loading" role="dialog" aria-modal="true" aria-label={mars?'화성 표면 주행':'표면 탐사'}>
    <h2>{mars?'예제로 분화구':'표면 탐사'}</h2>
    <p role="status">{retry?(mars?'화성 표면 화면을 열지 못했어요.':'탐사 화면을 열지 못했어요.'):'탐사 안내를 불러오는 중…'}</p>
    {retry&&<button onClick={retry}>다시 시도</button>}
    <button autoFocus onClick={onBack}>{returnLabel}</button>
  </section>;
}

function LoadScreen(props: Props) {
  const [View,setView]=useState<Module['default']|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    void load().then(module=>{if(active)setView(()=>module.default);})
      .catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[attempt]);
  return View ? <View {...props}/> :
    <Status returnLabel={returnToOrigin(props.landingOrigin)} mars={props.destination==='mars'} onBack={props.onBack}
      retry={failed?()=>{setFailed(false);setAttempt(n=>n+1);}:undefined}/>;
}

/** Leave the flight mounted and allow a clean return even on a renderer error. */
export class SurfaceEntry extends Component<Props> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    return this.state.failed
      ? <Status returnLabel={returnToOrigin(this.props.landingOrigin)} mars={this.props.destination==='mars'} onBack={this.props.onBack} retry={()=>this.setState({failed:false})}/>
      : <LoadScreen {...this.props}/>;
  }
}
