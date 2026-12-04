/* Types for the part of foliate's overlayer this app calls. The drawing
   functions are handed back to foliate through a `draw-annotation` event. */
export class Overlayer {
  static highlight(rects: unknown, options?: { color?: string }): SVGElement
  static underline(rects: unknown, options?: { color?: string; width?: number }): SVGElement
}
