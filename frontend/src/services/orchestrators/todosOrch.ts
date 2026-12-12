import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  toggleTodo as scanToggleTodo,
  createTodo as scanCreateTodo,
} from '@/services/lego_blocks/integrations/todoScannerBlock'
import { syncSingleFile } from './vaultSyncOrch'

export async function toggleTodo(filePath: string, lineNumber: number): Promise<void> {
  const fs = getVaultFS()
  await scanToggleTodo(fs, filePath, lineNumber)
  await syncSingleFile(filePath, fs)
}

export async function createTodos(
  folderPath: string,
  date: string,
  items: string[],
): Promise<{ output_path: string; items_added: number }> {
  const fs = getVaultFS()
  const result = await scanCreateTodo(fs, folderPath, date, items)
  await syncSingleFile(result.output_path, fs)
  return result
}
