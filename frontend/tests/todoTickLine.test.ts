import { expect, it } from 'vitest'

import { toggleTodo } from '@/services/lego_blocks/integrations/todoScannerBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

it('a tick changes the box and nothing else of its line', async () => {
  const vault = createMemoryVaultFsBlock()
  vault.files.set('todos.md', '# Lamps\r\n  - [ ]  the hall  \r\n- [x] the attic\r\n')
  await toggleTodo(vault.fs, 'todos.md', 2)
  await toggleTodo(vault.fs, 'todos.md', 3)
  expect(vault.files.get('todos.md')).toBe('# Lamps\r\n  - [x]  the hall  \r\n- [ ] the attic\r\n')
})
