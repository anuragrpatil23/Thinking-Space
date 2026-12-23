import { ReceiptText } from 'lucide-react'
import { definePersonalTabBlock } from '@/components/kit/UIKit'

// STARTER: copy this folder to start a tab that takes files the person already has (statements,
// receipts, exports) and keeps what is in them. See docs/personal-tabs/STARTERS.md.
export default definePersonalTabBlock({
  id: 'starter-statements',
  label: 'Statements',
  icon: ReceiptText,
  description: 'Starter: files you already have. Drop a spreadsheet, a zip or a PDF, and its lines land in one table.',
  load: () => import('./StatementsTabOrch'),
  settings: () => import('./StatementsSettingsOrch'),
  accounts: () => import('./StatementsAccountsOrch'),
  order: 904,
})
