/* Types for the part of foliate's EPUB addresses the tests call. */
export interface CfiPart { index: number; id?: string; offset?: number }
export type ParsedCfi = CfiPart[][] & { parent?: CfiPart[][] }
export const fake: { fromIndex(index: number): string; toIndex(parts: CfiPart[] | undefined): number }
export function parse(cfi: string): ParsedCfi
export function fromRange(range: Range): string
export function toRange(doc: Document, parts: ParsedCfi): Range
export function joinIndir(...cfis: string[]): string
