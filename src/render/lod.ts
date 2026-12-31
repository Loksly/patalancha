/** How much detail is worth drawing: by size on screen, never by anything the sim knows. */

/** Pixels one world unit takes at `distance`, with `height` pixels drawn through a lens of `fov` degrees. */
export const pixelsPerUnit = (height: number, fov: number, distance: number): number =>
  height / (2 * Math.tan((fov * Math.PI) / 360) * distance);

/** How far ahead of the flock a thing shows `pixels` tall, for a camera `up` above the water and `back` behind. */
export function aheadFor(pixels: number, tall: number, height: number, fov: number, up: number, back: number): number {
  const distance = (tall * pixelsPerUnit(height, fov, 1)) / pixels;
  return Math.sqrt(Math.max(0, distance * distance - up * up)) - back;
}

/** A line between two levels only moves when it has somewhere else to be, so nothing flickers across it. */
export const steady = (was: number, wanted: number): number => (Math.abs(wanted - was) > 3 ? wanted : was);

/** Past this many, nobody looks at them one by one. A margin keeps the choice from flickering. */
export const crowded = (was: boolean, n: number, from: number): boolean => n > (was ? from * 0.75 : from);
