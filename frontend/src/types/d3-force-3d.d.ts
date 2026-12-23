// Minimal ambient types for d3-force-3d (ships no declarations): what the vault graph's layout uses
// of it (vaultGraphForcesBlock.ts).
declare module 'd3-force-3d' {
  type Force = (alpha: number) => void
  interface Simulation<N> {
    force(name: string, force: Force | null): Simulation<N>
    tick(iterations?: number): Simulation<N>
    stop(): Simulation<N>
  }
  interface CollideForce<N> extends Force {
    radius(r: number | ((node: N) => number)): CollideForce<N>
    strength(s: number): CollideForce<N>
    iterations(n: number): CollideForce<N>
  }
  interface LinkForce extends Force {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    id(of: (node: any) => string): LinkForce
  }
  interface ManyBodyForce extends Force { strength(s: number): ManyBodyForce }
  export function forceSimulation<N = unknown>(nodes?: N[]): Simulation<N>
  export function forceLink(links?: unknown[]): LinkForce
  export function forceManyBody(): ManyBodyForce
  export function forceCenter(x?: number, y?: number): Force
  export function forceCollide<N = unknown>(radius?: number | ((node: N) => number)): CollideForce<N>
}
