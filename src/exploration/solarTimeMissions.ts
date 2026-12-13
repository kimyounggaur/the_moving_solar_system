import { isSessionConclusion, isSessionObservation, listConclusions, listObservations,
  saveConclusion, saveObservation, type MissionConclusion } from './journal';
import { missionEvidence, validateMission } from './missions';
import { kstLabel, solarObservation, SOLAR_MISSIONS, type SolarTimeId, type SolarTimeInput } from './solarTimeEvidence';
import type { Observation } from './types';
import './solar-time-missions.css';

type Options={id:SolarTimeId;read():SolarTimeInput | null;restore?:(capture:SolarTimeInput)=>void};
const temporary='이번 화면에서만 보관해요. 저장 공간을 확인해 주세요.';

/** The same rows and validator back the journal and the three inline lessons. */
export function createSolarMission(root: HTMLElement, {id,read,restore}:Options) {
  const mission=SOLAR_MISSIONS.find(m=>m.id===id);
  if(!mission)throw new Error('Unknown solar-time mission');
  const options=mission.options;
  let records:Observation[]=[],picked:string[]=[],pending=true,closed=false,previous:MissionConclusion|undefined;
  let answer:number|undefined;
  const host=document.createElement('section');
  host.className='stellar-mission';
  host.dataset.mission=id;
  host.innerHTML=`<button type="button" data-capture>관측 저장</button>
    <p role="status" data-status>관측일지를 확인하고 있어요.</p>
    <fieldset data-records><legend>관측 두 개 비교하기</legend><div></div></fieldset>
    <p data-hint></p>
    <fieldset data-answer><legend></legend><div></div></fieldset>
    <button type="button" data-complete>결론 쓰기</button>
    <p data-result></p>`;
  root.replaceChildren(host);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>host.querySelector<T>(s)!;
  const capture=get<HTMLButtonElement>('[data-capture]');
  const complete=get<HTMLButtonElement>('[data-complete]');
  const choices=get<HTMLFieldSetElement>('[data-answer]');
  const pairs=get<HTMLFieldSetElement>('[data-records]');
  const feedback=get('[data-status]');
  const result=get('[data-result]');
  get('[data-answer] legend').textContent=mission.prompt;
  const answerName='st-'+id;
  function selected(){
    return picked.map(key=>records.find(r=>r.id===key)).filter((r):r is Observation=>!!r);
  }
  function refresh(){
    if(closed)return;
    const current=read();
    capture.disabled=pending || !current;
    const text=picked.length===0?'첫 관측 저장':picked.length===1?'두 번째 관측 저장':'새 관측 저장';
    if(capture.textContent!==text)capture.textContent=text;
  }
  function compare(){
    const evidence=missionEvidence(id,selected());
    pairs.disabled=pending;
    choices.disabled=pending || !evidence.ok;
    complete.disabled=choices.disabled || answer===undefined;
    get('[data-hint]').textContent=evidence.reason;
    for(const checkbox of pairs.querySelectorAll('input')) {
      checkbox.checked=picked.includes(checkbox.value);
      checkbox.disabled=!checkbox.checked && picked.length===2;
    }
    for(const radio of choices.querySelectorAll('input'))radio.checked=answer===+radio.value;
    result.textContent=previous ? (isSessionConclusion(id)?'임시 결론 · ':'저장한 결론 · ')+previous.explanation:'';
    refresh();
  }
  options.forEach((option,index)=>{
    const label=document.createElement('label'),radio=document.createElement('input');
    radio.type='radio';radio.name=answerName;radio.value=String(index);
    radio.onchange=()=>{answer=index;compare();};
    label.append(radio,option);
    get('[data-answer] div').append(label);
  });
  function drawRecords(){
    const list=get('[data-records] div');
    list.replaceChildren();
    for(const record of records) {
      const row=document.createElement('div'), label=document.createElement('label'),box=document.createElement('input');
      const sample=record.measurement.solarTime!;
      box.type='checkbox'; box.value=record.id;
      box.onchange=()=>{
        picked=picked.filter(key=>key!==record.id);
        if(box.checked)picked.push(record.id);
        answer=undefined;
        feedback.textContent='';
        compare();
      };
      const description=document.createElement('span');
      description.textContent=(isSessionObservation(record.id)?'임시 · ':'')+(sample.mode==='model'?'모형 · ':'')+kstLabel(sample.utcMs)+' · '+record.measurement.summary;
      label.append(box,description);
      row.append(label);
      if(restore) {
        const go=document.createElement('button');
        go.type='button';
        go.textContent='이때 보기';
        go.setAttribute('aria-label',kstLabel(sample.utcMs)+' 이때 보기');
        go.onclick=()=>{restore(structuredClone(sample));refresh();};
        row.append(go);
      }
      list.append(row);
    }
    pairs.hidden=records.length===0;
    compare();
  }
  async function initialize() {
    const [rows,answers]=await Promise.all([listObservations(),listConclusions()]);
    if(closed)return;
    records=rows.filter(r=>r.measurement?.solarTime?.id===id);
    previous=answers.find(c=>c.id===id && c.completed);
    picked=previous?.recordIds?.filter(key=>records.some(r=>r.id===key)).slice(0,2)??records.slice(0,2).map(r=>r.id);
    feedback.textContent=records.length?'저장한 관측을 다시 비교할 수 있어요.':'첫 번째 관측을 저장하세요.';
    pending=false;drawRecords();
  }
  capture.onclick=async()=>{
    const current=read();
    if(closed || pending || !current)return;
    pending=true;compare();
    try{
      const row=solarObservation(id,current);
      const old=records.find(r=>r.id===row.id);
      if(old&&!isSessionObservation(old.id)){feedback.textContent='이미 기록한 관측이에요. 다른 날짜로 옮겨 보세요.';return;}
      const saved=await saveObservation(old??row);
      if(closed)return;
      if(!old)records.unshift(row);
      picked=[...picked.filter(key=>key!==row.id).slice(-1),row.id];
      answer=undefined;
      feedback.textContent=saved.persistent?'관측일지에 저장했어요.':temporary;
    }catch{feedback.textContent='관측값을 확인한 뒤 다시 저장하세요.';}
    finally{if(!closed){pending=false;drawRecords();}}
  };
  complete.onclick=async()=>{
    if(closed || pending || answer===undefined)return;
    const verdict=validateMission(id,selected(),answer);
    if(!verdict.ok){
      feedback.textContent=id==='seasonal-constellations'?'두 날짜의 반대쪽 별자리와 지구의 위치를 다시 비교하세요.':verdict.reason;
      get('[data-hint]').textContent=feedback.textContent;
      return;
    }
    const row={id,answer,recordIds:verdict.recordIds,explanation:options[answer],completed:true,updatedAt:new Date().toISOString()};
    pending=true;compare();
    try {
      const saved=await saveConclusion(row);
      previous=row;
      feedback.textContent=saved.persistent?'관측 두 개에 결론을 연결했어요.':temporary;
    } finally{if(!closed){pending=false;compare();}}
  };
  compare();
  void initialize();
  return {refresh,dispose(){closed=true;host.remove();}};
}
