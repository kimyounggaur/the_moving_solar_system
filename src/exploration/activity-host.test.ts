import { describe, it, expect } from 'vitest';
import { createActivityHost } from './activity-host';
const idle = {paused:false, journal:false,rulebookOpen:false,classroomOpen:false,kuiperOpen:false,beltOpen:false,jovianOpen:false};
describe('탐사 비행의 활동 전환',()=>{
  it('가려진 수업이나 숨겨진 탭을 표면 종료 직후 재생하지 않는다',async()=>{
    const host = createActivityHost();
    for (const activity of ['surface','rover-viewer'] as const) {
      await host.open(activity);
      expect(host.suspended).toBe(true);
      host.setHidden(true);
      host.close(activity);
      expect(host.paused).toBe(true);
      host.setHidden(false);
      expect(host.paused).toBe(false);
    }
    host.setBackground({...idle, journal:true, rulebookOpen:true, classroomOpen:true});
    expect(host.current).toBe('rulebook');
    host.setBackground({...idle,journal:true,classroomOpen:true});
    expect(host.current).toBe('journal');
    host.setBackground({...idle,classroomOpen:true});
    expect(host.suspended).toBe(true);
    host.setBackground({...idle,paused:true});
    expect(host.paused).toBe(true);
    expect(host.suspended).toBe(false);
  });
  it('저장이 끝나기 전에 다음 활동을 열지 않고 취소한 요청을 다시 살리지 않는다',async()=>{
    const host=createActivityHost();
    let save!:()=>void;
    await host.open('surface',{beforeClose:()=>new Promise<void>(resolve=>{save=resolve;})});
    const pending=host.open('rover-viewer');
    expect(host.current).toBe('surface');
    host.close('surface');
    save();await pending;
    expect(host.current).toBeNull();
    expect(host.paused).toBe(false);
  });
  it('저장 오류가 나면 기존 활동을 지킨다',async()=>{
    const host=createActivityHost();
    await host.open('surface',{beforeClose:async()=>{throw new Error('용량 부족');}});
    await expect(host.open('rover-viewer')).rejects.toThrow('용량 부족');
    expect(host.current).toBe('surface');
  });
});
