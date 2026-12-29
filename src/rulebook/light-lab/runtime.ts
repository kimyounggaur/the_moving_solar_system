import { BODY_NAMES, LABS, LEVELS, comparisonBase, initialLab, labSummary, type LabId, type LabState, type SkyBody, type CloudBody, type TerrainMode, type FlightLayer } from './model';
import { labDiagram } from './diagram';
import { JEEZERO_MARKER_HEIGHT_M } from './game-height';
import './lab.css';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '', label = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (label) node.textContent = label;
  return node;
};
const control = (name: string, text: string) => {
  const node = make('button', name, text); node.type = 'button'; return node;
};

type LabMountOptions = { host: HTMLElement; signal: AbortSignal; onClose(): void };
/**
 * All lab conditions and view state belong to this mount. No game renderer,
 * record database or browser storage is accessed. Dispose and AbortSignal
 * also terminate temporary pointer-comparison and visibility listeners.
 */
export function mountLightLab(id: LabId, {host, signal, onClose}: LabMountOptions): () => void {
  const found = LABS.find(item=>item.id===id);
  if (!found || signal.aborted) return ()=>{};
  const definition = found;
  const lifetime = new AbortController();
  const events = { signal: lifetime.signal };
  const dispose = () => {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    signal.removeEventListener('abort', dispose);
    for(const picture of pictures.values())if(!picture.complete)picture.removeAttribute('src');
    pictures.clear();
    host.replaceChildren();
  };
  signal.addEventListener('abort', dispose, {once:true});
  let state = initialLab(id);
  let heldPointer: number|null = null;
  const refresh: (()=>void)[] = [];

  const panel = make('div','light-lab');
  panel.dataset.labId = id;
  panel.dataset.testid = 'light-lab-active';
  panel.dataset.kind = 'principle-model';

  const toolbar = make('div','light-lab-toolbar');
  const heading = make('h4','light-lab-title',definition.title);
  heading.tabIndex = -1;
  const done = control('light-lab-close','실험 닫기');
  done.dataset.testid='light-lab-close';
  done.addEventListener('click', onClose, events);
  toolbar.append(heading,done);

  const question = make('p','light-lab-question',definition.question);
  const modeLabel = make('p','light-lab-view-mode');
  const figure = make('figure','light-lab-figure');
  const drawing = make('div','light-lab-drawing');
  drawing.setAttribute('aria-hidden','true');
  const caption = make('figcaption','light-lab-caption');
  caption.textContent = definition.caption;
  const summary = make('p','light-lab-summary');
  summary.dataset.testid = 'light-lab-summary';
  figure.append(modeLabel,drawing,caption,summary);
  const layout = make('div','light-lab-layout');
  const options = make('div','light-lab-options');
  const announce = make('p','rb-status');
  announce.setAttribute('role','status');
  announce.setAttribute('aria-live','polite');
  announce.setAttribute('aria-atomic','true');

  // Captures are pre-rendered offline from the same game terrain, lighting,
  // atmosphere and shader modules; only the chosen lab's image set loads.
  // Failed or incomplete images show the equivalent static SVG model instead.
  const pictures = new Map<string,HTMLImageElement>();
  const captureKey = (shown: LabState): string|undefined => shown.id==='L01'
    ? 'l01-'+shown.body+'-'+(shown.effect?'on':'off')
    : shown.id==='L05' ? 'l05-mars-'+shown.mode : undefined;
  function preparePictures(keys: readonly string[]) {
    for (const key of keys) {
      const image=new Image(); image.decoding='async'; image.alt='';
      pictures.set(key,image);
      image.addEventListener('load',()=>render(false),events);
      image.addEventListener('error',()=>render(false),events);
      image.src='/rulebook/light-lab/'+key+'.webp';
    }
  }
  function displayState(): LabState { return heldPointer===null?state:comparisonBase(state); }
  function render(notify=false) {
    if(lifetime.signal.aborted)return;
    refresh.forEach(fn=>fn());
    const shown=displayState();
    const key=captureKey(shown), picture=key?pictures.get(key):undefined;
    const ready=!!(picture?.complete&&picture.naturalWidth>0);
    let summaryText=labSummary(shown);
    if(ready&&picture){
      if(drawing.firstElementChild!==picture)drawing.replaceChildren(picture);
      panel.dataset.kind='game-scene';
      if(shown.id==='L01'){
        caption.textContent='게임 장면 · 태양 고도 20° · 가까운/먼 수업용 표식 · 거리의 수평 성분';
        summaryText=BODY_NAMES[shown.body]+' · '+(shown.effect?'대기 효과 적용':'대기 효과 끔')+' · '+(shown.body==='moon'?'대기가 없어 전후가 같아요.':'가까운 표식과 먼 표식의 대비를 비교하세요.');
      }else if(shown.id==='L05'){
        caption.textContent='게임 장면 · 예제로 HiRISE 관측 기반 높이와 교육용 표면 결 · 높이선 간격 0.25 m';
        summaryText=labSummary(shown)+' · 표식 높이 '+JEEZERO_MARKER_HEIGHT_M.toFixed(2)+' m (게임 착륙선 기준 높이)';
      }
    }else{
      drawing.innerHTML=labDiagram(shown); // closed, typed dataset; no user-supplied HTML
      panel.dataset.kind='principle-model';
      caption.textContent=definition.caption+(picture?(picture.complete?' · 지금은 그림과 설명으로 비교할 수 있어요.':' · 같은 위치에서 찍은 두 장면을 준비하고 있어요.'):'');
    }
    modeLabel.textContent = 'effect' in shown ? (shown.effect ? '효과 적용' : '기본 보기') :
      shown.id==='L05' ? ({height:'높이선',base:'기본 지표',detail:'암석 결'} as const)[shown.mode] : '해의 고도 비교';
    summary.textContent=summaryText;
    if(notify)announce.textContent=summaryText;
  }
  function changeState(newState: LabState, notify=true) {
    heldPointer=null;
    state=newState;
    render(notify);
  }
  function selectGroup<T extends string|number>(name: string, values: readonly {value:T; label:string}[], current: ()=>T, pick: (value:T)=>void) {
    const group=make('fieldset','light-lab-fieldset');
    const legend=make('legend','',name);
    const row=make('div','light-lab-buttons');
    group.append(legend,row);
    for(const entry of values) {
      const b=control('',entry.label);
      b.dataset.labOption=String(entry.value);
      b.addEventListener('click',()=>pick(entry.value),events);
      refresh.push(()=>b.setAttribute('aria-pressed',String(entry.value===current())));
      row.append(b);
    }
    options.append(group);
    return group;
  }
  function labelledRange(name:string, min:number,max:number,step:number, read:()=>number, write:(value:number, notify:boolean)=>void, format:(v:number)=>string) {
    const group=make('fieldset','light-lab-fieldset');
    group.append(make('legend','',name));
    const valueText=make('output','light-lab-value');
    valueText.setAttribute('aria-hidden','true');
    const row=make('div','light-lab-range-row');
    const lower=control('', '−'), upper=control('','+');
    lower.setAttribute('aria-label', name+' 낮추기');
    upper.setAttribute('aria-label', name+' 높이기');
    const input=make('input');
    input.type='range'; input.min=String(min);input.max=String(max);input.step=String(step);
    input.setAttribute('aria-label',name);
    input.dataset.testid='light-lab-range';
    const clamped=(n:number)=>Math.min(max,Math.max(min,Math.round(n*100)/100));
    lower.addEventListener('click',()=>write(clamped(read()-step),true),events);
    upper.addEventListener('click',()=>write(clamped(read()+step),true),events);
    input.addEventListener('input',()=>write(clamped(input.valueAsNumber),false),events);
    input.addEventListener('change',()=>render(true),events);
    refresh.push(()=>{
      input.value=String(read());
      input.setAttribute('aria-valuetext',format(read()));
      valueText.textContent=format(read());
      lower.disabled=read()<=min;
      upper.disabled=read()>=max;
    });
    row.append(lower,input,upper);
    group.append(valueText,row);
    options.append(group);
  }
  function addComparison(label:()=>string) {
    const compare=make('div','light-lab-buttons light-lab-comparison');
    const effect=control('light-lab-effect','효과 켜기');
    effect.dataset.testid='light-lab-effect';
    const held=control('light-lab-hold','누르는 동안 기본 보기');
    held.dataset.testid='light-lab-hold';
    held.setAttribute('aria-label','누르는 동안 기본 보기. 키보드는 효과 선택 버튼으로 전환할 수 있어요.');
    function toggle() {
      if ('effect' in state)changeState({...state,effect:!state.effect});
      else if (state.id==='L05')changeState({...state,mode:state.mode==='base'?'detail':'base'});
    }
    effect.addEventListener('click',toggle,events);
    refresh.push(()=>{
      const on='effect' in state?state.effect:state.id==='L05'&&state.mode!=='base';
      effect.textContent=label();
      effect.setAttribute('aria-pressed',String(on));
      held.setAttribute('aria-pressed',String(heldPointer!==null));
    });
    const release=()=>{
      if(heldPointer===null)return;
      const old=heldPointer;heldPointer=null;
      if(held.hasPointerCapture(old))held.releasePointerCapture(old);
      render(true);
    };
    held.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0)return;
      heldPointer=event.pointerId;
      try {held.setPointerCapture(event.pointerId);} catch { /* pointerup/cancel on the window also restores */ }
      render(false);
    },events);
    for(const key of ['pointerup','pointercancel','lostpointercapture','blur'])held.addEventListener(key,release,events);
    for(const key of ['pointerup','pointercancel','blur'])window.addEventListener(key,release,events);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)release();},events);
    held.addEventListener('click',event=>{if(event.detail===0)toggle();},events);
    compare.append(effect,held);
    options.append(compare);
  }
  if(id==='L01') {
    addComparison(()=> '대기 효과');
    selectGroup<SkyBody>('천체',['moon','mars','titan'].map(k=>({value:k as SkyBody,label:BODY_NAMES[k as SkyBody]})),
      ()=>state.id==='L01'?state.body:'moon',body=>{if(state.id==='L01')changeState({...state,body});});
    options.append(make('p','light-lab-note','태양 고도 20° · 같은 카메라와 기준 표식'));
  } else if(id==='L02') {
    labelledRange('해의 고도',10,80,5,()=>state.id==='L02'?state.angle:20,(angle,notify)=>changeState({id,angle},notify),v=>v+'°');
    options.append(make('p','light-lab-note','1 m 막대 · 해의 방위 고정 · 평지'));
  } else if(id==='L03') {
    addComparison(()=> '구름 효과');
    selectGroup<CloudBody>('천체',['venus','jupiter'].map(k=>({value:k as CloudBody,label:BODY_NAMES[k as CloudBody]})),
      ()=>state.id==='L03'?state.body:'venus',body=>{if(state.id==='L03'&&body!==state.body)changeState({...state,body,level:0});});
    for(const body of ['venus','jupiter'] as const) {
      const levels=selectGroup(body==='venus'?'고도':'기압',LEVELS[body].map((value,i)=>({value:i,label:value+(body==='venus'?' km':' bar')})),
        ()=>state.id==='L03'?state.level:0,level=>{if(state.id==='L03')changeState({...state,level});});
      refresh.push(()=>levels.hidden=state.id!=='L03'||state.body!==body);
    }
  } else if(id==='L04') {
    addComparison(()=>state.id==='L04'&&state.layer==='thrust'?'분사 표시':'최근 이동');
    selectGroup<FlightLayer>('비교할 표시',[{value:'thrust',label:'분사 표시'},{value:'path',label:'최근 이동'}],
      ()=>state.id==='L04'?state.layer:'path',layer=>{if(state.id==='L04')changeState({...state,layer});});
    selectGroup('비행 시각',[0,1,2,3].map(value=>({value,label:value+'초'})),()=>state.id==='L04'?state.step:0,
      step=>{if(state.id==='L04')changeState({...state,step});});
  } else if(id==='L05') {
    addComparison(()=> '표면 효과');
    selectGroup<TerrainMode>('표면 표현',[{value:'height',label:'높이선'},{value:'base',label:'기본 지표'},{value:'detail',label:'암석 결'}],
      ()=>state.id==='L05'?state.mode:'detail',mode=>changeState({id,mode}));
    options.append(make('p','light-lab-note','관측 기반 높이와 교육용 표면 결의 구분'));
  } else {
    selectGroup('가림 상태',[{value:0,label:'완전 가림'},{value:1,label:'부분 가림'},{value:2.4,label:'이탈'}],
      ()=>state.id==='L06'?state.separation:1,separation=>{if(state.id==='L06')changeState({...state,separation});});
    labelledRange('중심 간격',0,2.4,.05,()=>state.id==='L06'?state.separation:1,(separation,notify)=>{
      if(state.id==='L06')changeState({...state,separation},notify);
    },v=>v.toFixed(2)+' R');
    addComparison(()=> '빛 번짐');
    options.append(make('p','light-lab-note','태양 반지름 R · 가림체 반지름 1.08 R'));
  }
  const reset=control('light-lab-reset','다시 보기');
  reset.dataset.testid='light-lab-reset';
  reset.addEventListener('click',()=>{
    changeState(initialLab(id),false);
    announce.textContent='이 실험의 조건을 처음으로 되돌렸어요. '+summary.textContent;
  },events);
  options.append(reset);
  layout.append(figure,options);
  const conclusion=make('p','light-lab-explanation',definition.explanation);
  panel.append(toolbar,question,layout,conclusion,announce);
  host.replaceChildren(panel);
  if(id==='L01')preparePictures(['moon','mars','titan'].flatMap(body=>['on','off'].map(effect=>'l01-'+body+'-'+effect)));
  if(id==='L05')preparePictures(['height','base','detail'].map(mode=>'l05-mars-'+mode));
  render();
  heading.focus({preventScroll:true});
  return dispose;
}
