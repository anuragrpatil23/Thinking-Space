// Shared types for the service layer.
// These mirror the Python backend response shapes.

// ── File Activity ──

export interface DayFile {
  path: string
  section: string
  size_bytes: number
  timestamp: string
}

export interface DayDetail {
  date: string
  created: DayFile[]
  modified: DayFile[]
  created_count: number
  modified_count: number
  sections: Record<string, { created: DayFile[]; modified: DayFile[] }>
}

export interface SectionDayEntry {
  date: string
  created: number
  modified: number
}

export interface SectionData {
  name: string
  created: number
  modified: number
}

export interface MonthData {
  year: number
  month: number
  days: Array<{ date: string; created: number; modified: number }>
  total_created: number
  total_modified: number
  sections: SectionData[]
  section_days: Record<string, SectionDayEntry[]>
}

export interface SectionMonthDay {
  date: string
  created: DayFile[]
  modified: DayFile[]
}

export interface SectionMonthData {
  section: string
  year: number
  month: number
  days: SectionMonthDay[]
  total_created: number
  total_modified: number
}

// ── Transcript Cleaner ──

export interface TranscriptOptions {
  heading_level: number
}

export interface CleanResult {
  success: boolean
  output_path: string | null
  preview: string
  message: string
}

// ── Format for Excalidraw ──

export interface FormatOptions {
  normalize_book: boolean
  strip_fences: boolean
  split_long_paragraphs: boolean
  join_lines: boolean
}

export interface FormatPreviewData {
  original: string
  formatted: string
  original_lines: number
  formatted_lines: number
}

export interface FormatResult {
  success: boolean
  output_path: string
  message: string
}
