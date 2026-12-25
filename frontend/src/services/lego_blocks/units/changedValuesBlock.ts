import { sameDataBlock } from '@/services/lego_blocks/units/sameDataBlock'

/**
 * Of a form's values, those that are not as they were when it opened. A form that saves every
 * field puts back what an agent, another window or another device changed while it was open.
 */
export function changedValuesBlock<V extends object>(was: object, values: V): Partial<V> {
  return Object.fromEntries(Object.entries(values).filter(([name, value]) => !sameDataBlock((was as Record<string, unknown>)[name], value))) as Partial<V>
}
