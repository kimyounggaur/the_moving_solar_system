export function createFlightKeyboard(now?:()=>number): {
  press(event: KeyboardEvent): boolean;
  release(code: string): void;
  clear(): void;
  read(): { forward: number; turn: number; lift: number };
};
export function isManualDirectionKey(event: KeyboardEvent): boolean;
export function attachCoachMenu(host: HTMLElement, start: (id: string) => void): void;
