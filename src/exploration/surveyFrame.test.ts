import { describe, expect, it } from 'vitest';
import { renderSurveyFrame } from './surveyFrame';

describe('survey frame ownership', () => {
  it('draws visible exterior before interactive cockpit and instrument previews', () => {
    const ship={visible:true};
    const order:string[]=[];
    renderSurveyFrame(ship,()=>{expect(ship.visible).toBe(true);order.push('world');},
      ()=>{order.push('cockpit','preview');});
    expect(order).toEqual(['world','cockpit','preview']);
  });

  it('excludes exterior and all decoration passes during acquisition and restores its previous visibility', () => {
    for(const visible of [true,false]){
      const ship={visible};
      renderSurveyFrame(ship,()=>expect(ship.visible).toBe(false));
      expect(ship.visible).toBe(visible);
    }
  });

  it('restores the exterior even on a failed acquisition render', () => {
    const ship={visible:true};
    expect(()=>renderSurveyFrame(ship,()=>{
      expect(ship.visible).toBe(false);
      throw new Error('capture failed');
    })).toThrow('capture failed');
    expect(ship.visible).toBe(true);
  });
});
