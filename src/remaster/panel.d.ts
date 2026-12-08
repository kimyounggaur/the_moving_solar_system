export function openRemaster(options: {
  bodyId?: string | null;
  trigger?: HTMLElement | null;
  onClose?: () => void;
  initialAssetId?: string;
}): HTMLDialogElement;
