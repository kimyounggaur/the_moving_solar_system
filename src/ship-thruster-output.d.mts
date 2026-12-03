export type ThrusterId =
  | 'main-left' | 'main-right'
  | 'reverse-left' | 'reverse-right'
  | 'lift-left' | 'lift-right'
  | 'descent-left' | 'descent-right';
export type ThrusterOutput = Readonly<Record<ThrusterId, number>>;
export const THRUSTER_IDS: readonly ThrusterId[];
export function createThrusterOutput(): Record<ThrusterId, number>;
export function mixThrusterOutput(input: Partial<{forward:number;turn:number;lift:number}>, output: Record<ThrusterId, number>): Record<ThrusterId, number>;
