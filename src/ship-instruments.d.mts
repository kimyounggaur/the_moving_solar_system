type NozzleId = 'main-left' | 'main-right' | 'reverse-left' | 'reverse-right' | 'lift-left' | 'lift-right' | 'descent-left' | 'descent-right';
export function createThrusterInstrument(parent: HTMLElement): {
  update(output?: Readonly<Partial<Record<NozzleId, number>>>, visible?: boolean): void;
  dispose(): void;
};
