import { describe, expect, it } from 'vitest';
import { nudgePhotoMarker, pointOnPhoto } from '../surface/ui/tools/photo-marker';

describe('surface photo keyboard marker', () => {
  it('starts at the center and moves in the same top-left coordinate space as a pointer', () => {
    expect(nudgePhotoMarker(undefined,'ArrowRight')).toEqual([55,50]);
    expect(nudgePhotoMarker([55,50],'ArrowDown',true)).toEqual([55,51]);
    expect(nudgePhotoMarker([55,51],'ArrowLeft')).toEqual([50,51]);
    expect(nudgePhotoMarker([50,51],'ArrowUp',true)).toEqual([50,50]);
  });

  it('rounds pointer positions and confines all markers to the photographed image', () => {
    expect(pointOnPhoto(-2,103)).toEqual([0,100]);
    expect(pointOnPhoto(49.8,18.2)).toEqual([50,18]);
    expect(nudgePhotoMarker([99,1],'ArrowRight')).toEqual([100,1]);
    expect(nudgePhotoMarker([99,1],'ArrowUp')).toEqual([99,0]);
    expect(nudgePhotoMarker([0,100],'ArrowLeft',true)).toEqual([0,100]);
    expect(nudgePhotoMarker([0,100],'ArrowDown',true)).toEqual([0,100]);
    expect(nudgePhotoMarker([50,50],'Tab')).toBeUndefined();
  });
});
