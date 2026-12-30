const PROFILES = Object.freeze([
  {quality:0,dprCap:1,cloudScale:0,viewSteps:0,lightSteps:0,stars:519},
  {quality:1,dprCap:1.25,cloudScale:0,viewSteps:0,lightSteps:0,stars:1627},
  {quality:2,dprCap:1.5,cloudScale:.375,viewSteps:8,lightSteps:1,stars:1627},
  {quality:3,dprCap:1.75,cloudScale:.5,viewSteps:16,lightSteps:3,stars:5044},
]);
export function createQuality({mobile=false,qualityLevel=0,volumeAllowed=false,reduced=false}={}){
  const initialLevel=reduced||qualityLevel>=5?0:mobile?1:qualityLevel>=2?1:volumeAllowed?3:2;
  let upper=initialLevel, level=upper, stage=0, time=0,lastChange=-Infinity,recoverSince=null,reason='';
  const history=[];
  function settings(){
    const p={...PROFILES[level],fallbackText:reason};
    if(!volumeAllowed||stage>=4){p.cloudScale=0;p.viewSteps=0;p.lightSteps=0;}
    else if(p.viewSteps){if(stage>=1)p.cloudScale=Math.min(p.cloudScale,.375);if(stage>=2)p.lightSteps=1;if(stage>=3)p.viewSteps=8;}
    if(stage>=5)p.noDecorative=true;
    return p;
  }
  function down(why,hard=false){
    reason=why;lastChange=time;recoverSince=null;
    if(hard){stage=4;level=Math.min(level,1);upper=level;return;}
    if(settings().viewSteps&&stage<4){stage++;return;}
    if(stage<5){stage=5;return;}
    level=Math.max(0,level-1);
  }
  return {
    settings,
    downgrade(why='간편 표현'){down(why,true);},
    sample(gapMs,frame={}){
      if(!Number.isFinite(gapMs)||gapMs<=0||gapMs>200||frame.paused||frame.hidden)return settings();
      time+=gapMs;
      if(time<1000)return settings();
      history.push({time,gap:gapMs});while(history.length&&history[0].time<time-12000)history.shift();
      const last=history.slice(-12);
      if(settings().viewSteps&&last.length===12&&last.filter(v=>v.gap>50).length>=10){down('연속 지연 · 간편 구름',true);return settings();}
      if(time-lastChange<2000)return settings();
      if(settings().viewSteps&&last.length===12&&last.filter(v=>v.gap>25).length>=8){down('구름 계산량 자동 감소');return settings();}
      const window=history.filter(v=>v.time>time-2000);
      if(window.length>0&&time-window[0].time>1800&&window.reduce((a,v)=>a+v.gap,0)/window.length>(mobile?33.3:22.2)){
        down('프레임 부담 · 간편 표현');return settings();
      }
      const enough=history.length>30&&time-history[0].time>11800;
      const gaps=history.map(v=>v.gap).sort((a,b)=>a-b);
      if(enough&&gaps.reduce((a,b)=>a+b,0)/gaps.length<20&&gaps[Math.floor(.95*(gaps.length-1))]<=25){
        recoverSince??=time;
        if((frame.hM<3000||frame.hM>9000)&&time-recoverSince>=12000){
          if(level<upper)level++;else if(stage>0)stage--;lastChange=time;recoverSince=time;reason='';
        }
      }else recoverSince=null;
      return settings();
    },
  };
}
