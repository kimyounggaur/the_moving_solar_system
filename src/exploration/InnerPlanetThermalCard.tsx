import { useId, useState } from 'react';
import { heatCardRows, INNER_HEAT_TEXT as T, type HeatCardStep } from './innerPlanetThermal';
import { SOURCES } from './catalog';
import './innerPlanetThermal.css';

const STEPS:readonly HeatCardStep[]=[1,2,3];
const formatC=(value:number)=>(value<0?'−'+Math.abs(value):value)+' °C';
const spokenC=(value:number)=>value<0?'영하 '+Math.abs(value)+'도':value+'도';

export function InnerHeatCard() {
  const [step,setStep]=useState<HeatCardStep>(1);
  const group=useId();
  return <section className="inner-thermal-card" data-testid="inner-heat-card" aria-label={T.title}>
    <h4>{T.title}</h4>
    <fieldset className="inner-thermal-stages">
      <legend className="inner-thermal-sr">온도 비교 단계</legend>
      {STEPS.map((value,index)=><label key={value} className="inner-thermal-stage">
        <input type="radio" name={group} checked={step===value} data-testid={'inner-heat-step-'+value} onChange={()=>setStep(value)}/>
        <span>{T.steps[index]}</span>
      </label>)}
    </fieldset>
    <div className="inner-thermal-chart">
      {heatCardRows(step).map(row=><div key={row.planetId} className="inner-thermal-row" data-testid={'inner-heat-'+row.planetId}>
        <div className="inner-thermal-reading" role="img" aria-label={row.name+', '+T.stepNames[step-1]+', '+spokenC(row.celsius)}>
          <div className="inner-thermal-heading"><strong>{row.name}</strong><span>{formatC(row.celsius)} <small>({row.kelvin} K)</small></span></div>
          <div className="inner-thermal-track" aria-hidden="true">
            <i className={'inner-thermal-bar '+row.planetId} style={{width:(row.barLength*100)+'%'}}/>
          </div>
        </div>
        {row.range&&<div className="inner-thermal-range-block">
          <div className="inner-thermal-range-track" aria-hidden="true"><i className="inner-thermal-range" style={{left:(row.range.nightK/8)+'%',width:((row.range.dayK-row.range.nightK)/8)+'%'}}/></div>
          <div className="inner-thermal-range-labels"><span>{T.range[0]}</span><span>{T.range[1]}</span></div>
        </div>}
      </div>)}
    </div>
    <p aria-live="polite">{T.captions[step-1]}</p>
    <small>{T.footer}</small>
    <p className="inner-thermal-sources">{(['nssdc-mercury','nssdc-venus','nssdc-earth'] as const).map(id=>{
      const card=SOURCES[id];
      return card&&<a key={id} href={card.url} target="_blank" rel="noreferrer">{card.title}</a>;
    })}</p>
  </section>;
}
