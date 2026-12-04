import { useState } from 'react';
import { INNER_HEAT_SITES, TEMPERATURE_STAGES, temperatureComparison, kelvinToCelsius, type TemperatureStage, innerPlanetThermalRecord } from './innerPlanetThermal';
import type { Observation } from './types';
import './innerPlanetThermal.css';

// Celsius scale is explicitly linear, and the zero point is drawn to distinguish sub-zero temperatures.
const position=(celsius:number)=>Math.min(100,Math.max(0,100*(celsius+200)/700));
const formatC=(value:number)=>(value<0?'−'+Math.abs(value):value)+' °C';

export function InnerPlanetThermalCard({records,onObserve}:{records:readonly Observation[];onObserve?:(siteId:string)=>void}) {
  const [stage,setStage]=useState<TemperatureStage>(0);
  const rows=temperatureComparison(stage);
  const samples=records.map(innerPlanetThermalRecord);
  return <section className="inner-thermal-card" data-testid="inner-thermal-card" aria-label="수성·금성·지구 온도 비교">
    <h4>수성보다 뜨거운 금성</h4>
    <p>네 지점의 교육용 열 신호를 모으고 같은 0~1 범례로 비교하세요. 색이나 상대 신호는 실제 섭씨 온도를 직접 측정한 값이 아닙니다.</p>
    <div className="inner-thermal-samples" aria-label="관측한 열 신호">
      {INNER_HEAT_SITES.map(site=>{
        const recorded=samples.some(s=>s?.siteId===site.siteId);
        return <div key={site.siteId} className="inner-thermal-sample">
          <span>{site.label}</span>
          <strong>{recorded?site.expectedSignal.toFixed(2):'미기록'}</strong>
          {!recorded&&onObserve&&<button type="button" data-testid={'inner-thermal-observe-'+site.siteId} onClick={()=>onObserve(site.siteId)}>관측</button>}
          {recorded&&<small>기록됨</small>}
        </div>;
      })}
    </div>
    <div className="inner-thermal-stages" role="group" aria-label="온도 비교 단계">
      {TEMPERATURE_STAGES.map(({title},index)=><button type="button" key={title} aria-pressed={stage===index} data-testid={'inner-thermal-stage-'+index} onClick={()=>setStage(index as TemperatureStage)}>{title}</button>)}
    </div>
    <p aria-live="polite">{TEMPERATURE_STAGES[stage].description}</p>
    <div className="inner-thermal-chart" role="figure" aria-label="세 행성 온도 막대 · 섭씨">
      <div className="inner-thermal-axis" aria-hidden="true"><span>−200</span><span style={{left:`${position(0)}%`}}>0</span><span>500 °C</span></div>
      {rows.map(row=>{
        const x=position(row.celsius),zero=position(0);
        return <div key={row.id} className="inner-thermal-row" data-testid={'inner-thermal-'+row.id}>
          <div className="inner-thermal-heading"><strong>{row.label}</strong><span>{formatC(row.celsius)} <small>({row.temperatureK} K)</small></span></div>
          <div className="inner-thermal-track" aria-hidden="true">
            <i className="inner-thermal-zero" style={{left:`${zero}%`}}/>
            <i className={'inner-thermal-bar '+row.id} style={{left:`${Math.min(x,zero)}%`,width:`${Math.abs(x-zero)}%`}}/>
            {stage===2&&row.surfaceRangeK&&<i className="inner-thermal-range" style={{left:`${position(kelvinToCelsius(row.surfaceRangeK[0]))}%`,width:`${position(kelvinToCelsius(row.surfaceRangeK[1]))-position(kelvinToCelsius(row.surfaceRangeK[0]))}%`}}/>}
          </div>
          {stage===1&&<small>반사율 {(row.bondAlbedo*100).toLocaleString('ko-KR')}%</small>}
          {stage===2&&<small>②에서 ③으로 +{row.greenhouseK} K{row.surfaceRangeK&&` · 밤 ${formatC(kelvinToCelsius(row.surfaceRangeK[0]))} / 낮 ${formatC(kelvinToCelsius(row.surfaceRangeK[1]))}`}</small>}
        </div>;
      })}
    </div>
    {stage===2&&<p role="note">금성의 대기는 이산화탄소가 96.5%이고 표면 압력이 약 92 bar입니다. 온실 효과와 대기의 열 전달로 밤도 뜨겁습니다. 수성의 흰 범위선은 낮·밤의 대표 온도를 보여 줍니다.</p>}
    <small>① 식으로 계산한 교육 모형 · ②·③ NASA/NSSDC 대표값 · 수성 낮·밤 NASA 자료. °C 표시는 K에서 273.15를 빼고 반올림했습니다.</small>
    <p className="inner-thermal-sources"><a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/mercuryfact.html" target="_blank" rel="noreferrer">수성 자료</a> · <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/venusfact.html" target="_blank" rel="noreferrer">금성 자료</a> · <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html" target="_blank" rel="noreferrer">지구 자료</a></p>
  </section>;
}
