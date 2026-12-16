// Lucian UX/UI Prompt #438 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#438
import React from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { EVIDENCE_KIND_LABELS, EXPLORATION_FOCUS_LABELS, EXPLORATION_PANEL_TEXT as t } from './panel-text';
import { BODIES, INSTRUMENTS, SOURCES } from './catalog';
import { MARS_SEASONS_TEXT } from './mars-seasons-texts';
import { dipoleField, sunSide, spectralCandidate, spectrumValues, supportsSite, type Availability } from './instruments';
import { EarthLessonControls, EarthLessonReadout, EarthLessonSummary } from './EarthLessonPanel';
import type { Body, Feature, InstrumentId, Measurement, Settings, Vec3, WorldSample, MissionId, PressureLevel, Observation } from './types';
import { suggestedMagneticRecords } from './earthMagneticComparison';
import { isSessionObservation } from './journal';
import './instrument.css';
import {InstrumentDial, ExposureRuler} from './LucianControls';

export type InstrumentPanelProps = {
  instrument: InstrumentId;
  body: Body;
  world: WorldSample;
  settings: Settings;
  availability: Availability;
  returnLabel?: string;
  records?: readonly Observation[];
  photo?: Blob;
  resultId?: string;
  onOpenRecord?: (id:string)=>void;
  status: 'ready' | 'scanning' | 'result' | 'saved';
  progress: number;
  result: Measurement | null;
  onInstrument: (id: InstrumentId) => void;
  onSettings: (patch: Partial<Settings>) => void;
  onAim: (featureId: string) => void;
  onApproach: (featureId?: string) => void;
  onScan: () => void;
  onSave: () => void;
  onClose: () => void;
  onReplay: () => void;
  onJournal: () => void;
  onEarthEnter:()=>void;
  onMarsSunset:()=>void;
  onMarsSeasons:(trigger:HTMLButtonElement)=>void;
  onMarsMoons:(trigger:HTMLButtonElement)=>void;
  onPhobosTransit:(trigger:HTMLButtonElement)=>void;
  onDeimosLighting:(trigger:HTMLButtonElement)=>void;
  onDeimosSameSol:(trigger:HTMLButtonElement)=>void;
  onMoonPhases:(trigger:HTMLButtonElement)=>void;
  onIoVolcano:(trigger:HTMLButtonElement)=>void;
  onVenusProbe:(trigger:HTMLButtonElement)=>void;
  onTitanRain:(trigger:HTMLButtonElement)=>void;
  onJupiterMagnetic:(trigger:HTMLButtonElement)=>void;
  onEarthExit:()=>void;
  onEarthTrace:()=>void;
  onEarthPressure:()=>void;
  onPressureChange:(pressure:PressureLevel)=>void;
  onReturnInclination:()=>void;
  onEarthCompare:(mission:MissionId)=>void;
  busy: boolean;
  saving: boolean;
};

const NO_RECORDS: readonly Observation[] = [];
const MEASURE_LABEL: Record<InstrumentId,string> = {
  optical:'사진 찍기', thermal:'열 신호 측정', radar:'지형 단면 측정', spectrometer:'스펙트럼 측정',
  magnetometer:'현재 위치의 자기장 측정', particle:'현재 위치의 입자 측정', gravity:'물체 놓기 · 낙하 실험',
};

function PhotoPreview({photo}: {photo:Blob}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    const objectUrl=URL.createObjectURL(photo);
    setUrl(objectUrl);
    return ()=>URL.revokeObjectURL(objectUrl);
  },[photo]);
  return url ? <img className="inst-photo-preview" src={url} alt="방금 촬영한 표적의 관측 사진"/> : null;
}

const ZOOM_STEPS = [1, 2, 4, 8];
const EXPOSURE_STEPS = [-1, 0, 1];
const HEIGHT_STEPS = [1, 2, 5];
const valueFormat = new Intl.NumberFormat('ko-KR', { maximumSignificantDigits: 5 });
const showValue = (value: number | null | undefined) =>
  value != null && Number.isFinite(value) ? valueFormat.format(value) : t.missing;

function EquipmentImage({ asset, name, large = false }: { asset: string; name: string; large?: boolean }) {
  const size = large ? 180 : 42;
  return <img className={large ? 'inst-equipment-image' : 'inst-icon'} src={'/exploration/icons/' + asset.replace(/\.(glb|png)$/i, '') + '.png'}
    alt={large ? name + ' · ' + t.equipmentImage : ''}
    width={size} height={size} loading="lazy" />;
}

/** Indicator of the measured vector, in the fixed model XYZ axes rather than the camera. */
function LocalMagneticReadout({world}: {world: WorldSample}) {
  const position: Vec3 = [world.ship[0]-world.center[0],world.ship[1]-world.center[1],world.ship[2]-world.center[2]];
  const field = world.available ? dipoleField(world.bodyId,position,world.radius) : null;
  const arrow = useId();
  if (!field) return null;
  const [x,y,z]=field.direction;
  return <section className="inst-field-readout" aria-label="현재 위치 자기장 방향">
    <svg viewBox="0 0 80 80" role="img" aria-label="고정 기준계 XY 방향 바늘">
      <circle cx="40" cy="40" r="29" fill="#081721" stroke="#456776" />
      <path d="M40 11V69M11 40H69" stroke="#355664" strokeDasharray="2 3" />
      <text x="40" y="9" textAnchor="middle">Y</text><text x="75" y="43" textAnchor="middle">X</text>
      <defs><marker id={arrow} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#83e4eb" /></marker></defs>
      {Math.hypot(x,y)>.04 ? <line x1="40" y1="40" x2={40+x*25} y2={40-y*25} stroke="#83e4eb" strokeWidth="2" markerEnd={`url(#${arrow})`} /> : <circle cx="40" cy="40" r="4" fill="#83e4eb" />}
    </svg>
    <div><strong>현재 위치 자기장</strong><p>{sunSide(world)==='day'?'낮 쪽':'밤 쪽'} · 상대 세기 {field.magnitude.toExponential(2)}</p>
      <p className="inst-note">방향 X {x.toFixed(2)} · Y {y.toFixed(2)} · Z {z.toFixed(2)}</p>
    </div>
  </section>;
}

function EvidenceBadge({ kind }: { kind: Measurement['kind'] }) {
  return <span className="inst-evidence" data-kind={kind}>{EVIDENCE_KIND_LABELS[kind]}</span>;
}

function SourceCards({ ids }: { ids: readonly string[] }) {
  const cards = [...new Set(ids)].map(id => SOURCES[id]).filter(Boolean);
  return <details className="inst-disclosure">
    <summary>{t.sourceHeading} <span>{cards.length}</span></summary>
    {cards.length ? <ul className="inst-source-list">{cards.map(card =>
      <li key={card.id}>
        <EvidenceBadge kind={card.kind} />
        <a href={card.url} target="_blank" rel="noreferrer">{card.title}</a>
        <p className="inst-source-meta">{card.provider}{card.observedAt ? ' · ' + card.observedAt : ''}</p>
        <p>{card.description}</p>
      </li>)}</ul> : <p className="inst-note">{t.sourceAbsent}</p>}
  </details>;
}

type NumericSeries = NonNullable<Measurement['series']>[number];

function EquipmentPreview({ asset, name, observation = false }: { asset: string; name: string; observation?: boolean }) {
  const [angle, setAngle] = useState(30);
  return <div className="inst-equipment-visual">
    <canvas data-instrument-preview={asset} data-angle={angle} width={192} height={192}
      className="inst-equipment-3d" role="img" aria-label={name + ' · ' + t.equipmentImage} />
    {observation
      ? <img className="inst-equipment-image" src={'/exploration/previews/' + asset + '.webp'}
        alt={name + ' · ' + t.previewObservation} width={180} height={180} loading="lazy" />
      : <EquipmentImage asset={asset} name={name} large />}
    <label className="inst-rotation-control">
      <span>{t.equipmentRotation} · {angle}°</span>
      <input type="range" min={0} max={360} step={5} value={angle}
        onChange={event => setAngle(Number(event.currentTarget.value))}
        aria-label={t.equipmentRotation} aria-valuetext={angle + '°'} />
    </label>
  </div>;
}

function EquipmentDisclosure({ current, feature }: { current: typeof INSTRUMENTS[number]; feature?: Feature }) {
  const [choice, setChoice] = useState('equipment');
  const radioName = useId();
  const options: { key:string; asset:string; name:string; label:string }[] = [{key:'equipment', asset:current.asset, name:current.name, label:t.previewEquipment}];
  if(feature?.asset && feature.asset !== current.asset)
    options.push({key:'observation', asset:feature.asset, name:feature.name, label:t.previewObservation});
  if(current.id === 'gravity')
    options.push({key:'specimen', asset:'gravity_test_mass', name:t.previewSpecimenName, label:t.previewSpecimen});
  if(current.id === 'optical')
    options.push({key:'reticle', asset:'observation_reticle', name:t.previewReticle, label:t.previewReticle});
  const selected=options.find(item=>item.key===choice) ?? options[0];
  return <details className="inst-disclosure inst-equipment">
    <summary>{t.equipment}</summary>
    {options.length>1 && <div className="inst-preview-selector" role="group" aria-label={t.equipment}>
      {options.map(item=><label key={item.key}>
        <input type="radio" name={radioName} checked={selected.key===item.key} value={item.key} onChange={()=>setChoice(item.key)}/>
        {item.label}
      </label>)}
    </div>}
    <EquipmentPreview key={selected.asset} asset={selected.asset} name={selected.name} observation={selected.key!=='equipment'}/>
    {selected.key==='equipment' ? <p>{current.description}</p> : <>
      <p><EvidenceBadge kind="education_model"/> {selected.name}</p>
      <p className="inst-note">{t.previewDisclaimer}</p>
    </>}
  </details>;
}

function MeasurementChart({ measurement, instrument, series, markers = [] }: {
  measurement: Measurement; instrument: InstrumentId; series?: readonly NumericSeries[]; markers?: readonly number[];
}) {
  const id = useId();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const channels = (series?.length ? series : [{name: t.measuredSeries, unit: measurement.unit, values: measurement.values}])
    .map(channel => ({ ...channel, values: channel.values.map(n => n !== null && Number.isFinite(n) ? n : null) }));
  const count = Math.max(...channels.map(channel => channel.values.length));
  if (!count) return null;
  const unit = channels[0].unit;
  const numeric = channels.flatMap(channel => channel.values.filter((n): n is number => n !== null));

  const min = numeric.length ? Math.min(...numeric) : 0;
  const max = numeric.length ? Math.max(...numeric) : 1;
  const fixed = measurement.range && measurement.unit === unit && Number.isFinite(measurement.range[0]) &&
    Number.isFinite(measurement.range[1]) && measurement.range[1] > measurement.range[0];
  const asLine = instrument === 'spectrometer' || instrument === 'radar' || instrument === 'particle';
  const lower = fixed ? measurement.range![0] : Math.min(0, min);
  const upper = fixed ? measurement.range![1] : Math.max(0, max, lower + .00001);
  const span = upper - lower;
  const left = 47, right = 262, top = 19, bottom = 123;
  const seriesX = (i: number) => asLine ? left + (right - left) * (count === 1 ? .5 : i / (count - 1))
    : left + (right - left) * (i + .5) / count;
  const seriesY = (n: number) => bottom - (bottom - top) * Math.min(1, Math.max(0, (n - lower) / span));
  const baseline = seriesY(0);
  const chosen = Math.min(selectedIndex, count - 1);
  const label = (i: number) => measurement.labels[i] ?? String(i + 1);
  const points = Array.from({length: count}, (_, i) => i);
  const path = (values: readonly (number|null)[]) => values.reduce((segments, value, i) =>
    value === null ? segments : segments + ((i === 0 || values[i - 1] === null) ? ' M' : ' L') + seriesX(i) + ' ' + seriesY(value), '');
  const ticks = [lower, (lower + upper) / 2, upper];
  const xTicks = [...new Set([0, Math.floor((count - 1) / 2), count - 1])];
  const title = series?.length === 1 ? series[0].name : t.chart;
  const colors = ['#79dde6', '#ffce87', '#a99cff', '#95e2a9'];

  return <section className="inst-chart" aria-labelledby={id + '-title'}>
    <h3 id={id + '-title'}>{title}</h3>
    <p className="inst-note">{t.unit} · {unit || t.unitNone}</p>
    {channels.length > 1 && <ul className="inst-chart-legend" aria-label={t.chart}>
      {channels.map((channel, j) => <li key={j}><span style={{borderColor: colors[j % colors.length], borderStyle:j%2 ? 'dashed' : 'solid'}} />{channel.name}</li>)}
    </ul>}
    <svg viewBox="0 0 282 153" role="img" aria-label={title + ' · ' + measurement.title}>
      {ticks.map((n, i) => <g key={i}>
        <line x1={left} y1={seriesY(n)} x2={right} y2={seriesY(n)} className="inst-chart-grid" />
        <text x={left - 6} y={seriesY(n) + 4} textAnchor="end">{showValue(n)}</text>
      </g>)}
      {markers.map((i, j) => i >= 0 && i < count && <g key={j} className="inst-feature-marker">
        <line x1={seriesX(i)} y1={top - 2} x2={seriesX(i)} y2={bottom} />
        <text x={seriesX(i)} y={top - 6} textAnchor="middle">{j + 1}</text>
      </g>)}
      {channels.map((channel, j) => <g key={j} style={{color: colors[j % colors.length]}}>
        {asLine && <path d={path(channel.values)} className="inst-chart-line" fill="none" strokeDasharray={j%2 ? '5 3' : undefined} />}
        {channel.values.map((v, i) => v === null
          ? <g key={i} stroke="#adbac9" strokeWidth={1.2} transform={'translate(' + seriesX(i) + ', ' + (bottom - 4) + ')'}>
            <path d="M -2 -2 L 2 2 M -2 2 L 2 -2" />
          </g>
          : asLine
            ? <circle key={i} cx={seriesX(i)} cy={seriesY(v)} r={i === chosen ? 4.5 : count > 24 ? 1.5 : 2.6} className={i === chosen ? 'inst-chart-active' : 'inst-chart-dot'} />
            : <rect key={i} x={seriesX(i) - Math.min(22, (right - left) / count * .34)} y={Math.min(baseline, seriesY(v))}
              width={Math.min(44, (right - left) / count * .68)} height={Math.max(1, Math.abs(baseline - seriesY(v)))}
              rx={2} className={i === chosen ? 'inst-chart-active' : 'inst-chart-bar'} />)}
      </g>)}
      {xTicks.map(i => <text key={i} x={seriesX(i)} y={143} textAnchor="middle">
        {label(i).length > 10 ? label(i).slice(0, 9) + '…' : label(i)}
      </text>)}
    </svg>
    <label className="inst-sample-select">
      <span>{t.chartSample}</span>
      <select value={chosen} onChange={event => setSelectedIndex(Number(event.currentTarget.value))} aria-label={title + ' · ' + t.chartSample}>
        {points.map(i => <option key={i} value={i}>{label(i)} · {channels.length === 1 ? showValue(channels[0].values[i]) : channels.map(c=>showValue(c.values[i])).join(' / ')}</option>)}
      </select>
    </label>
    <output className="inst-sample-output" aria-live="polite">
      <span>{label(chosen)}</span>
      {channels.map((channel,j)=><span key={j}>{channels.length>1 ? channel.name + ' · ' : ''}<strong>{showValue(channel.values[chosen])}</strong> {channel.values[chosen]!=null ? unit : ''}</span>)}
    </output>
    <details className="inst-disclosure">
      <summary>{t.chartData}</summary>
      <div className="inst-table-wrap">
        <table>
          <caption>{title} · {unit || t.unitNone}</caption>
          <thead><tr><th scope="col">{t.label}</th>{channels.map((channel,j)=><th key={j} scope="col">{channels.length===1 ? t.value : channel.name}</th>)}</tr></thead>
          <tbody>{points.map(i => <tr key={i}><th scope="row">{label(i)}</th>{channels.map((channel,j)=><td key={j}>{showValue(channel.values[i])}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  </section>;
}

function MeasurementVisuals({ measurement, instrument, markers }: { measurement: Measurement; instrument: InstrumentId; markers?: readonly number[] }) {
  const series=measurement.series;
  if(!series?.length)return <MeasurementChart measurement={measurement} instrument={instrument} markers={markers}/>;
  // Only spectra share a wavelength axis and unit with their reference curve.
  if(instrument==='spectrometer' && series.every(channel=>channel.unit===series[0].unit))
    return <MeasurementChart measurement={measurement} instrument={instrument} series={series} markers={markers}/>;
  return <>{series.map((channel,i)=><MeasurementChart key={i} measurement={measurement} instrument={instrument} series={[channel]}/>)}</>;
}

function SpectrumResult({ measurement, bodyId }: { measurement: Measurement; bodyId: string }) {
  const [indices, setIndices] = useState<readonly number[]>([-1, -1]);
  const [material, setMaterial] = useState<string>('');
  const [feedback, setFeedback] = useState('');
  const spectrum = spectrumValues(bodyId);
  if (!spectrum || spectrum.wavelengths.length !== measurement.values.length)
    return <MeasurementVisuals measurement={measurement} instrument="spectrometer" />;
  const { wavelengths, model } = spectrum;
  const samples = measurement.values;
  function bandFor(index: number) {
    const value = samples[index];
    if (value === null || !Number.isFinite(value)) return -1;
    return model.bands.findIndex(band => {
      if (Math.abs(wavelengths[index] - band.center) > band.width) return false;
      const shoulders = samples.filter((sample, i): sample is number => {
        const gap = Math.abs(wavelengths[i] - band.center);
        return sample !== null && Number.isFinite(sample) && gap > band.width * 1.35 && gap <= band.width * 3;
      });
      return shoulders.length > 0 && Math.max(...shoulders) - value! > band.depth * .3;
    });
  }
  function check() {
    const evidence = spectralCandidate(bodyId, wavelengths, samples);
    if (!evidence) { setFeedback(t.spectrumMissing); return; }
    const a = bandFor(indices[0]);
    const b = bandFor(indices[1]);
    if (a < 0 || b < 0 || a === b) { setFeedback(t.spectrumDistinct); return; }
    setFeedback(material === evidence ? t.spectrumCorrect : t.spectrumMismatch);
  }
  return <>
    <MeasurementVisuals measurement={measurement} instrument="spectrometer" markers={indices} />
    <section className="inst-chart inst-spectrum-exercise" aria-label={t.spectrumInterpret}>
      <h3>{t.spectrumInterpret}</h3>
      <p>{t.spectrumPrompt}</p>
      {indices.map((index, slot) =>
        <label className="inst-sample-select" key={slot}>
          <span>{t.spectrumMarkers[slot]}</span>
          <select aria-label={t.spectrumMarkers[slot]} data-testid={'spectrum-feature-' + slot} value={index}
            onChange={event => {
              const next = Number(event.currentTarget.value);
              setIndices(previous => previous.map((value, i) => i === slot ? next : value));
              setFeedback('');
            }}>
            <option value={-1}>{t.spectrumChoose}</option>
            {samples.map((value, i) => value !== null && Number.isFinite(value) &&
              <option key={i} value={i}>{measurement.labels[i]} · {showValue(value)}</option>)}
          </select>
          {index >= 0 && <small className="inst-note">{measurement.labels[index]} · {bandFor(index) < 0 ? t.spectrumFlat : t.spectrumDip}</small>}
        </label>)}
      <fieldset>
        <legend>{t.spectrumMaterial}</legend>
        <div className="inst-material-choices">
          {t.spectrumCandidates.map(choice =>
            <button type="button" key={choice} onClick={() => {setMaterial(choice); setFeedback('');}} aria-pressed={choice === material}>
              {choice}
            </button>)}
        </div>
      </fieldset>
      <button type="button" disabled={indices.some(index => index < 0) || !material}
        onClick={check} data-testid="spectrum-check">{t.spectrumCheck}</button>
      {feedback && <p className={'inst-spectral-feedback' + (feedback === t.spectrumCorrect ? ' inst-spectrum-ok' : '')}
        role="status" data-testid="spectrum-feedback">{feedback}</p>}
    </section>
  </>;
}

function InstrumentSettings({ instrument, body, world, settings, onSettings, onReplay, busy }: Pick<InstrumentPanelProps,
  'instrument' | 'body' | 'world' | 'settings' | 'onSettings' | 'onReplay' | 'busy'>) {
  return <div className="inst-settings">
    {instrument === 'optical' && <details className="inst-disclosure inst-camera-settings" data-testid="optical-settings">
      <summary>촬영 설정</summary>
      <fieldset disabled={busy}>
        <legend>{t.zoom}</legend>
        <div className="inst-step-row">
          {ZOOM_STEPS.map(zoom => <button type="button" key={zoom} aria-pressed={settings.zoom === zoom} onClick={() => onSettings({ zoom })}>{zoom}×</button>)}
        </div>
      </fieldset>
      <p className="inst-note">{t.lensLimit}</p>
      <fieldset disabled={busy}>
        <legend>{t.focus}</legend>
        <div className="inst-step-row">
          {(Object.keys(EXPLORATION_FOCUS_LABELS) as Settings['focus'][]).map(focus =>
            <button type="button" key={focus} onClick={() => onSettings({ focus })} aria-pressed={settings.focus === focus}>{EXPLORATION_FOCUS_LABELS[focus]}</button>)}
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>{t.exposure}</legend>
        <ExposureRuler ev={settings.exposure} disabled={busy} choose={exposure=>onSettings({exposure})}/>
        <div className="inst-step-row">
          {EXPOSURE_STEPS.map(exposure => <button type="button" key={exposure} aria-pressed={settings.exposure === exposure} onClick={() => onSettings({ exposure })}>
            {exposure > 0 ? '+' : ''}{exposure} EV</button>)}
        </div>
      </fieldset>
    </details>}
    {instrument === 'thermal' && body.id !== 'sun' && <>
      <p className="inst-note">{t.thermalLegend}</p>
      <img className="inst-thermal-lut" src="/exploration/textures/thermal_relative_lut.png" alt="" width={256} height={16} />
      <div className="inst-thermal-ticks"><span>0 · {t.cold}</span><span>1 · {t.hot}</span></div>
    </>}
    {instrument === 'magnetometer' && body.instruments.includes('magnetometer') && <>
      <label className="inst-toggle">
        <input type="checkbox" checked={settings.globalField} disabled={busy}
          onChange={event => onSettings({globalField: event.currentTarget.checked})} />{t.globalField}
      </label>
      {settings.globalField && <p className="inst-note">{t.fieldLegend}</p>}
    </>}
    {instrument === 'gravity' && <>
      <fieldset disabled={busy}>
        <legend>{t.height}</legend>
        <div className="inst-step-row">
          {HEIGHT_STEPS.map(height => <button type="button" key={height} aria-pressed={settings.height === height} onClick={() => onSettings({height})}>{height} m</button>)}
        </div>
      </fieldset>
      <p className="inst-note">{t.initialHeight}</p>
    </>}
    {body.id === 'europa' && instrument === 'optical' && <>
      <label className="inst-toggle inst-toggle-hypothesis">
        <input type="checkbox" checked={settings.hypothesis}
          onChange={event => onSettings({hypothesis: event.currentTarget.checked})} />{t.hypothesis}
      </label>
      <p className="inst-note">{t.hypothesisNote}</p>
      <button type="button" className="inst-replay" disabled={!settings.hypothesis || !world.available || busy} onClick={onReplay}>{t.replay}</button>
      {settings.hypothesis && !world.available && <p className="inst-note">{t.replayRange}</p>}
    </>}
  </div>;
}

export function InstrumentPanel(props: InstrumentPanelProps) {
  const { instrument, body, world, settings, availability, status, progress, result, busy, onInstrument,
    onApproach, onAim, onSettings, onReplay, onScan, onSave, onClose, onJournal,
    onMarsSunset,onMarsSeasons,onMarsMoons,onPhobosTransit,onDeimosLighting,onDeimosSameSol,onMoonPhases,onIoVolcano,onVenusProbe,onTitanRain,onJupiterMagnetic,onEarthEnter,onEarthExit,onEarthTrace,onEarthPressure,onPressureChange,onReturnInclination,onEarthCompare } = props;
  const [expanded, setExpanded] = useState(true);
  const [tall, setTall] = useState(false);
  const [mobileToolList, setMobileToolList] = useState(false);
  const toolPicker=useRef<HTMLButtonElement>(null);
  const lesson=instrument==='magnetometer'&&body.id==='earth'&&Boolean(settings.earthLesson);
  useEffect(()=>{
    if(!lesson)setExpanded(true);
  },[lesson]);
  const current = INSTRUMENTS.find(item => item.id === instrument);
  const scanLabel = instrument === 'thermal' && body.id === 'sun' ? '가시광·극자외선 채널 보기' : MEASURE_LABEL[instrument];
  const sessionOnly = Boolean(props.resultId && isSessionObservation(props.resultId));
  const supportedHere = body.instruments.includes(instrument);
  const saving = props.saving && status === 'result';
  let statusText: string = t.ready;
  if (status === 'saved') statusText = sessionOnly ? '이 탭에만 보관됨' : t.saved;
  else if (saving) statusText = '일지에 저장 중';
  else if (status === 'result') statusText = t.result;
  else if (status === 'scanning') statusText = t.scanning;
  else if (!supportedHere) statusText = '천체 미지원';
  else if (instrument === 'optical') statusText = availability.ok ? '촬영 준비' : '광학 장비 활성 · 관측 조건 확인';
  else if (!availability.ok) statusText = availability.action === 'aim' ? '조준 필요' : '관측 조건 확인';
  const progressPercent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const aimedFeature = body.features.find(feature => feature.id === world.featureId);
  const local = instrument === 'magnetometer' || instrument === 'particle';
  const preferredTag = instrument === 'magnetometer' ? 'magnetosphere' : instrument === 'particle' ? 'particle' :
    instrument === 'gravity' ? 'gravity' : null;
  const sites = body.instruments.includes(instrument) ? body.features.filter(feature =>
    !feature.tags.includes('earth_lesson') && !feature.id.startsWith('mag_') && (preferredTag ? feature.tags.includes(preferredTag) : supportsSite(instrument, body.id, feature))) : [];
  const currentFeature = sites.find(feature => feature.id === world.featureId)?.id ?? sites[0]?.id ?? '';
  const panelId = useId();
  const selectedName = current?.name ?? instrument;

  const supported = INSTRUMENTS.filter(item=>body.instruments.includes(item.id));
  const others = INSTRUMENTS.filter(item=>!body.instruments.includes(item.id));
  const records = props.records ?? NO_RECORDS;
  const earthState = world.earthLesson;
  const earthMission = earthState?.experiment === 'pressure' ? 'earth-pressure' : 'earth-inclination';
  const comparisonId=earthState?.comparisonId;
  const earthRecords=useMemo(()=>{
    if (!lesson || !comparisonId) return [];
    const group=records.filter(record=>record.world?.earthLesson?.comparisonId===comparisonId);
    const chosen=new Set(suggestedMagneticRecords(earthMission,group,comparisonId));
    return group.filter(record=>chosen.has(record.id));
  },[records,lesson,comparisonId,earthMission]);

  let nextEarth: string | undefined;
  if (lesson && earthState && !earthState.moving && !earthState.transitioning && status !== 'result' && status !== 'scanning') {
    if (earthRecords.length===2) nextEarth='compare';
    else if (earthState.experiment==='pressure') {
      const previous=earthRecords[0]?.measurement.earthMagnetic;
      if (previous?.experiment==='pressure' && previous.pressureLevel===earthState.pressure) nextEarth=previous.pressureLevel==='high'?'normal':'high';
    } else {
      const remaining = earthRecords[0]?.featureId==='mag_equator'?'mag_north':'mag_equator';
      if (earthRecords.length && world.featureId===earthRecords[0].featureId) nextEarth=remaining;
      else if (world.featureId!=='mag_equator'&&world.featureId!=='mag_north') nextEarth=remaining;
    }
  }
  const nextAction=nextEarth ?? (status==='saved'?'journal':status==='result'?'save':availability.ok?'scan':availability.action);
  const prepareAction=nextAction==='approach'||nextAction==='aim'?nextAction:undefined;
  const prepareLabel=prepareAction==='approach'?t.approach:instrument==='radar'&&availability.reason.includes('10°')?'표면을 정면으로 조준':t.aim;
  const emphasis=(action:string)=>nextAction===action?'inst-main-action':undefined;
  const showRecord=()=>{
    if(status==='saved'&&props.resultId&&props.onOpenRecord) props.onOpenRecord(props.resultId);
    else onJournal();
  };
  const toolButton=(item:typeof INSTRUMENTS[number])=><button type="button" key={item.id}
    aria-pressed={item.id===instrument} data-testid={'instrument-tool-'+item.id} className="inst-tool-button"
    onClick={()=>{onInstrument(item.id);setMobileToolList(false);setExpanded(true);toolPicker.current?.focus();}}
    disabled={busy} title={item.description} aria-label={item.name+(body.instruments.includes(item.id)?'':' · '+t.toolDisabled)}>
    <EquipmentImage asset={item.asset} name={item.name}/><span>{item.name}</span>
    {!body.instruments.includes(item.id)&&<small>이 천체에서 사용 불가</small>}
  </button>;

  return <div className={'instrument-layer'+(lesson?' instrument-earth-active':'')}>
    {instrument === 'optical' && <div className="inst-lens-reticle" data-aimed={world.aimed && world.visible ? 'true' : 'false'} aria-hidden="true">
      <span/><span/><span/><span/><b/>
    </div>}
    <div className="inst-panel-shell" data-sheet={!expanded?'collapsed':tall?'large':'default'}>
    <div className={lesson?'inst-earth-column':'inst-ordinary-column'}>
    <aside className="inst-result-panel" aria-label={selectedName} data-testid="instrument-panel">
      <header className="inst-header">
        <div>
          <span className="inst-target">{body.name} · 장비 선택</span>
          <h2 className={expanded?'sr-only':undefined}>{selectedName}</h2>
          <nav className="inst-tool-nav" hidden={!expanded} aria-label={t.tools}
            onBlur={event=>{if(mobileToolList && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))setMobileToolList(false);}}
            onKeyDown={event=>{
              if(mobileToolList && event.key==='Escape' && !event.nativeEvent.isComposing) {
                event.preventDefault();event.stopPropagation();setMobileToolList(false);toolPicker.current?.focus();
              }
            }}>
            <button type="button" ref={toolPicker} className="inst-mobile-tool-toggle" aria-label={'장비 선택 · '+selectedName} aria-expanded={mobileToolList} aria-controls={panelId + '-tools'}
              onClick={() => setMobileToolList(open => !open)}>
              {current && <EquipmentImage asset={current.asset} name={current.name} />}
              <span>{selectedName}</span><span aria-hidden="true">{mobileToolList ? '▴' : '▾'}</span>
            </button>
            <div className={'inst-tool-list' + (mobileToolList ? ' inst-tool-list-open' : '')} id={panelId + '-tools'}>
              {supported.map(toolButton)}
              <details className="inst-other-tools inst-disclosure">
                <summary>전체 장비 {INSTRUMENTS.length}종</summary>
                <p className="inst-note">이 천체의 지원 장비 {supported.length}종은 위에 있어요. 다른 장비의 사용 조건도 살펴보세요.</p>
                {others.map(toolButton)}
              </details>
            </div>
          </nav>
          {lesson&&<EarthLessonSummary world={world}/>}
        </div>
        <button type="button" className="inst-fold" aria-expanded={expanded} aria-controls={panelId + '-content'}
          onClick={() => {setExpanded(open => !open);setMobileToolList(false);}}>{expanded ? '접기' : '펼치기'}</button>
        <button type="button" className="inst-close" onClick={onClose} aria-label={t.close} title={t.close}>×</button>
      </header>
      <section className="inst-panel-content" id={panelId + '-content'} hidden={!expanded}>
        <button type="button" className="inst-sheet-size" aria-pressed={tall} onClick={()=>setTall(old=>!old)}>{tall?'기본 높이로 줄이기':'자세히 펼치기'}</button>
        {lesson&&<EarthLessonControls returnLabel={props.returnLabel} nextAction={nextEarth} savedCount={earthRecords.length} world={world} globalField={settings.globalField} busy={busy} onApproach={onApproach} onTrace={onEarthTrace}
          onGlobal={()=>onSettings({globalField:!settings.globalField})} onPressure={onEarthPressure} onPressureChange={onPressureChange} onReturn={onReturnInclination} onExit={()=>{onEarthExit();setExpanded(true)}} onCompare={onEarthCompare}/> }
        {!lesson&&<div className="inst-observation-status" data-available={availability.ok}>
          <span className={'inst-state ' + (availability.ok ? 'inst-ok' : 'inst-unavailable')} data-testid={instrument==='optical'?'optical-status':undefined}>{statusText}</span>
          {current && <p className="inst-tool-description">{current.description}</p>}
          <p id={panelId + '-reason'}>{availability.reason}</p>
          {status==='ready' && availability.ok && <p className="inst-note">{t.pendingResult}</p>}
          {!supportedHere && <p className="inst-supported-targets">지원 천체 · {BODIES.filter(target => target.instruments.includes(instrument)).map(target => target.name).join(', ')}</p>}
        </div>}
        {result && <section className="inst-measurement" aria-label={t.resultHeading}>
          <h3>{t.resultHeading}</h3>
            <div className="inst-result-head"><EvidenceBadge kind={result.kind}/><strong>{result.title}</strong></div>
            {props.photo && instrument==='optical' && <PhotoPreview photo={props.photo}/>}
            {instrument==='spectrometer' && <p className="inst-note">교육용 합성 스펙트럼</p>}
            <p className="inst-measurement-summary">{result.summary}</p>
            {!!result.details.length && <dl className="inst-result-facts">
              {result.details.map((detail, i) => <div key={i}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}
            </dl>}
            {instrument === 'spectrometer'
              ? <SpectrumResult key={result.scenario + ':' + body.id} measurement={result} bodyId={body.id} />
              : <MeasurementVisuals key={result.scenario + ':' + result.title} measurement={result} instrument={instrument} />}
            <SourceCards ids={result.sourceIds} />
        </section>}
        {body.id==='earth'&&instrument==='magnetometer'&&!lesson&&<button className="inst-earth-enter" data-testid="earth-lesson-enter" disabled={busy} onClick={onEarthEnter}>지구 자기장 관측</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="mars-sunset-enter" disabled={busy||status==='scanning'} onClick={onMarsSunset}>착륙지에서 노을 보기</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="mars-seasons-enter" disabled={busy||status==='scanning'} onClick={event=>onMarsSeasons(event.currentTarget)}>{MARS_SEASONS_TEXT.entry}</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="mars-moons-enter" disabled={busy||status==='scanning'} onClick={event=>onMarsMoons(event.currentTarget)}>포보스는 왜 서쪽에서 뜰까?</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="phobos-transit-enter" disabled={busy||status==='scanning'} onClick={event=>onPhobosTransit(event.currentTarget)}>태양 앞을 지나는 포보스</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="deimos-lighting-enter" disabled={busy||status==='scanning'} onClick={event=>onDeimosLighting(event.currentTarget)}>같은 지형, 다른 빛</button>}
        {body.id==='mars'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="deimos-same-sol-enter" disabled={busy||status==='scanning'} onClick={event=>onDeimosSameSol(event.currentTarget)}>한 솔 뒤, 같은 현지 시각</button>}

        {body.id==='moon'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="moon-phases-enter" disabled={busy||status==='scanning'} onClick={event=>onMoonPhases(event.currentTarget)}>달의 모양 보기</button>}
        {body.id==='io'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="io-volcano-enter" disabled={busy||status==='scanning'} onClick={event=>onIoVolcano(event.currentTarget)}>화산 분출 관측</button>}
        {body.id==='jupiter'&&instrument==='magnetometer'&&<button className="inst-earth-enter" data-testid="jupiter-magnetic-enter" disabled={busy||status==='scanning'} onClick={event=>onJupiterMagnetic(event.currentTarget)}>목성의 자전 관측</button>}
        {body.id==='venus'&&instrument==='radar'&&<button className="inst-earth-enter" data-testid="venus-probe-enter" disabled={busy||status==='scanning'} onClick={e=>onVenusProbe(e.currentTarget)}>샛별호 보내기</button>}
        {body.id==='titan'&&instrument==='optical'&&<button className="inst-earth-enter" data-testid="titan-rain-enter" disabled={busy||status==='scanning'} onClick={event=>onTitanRain(event.currentTarget)}>안개 아래로 내려가기</button>}
        {!lesson&&supportedHere&&<section className="inst-point-section" aria-label={t.field}>
          <p>{local ? t.localSample : instrument === 'gravity' ? t.gravitySample : t.aimSample}</p>
          {sites.length > 0 && <label className="inst-point-select">
            <span>{t.field}</span>
            <select data-testid="observation-feature" value={currentFeature} onChange={event => onAim(event.currentTarget.value)} disabled={busy} aria-label={t.field}>
              {sites.map(feature => <option value={feature.id} key={feature.id}>{feature.name}</option>)}
            </select>
          </label>}
          <small className="inst-note">{local||instrument==='gravity'?'관측 위치':t.currentFeature} · {aimedFeature?.name ?? (local?'우주선 위치':t.unAimed)}</small>
          <div className="inst-location-actions">
            {currentFeature && !local && instrument!=='gravity' && prepareAction!=='aim' && <button type="button" className={emphasis('aim')} onClick={() => onAim(currentFeature)} disabled={busy}>{instrument==='radar'&&!availability.ok&&availability.reason.includes('10°')?'표면을 정면으로 조준':t.aim}</button>}
            {prepareAction!=='approach'&&<button type="button" onClick={() => onApproach(currentFeature || undefined)} disabled={busy}>{t.approach}</button>}
          </div>
        </section>}
        {lesson&&<EarthLessonReadout world={world}/>}
        {instrument === 'magnetometer' && body.instruments.includes('magnetometer') && (!lesson||world.earthLesson?.experiment==='inclination') && <LocalMagneticReadout world={world}/> }
        {!lesson&&<InstrumentSettings instrument={instrument} body={body} world={world} settings={settings} onSettings={onSettings} onReplay={onReplay} busy={busy} />}
        {status === 'scanning' && <div className="inst-progress" role="progressbar" aria-label={t.scanning} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
          <span style={{width: progressPercent + '%'}} /><b>{progressPercent}%</b>
        </div>}
        {!lesson && <InstrumentDial instrument={instrument} supported={body.instruments} disabled={busy || status==='scanning'} choose={onInstrument}/>}
        {current && <EquipmentDisclosure key={current.asset} current={current} feature={sites.find(site=>site.id===world.featureId)}/>}
      </section>
      <div className="inst-actions" hidden={!expanded}>
        {prepareAction&&<button type="button" className="inst-main-action" data-testid="instrument-prepare" disabled={busy}
          onClick={()=>prepareAction==='approach'?onApproach(currentFeature||undefined):onAim(currentFeature)}>{prepareLabel}</button>}
        <button type="button" hidden={Boolean(prepareAction)} onClick={onScan} disabled={busy || !availability.ok || status === 'scanning'} className={emphasis('scan')} data-testid="instrument-scan" aria-describedby={!lesson&&!availability.ok ? panelId+'-reason' : undefined} aria-label={status==='result'||status==='saved'?'다시 '+scanLabel:scanLabel}>
          {status==='scanning'?`측정 중 ${progressPercent}%`:status==='result'||status==='saved'?'다시 '+scanLabel:scanLabel}<kbd>R</kbd>
        </button>
        <button type="button" hidden={Boolean(prepareAction)} className={emphasis('save')} onClick={onSave} disabled={busy || !result || status !== 'result'} data-testid="instrument-save" aria-busy={saving} aria-label={saving||status==='saved'?statusText:t.save}>{status==='saved'||saving?statusText:t.save}<kbd>P</kbd></button>
        <button type="button" hidden={Boolean(prepareAction)} onClick={showRecord} data-testid="instrument-view-record" className={emphasis('journal')}>{status==='saved'?'저장한 기록 보기':t.journal}</button>
      </div>
      <div className="inst-live" role="status" aria-live="polite">{statusText}</div>
    </aside>
    </div>
    </div>
  </div>;
}
