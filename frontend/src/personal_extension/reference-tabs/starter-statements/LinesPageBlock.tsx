import { FileSpreadsheet, ReceiptText } from 'lucide-react'
import {
  DataStateBlock, DataTableBlock, EmptyStateBlock, TabPageBlock, formatTabCountBlock, formatTabDayBlock,
  formatTabNumberBlock, showTabErrorNoticeBlock, showTabNoticeBlock,
} from '@/kit/UIKit'
import { useTabSettingsBlock, type UseTabLogBlock } from '@/kit/DataKit'
import { saveTabWorkbookOrch, useOpenVaultFileBlock } from '@/kit/DocumentKit'
import { CHOICES, MADE, TAB, type lines } from './statementsBlock'

export default function LinesPageBlock({ kept, onAddFiles }: { kept: UseTabLogBlock<typeof lines.columns>; onAddFiles: () => void }) {
  const [choices] = useTabSettingsBlock(TAB, CHOICES)
  const openFile = useOpenVaultFileBlock()
  const newest = [...kept.rows].sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))

  const makeWorkbook = async () => {
    try {
      const { path } = await saveTabWorkbookOrch(TAB, MADE, 'Statement lines', [{
        name: 'Lines',
        freeze: { rows: 1 },
        // It prints as a list one page wide, with the headings on every page.
        print: { paper: 'A4', pagesWide: 1, repeatHeadings: true, footer: '&LStatement lines&RPage &P of &N' },
        columns: [
          { header: 'Date', kind: 'date' },
          { header: 'Account' },
          { header: 'Details' },
          { header: 'Amount', kind: 'number', grouping: choices.grouping === 'indian' ? 'indian' : undefined },
        ],
        rows: newest.map(line => [line.day, line.account, line.what, line.amount]),
      }])
      if (!path) throw new Error('The file could not be written.')
      showTabNoticeBlock({ text: 'Workbook made', tone: 'good', action: { label: 'Open', onClick: () => openFile(path) } })
    } catch (error) {
      showTabErrorNoticeBlock('Could not make the workbook', error)
    }
  }

  return (
    <TabPageBlock
      title="Lines"
      description="Every line of the files you brought in, newest first."
      meta={newest.length > 0 ? formatTabCountBlock(newest.length, 'line') : undefined}
      actions={[{ key: 'workbook', label: 'Make a workbook', icon: FileSpreadsheet, disabled: newest.length === 0, onClick: () => void makeWorkbook() }]}
    >
      <DataStateBlock
        status={kept.status}
        error={kept.error}
        onRetry={kept.reload}
        unreadable={kept.unreadable}
        isEmpty={newest.length === 0}
        empty={<EmptyStateBlock icon={ReceiptText} title="No lines yet" description="Bring in a statement: a spreadsheet, a zip or a PDF." action={{ label: 'Add files', onClick: onAddFiles }} />}
      >
        <DataTableBlock
          rows={newest}
          rowKey={line => line.id}
          dense
          columns={[
            { key: 'day', header: 'Date', cell: line => formatTabDayBlock(line.day), sortValue: line => line.day, width: '120px' },
            { key: 'what', header: 'Details' },
            { key: 'account', header: 'Account', width: '180px' },
            { key: 'amount', header: 'Amount', align: 'right', cell: line => formatTabNumberBlock(line.amount, 2, 2), sortValue: line => line.amount, formatValue: amount => formatTabNumberBlock(amount, 2, 2), width: '140px' },
          ]}
        />
      </DataStateBlock>
    </TabPageBlock>
  )
}
