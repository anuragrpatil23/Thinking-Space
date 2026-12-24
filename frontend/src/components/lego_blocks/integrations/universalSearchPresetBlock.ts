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
  emptyClassName: 'rounded-lg px-3 py-4 text-sm text-muted-foreground',
  emptyMessage: 'No matches. Try another keyword.',
}

export const UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  dismissOnOutsideClick: true,
  closeOnSelect: true,
  inputWrapperClassName: 'ltm-shell-field-surface flex items-center gap-2 rounded-lg px-2.5',
  inputClassName: 'h-10 border-0 bg-transparent text-body shadow-none focus:ring-0',
  listClassName: 'max-h-[min(52vh,420px)] overflow-auto space-y-0 p-2',
  emptyClassName: 'rounded-lg px-3 py-4 text-sm text-muted-foreground',
  emptyMessage: 'No matches. Try another keyword.',
}

export const UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  showDropdown: false,
  dismissOnOutsideClick: false,
  closeOnSelect: false,
  inputClassName: 'h-8 pl-8 pr-2 text-label',
}

export const UNIVERSAL_SEARCH_PILL_FILTER_PRESET_BLOCK: UniversalSearchPresetKeysBlock<unknown> = {
  limit: 80,
  showDropdown: false,
  dismissOnOutsideClick: false,
  closeOnSelect: false,
  inputClassName: 'h-9 w-56 rounded-full pl-10 pr-4',
}
