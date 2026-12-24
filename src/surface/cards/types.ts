export type VehicleKind = 'wheeled' | 'hopper' | 'rotor' | 'lander' | 'probe';
export const VEHICLE_LABELS: Record<VehicleKind, string> = {
  wheeled: '바퀴 탐사선', hopper: '도약 탐사선', rotor: '회전익 탐사선', lander: '고정 착륙선', probe: '대기 탐사정',
};
export const TASK_LABELS = {
  photo: '지형 촬영', spectra: '두 표적 분광', radar: '레이더 측선', fall: '낙하 시간 재기',
  environment: '환경 측정', delay: '명령 지연 재기', dust: '흙 던지기', hop: '제자리 뛰기',
  flight: '회전익 비행', bump: '둔덕 넘기', sample: '시료 분석', descent: '대기 강하',
};
export type SurfaceTaskId = keyof typeof TASK_LABELS;
export type TerrainSpec =
  | {kind:'recipe'; recipe:string; seed:number; sizeM:readonly [number,number]}
  | {kind:'dem'; patch:string; cellM:number; datum:string; sha256:string}
  | {kind:'dem+detail'; patch:string; cellM:number; datum:string; sha256:string; detail:string; cellXM?:number};

export type SurfaceSite = {
  id:string; name:string; label:string;
  latDeg:number|null; lonDeg:number|null; assumed:boolean; visited:boolean;
  sun:{azimuthDeg:number; altitudeDeg:number};
  skyFeature?:{name:string; azimuthDeg:number; altitudeDeg:number; diameterDeg:number};
  terrain:TerrainSpec; mapId:string; mapVersion:number;
  spawn:{x:number; z:number; headingDeg:number};
  tasks:readonly [SurfaceTaskId, SurfaceTaskId, SurfaceTaskId];
  taskLabels:readonly [string,string,string];
};
export type LandingData = {
  entryMs?:number;
  record?:{mission:string; year:number; sourceId:string; shares?:readonly [number,number,number]; peakG?:number; lines:readonly string[]};
};
export type SurfaceBodyCard = {
  bodyId:string; name:string; shortName:string;
  gmM3s2:number; radiusM:number;
  atmosphere:null|{
    pressureBar:number; densityKgM3:number; grainTerminalMs:number; label:string;
    sky:{top:string; horizon:string; fogDensity:number};
  };
  sunDistanceAu:number; solarDayHours:number;
  /** One-way light time, rounded for the 2026-12-11 UTC classroom scenario. */
  delaySeconds:number;
  power:'solar'|'rtg';
  families:readonly VehicleKind[];
  sites:readonly SurfaceSite[];
  realMissions:readonly {year:number|null; text:string; sourceId:string}[];
  notes:readonly string[]; sourceIds:readonly string[];
  landing?:LandingData;
  ground:{base:string; dark:string; light:string}; exposure:number;
  text:{briefTitle:string; description:string; duration:string; start:string};
};
