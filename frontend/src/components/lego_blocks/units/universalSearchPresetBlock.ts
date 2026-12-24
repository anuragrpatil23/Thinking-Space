import type { UniversalSearchBlockProps } from '@/components/lego_blocks/integrations/UniversalSearchBlock'

type UniversalSearchPresetKeysBlock<T> = Pick<
  UniversalSearchBlockProps<T>,
  | 'limit'
  | 'showDropdown'
  | 'dismissOnOutsideClick'
  | 'closeOnSelect'
  | 'inputWrapperClassName'
  | 'inputClassName'
  | 'dropdownClassName'
  | 'listClassName'
  | 'emptyClassName'
  | 'emptyMessage'
>

export const UNIVERSAL_SEARCH_COMMAND_MODAL_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  dismissOnOutsideClick: false,
  closeOnSelect: false,
  inputWrapperClassName: 'ltm-shell-field-surface flex shrink-0 items-center gap-2 rounded-lg px-2.5',
  inputClassName: 'h-10 border-0 bg-transparent text-body shadow-none focus:ring-0',
  dropdownClassName: 'static z-auto mt-2 flex min-h-0 flex-col border-0 bg-transparent shadow-none',
  listClassName: '!max-h-none h-[min(84vh,44rem)] min-h-0 overflow-auto overscroll-contain space-y-0 p-2',
  emptyClassName: 'rounded-lg px-3 py-4 text-reading leading-5 text-muted-foreground',
  emptyMessage: 'No matches. Try another keyword.',
}

/** The same on a phone, where it is the whole screen: one line with the field and Cancel, and the list from there to the keyboard. */
export const UNIVERSAL_SEARCH_PHONE_SHEET_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  ...UNIVERSAL_SEARCH_COMMAND_MODAL_PRESET_BLOCK,
  inputWrapperClassName: 'bg-foreground/[0.06] flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5',
  inputClassName: 'h-11 border-0 bg-transparent text-lead shadow-none focus:ring-0',
  dropdownClassName: 'static z-auto mt-2 flex min-h-0 flex-1 flex-col rounded-none border-0 bg-transparent shadow-none',
  listClassName: '!max-h-none min-h-0 flex-1 overflow-auto overscroll-contain space-y-0',
}

export const UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  dismissOnOutsideClick: true,
  closeOnSelect: true,
  inputWrapperClassName: 'ltm-shell-field-surface flex items-center gap-2 rounded-lg px-2.5',
  inputClassName: 'h-10 border-0 bg-transparent text-body shadow-none focus:ring-0',
  listClassName: 'max-h-[min(52vh,420px)] overflow-auto space-y-0 p-2',
  emptyClassName: 'rounded-lg px-3 py-4 text-reading leading-5 text-muted-foreground',
  emptyMessage: 'No matches. Try another keyword.',
}

export const UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  showDropdown: false,
  dismissOnOutsideClick: false,
  closeOnSelect: false,
  inputClassName: 'h-8 pl-8 pr-2 text-label',
}
