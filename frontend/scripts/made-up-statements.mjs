#!/usr/bin/env node
// Made-up statements to drop on the starter "Statements" (docs/personal-tabs/STARTERS.md): a
// spreadsheet, a PDF, a zip of two, a zip that asks for a password, and a file that is not what
// its name says. Nobody's account; the same files every time.
//
//   node scripts/made-up-statements.mjs FOLDER
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

export const PASSWORD = 'made-up-pass'
const EVERYDAY = [
  ['2026-11-02', 'Rent', -1250], ['2026-11-03', 'Coffee', -3.4], ['2026-11-03', 'Coffee', -3.4],
  ['2026-11-12', 'Seeds and soil', -46.15], ['2026-11-27', 'Salary', 3120.5],
]
const SAVINGS = [['2026-11-28', 'From Everyday', 600], ['2026-11-30', 'Interest', 112345.67]]
const OCTOBER = [['2026-10-01', 'Rent', -1250], ['2026-10-19', 'Train to the coast', -38.2]]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const printedDay = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`
const money = (amount) => amount.toLocaleString('en-US', { minimumFractionDigits: 2 })

async function sheet(account, rows) {
  const book = new ExcelJS.Workbook()
  const page = book.addWorksheet('Statement')
  page.addRow(['Account', account])
  page.addRow([])
  page.addRow(['Date', 'Details', 'Amount'])
  for (const [day, what, amount] of rows) page.addRow([new Date(`${day}T00:00:00Z`), what, amount]).getCell(1).numFmt = 'dd/mm/yyyy'
  page.addRow([null, 'Total', rows.reduce((sum, row) => sum + row[2], 0)])
  return Buffer.from(await book.xlsx.writeBuffer())
}

const csv = (account, rows) => Buffer.from(['Account,' + account, 'Date,Details,Amount', ...rows.map((row) => row.join(','))].join('\n') + '\n')

/** One page of plain text, which is all a printed statement needs. */
function pdf(account, rows) {
  const put = (x, y, text) => `BT /F1 11 Tf ${x} ${y} Td (${text}) Tj ET`
  const words = [put(60, 760, 'Example Bank'), put(60, 735, `Account ${account}`), put(60, 700, 'Date'), put(160, 700, 'Details'), put(430, 700, 'Amount')]
  rows.forEach(([day, what, amount], at) => words.push(put(60, 678 - at * 18, printedDay(day)), put(160, 678 - at * 18, what), put(430, 678 - at * 18, money(amount))))
  const stream = words.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let file = '%PDF-1.4\n'
  const starts = objects.map((object, at) => { const start = file.length; file += `${at + 1} 0 obj\n${object}\nendobj\n`; return start })
  const table = file.length
  return Buffer.from(`${file}xref\n0 6\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`, 'latin1')
}

function zip(files, password) {
  const room = mkdtempSync(join(tmpdir(), 'made-up-statements-'))
  try {
    for (const [name, bytes] of files) writeFileSync(join(room, name), bytes)
    // -P stands on the command line, which is fine for a password that is in this file.
    return execFileSync('/usr/bin/zip', ['-q', '-X', ...(password ? ['-P', password] : []), '-', ...files.map(([name]) => name)], { cwd: room })
  } finally {
    rmSync(room, { recursive: true, force: true })
  }
}

/** Name and bytes of each file. */
export async function madeUpStatements() {
  return [
    ['Everyday November.xlsx', await sheet('Everyday 4417', EVERYDAY)],
    ['Savings November.pdf', pdf('Savings 9020', SAVINGS)],
    ['Both.zip', zip([['Everyday October.csv', csv('Everyday 4417', OCTOBER)], ['Everyday November.pdf', pdf('Everyday 4417', EVERYDAY)]])],
    ['Protected.zip', zip([['Savings October.csv', csv('Savings 9020', [['2026-10-31', 'Interest', 98.02]])]], PASSWORD)],
    ['Damaged.pdf', Buffer.from('%PDF-1.4\nThis file stopped halfway.')],
  ]
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2]
  if (!folder) { console.error('node scripts/made-up-statements.mjs FOLDER'); process.exit(1) }
  mkdirSync(folder, { recursive: true })
  for (const [name, bytes] of await madeUpStatements()) writeFileSync(join(folder, name), bytes)
  console.log(`Made-up statements are in ${resolve(folder)}. The password of Protected.zip is ${PASSWORD}.`)
}
