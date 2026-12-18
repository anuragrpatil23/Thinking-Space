// The model part of the drawing kit, as one script. `thinkspc drawing build`
// puts it in a page that calls kit.model, with the model's data beside it; the
// kit's own `kit.model` hands over to it. It holds no three.js: the page
// passes its own.

import { createDrawingModelBlock, drawingModelNumbersBlock, readDrawingModelDataBlock, type DrawingModelOptions } from '../units/drawingModelBlock'

const part = {
  model: (name: string, o: DrawingModelOptions) => {
    const kit = (window as unknown as { kit?: { theme?: () => { dark: boolean; on: (f: (dark: boolean) => void) => void } } }).kit
    const theme = o.dark === undefined ? kit?.theme?.() : undefined
    const m = createDrawingModelBlock(readDrawingModelDataBlock(name), { ...o, dark: o.dark ?? theme?.dark })
    theme?.on((dark) => m.setTheme(dark))
    return m
  },
  numbers: (name: string, input?: string) => drawingModelNumbersBlock(readDrawingModelDataBlock(name), input),
}

export type DrawingModelPart = typeof part
;(window as unknown as { __thinkspcDrawingModel: DrawingModelPart }).__thinkspcDrawingModel = part
