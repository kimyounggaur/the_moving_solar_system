/** Position relative to the photographed image, expressed as integer percentages. */
export type PhotoMarker = [number, number];

const percent = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function pointOnPhoto(x: number, y: number): PhotoMarker {
  return [percent(x), percent(y)];
}

/** Arrow keys move the marker; Shift allows one-percent adjustments. */
export function nudgePhotoMarker(marker: PhotoMarker | undefined, key: string, fine = false): PhotoMarker | undefined {
  const [x, y] = marker ?? [50, 50];
  const step = fine ? 1 : 5;
  switch (key) {
    case 'ArrowLeft': return pointOnPhoto(x - step, y);
    case 'ArrowRight': return pointOnPhoto(x + step, y);
    case 'ArrowUp': return pointOnPhoto(x, y - step);
    case 'ArrowDown': return pointOnPhoto(x, y + step);
    default: return undefined;
  }
}
