/**
 * Render world geometry with the vessel omitted from acquisition frames.
 * The caller supplies both decorative passes together for interactive frames.
 */
export function renderSurveyFrame(
  ship: { visible: boolean },
  renderWorld: () => void,
  renderDecorations?: () => void,
) {
  const visible=ship.visible;
  try {
    if(!renderDecorations)ship.visible=false;
    renderWorld();
  } finally {
    ship.visible=visible;
  }
  renderDecorations?.();
}
