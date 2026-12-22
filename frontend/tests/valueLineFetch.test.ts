import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, session: { fromPartition: () => ({}) } }))

import { parseValueLineIssuesBlock } from '../electron/src/lego_blocks/libraryValueLineBlock'

// The shape of the Research Center's PDF reports module (2026-10-23), trimmed:
// JSON around an HTML table, each issue linked twice (desktop and phone lists)
const row = (ticker: string, label: string, id: string) => `<tr><td class="alignLeft"><span class="icon-pdf-state"></span>`
  + `<a href="/secure/api/report?documentID=${id}&amp;format=PDF&amp;symbol=${ticker}" target="_blank">${label}</a></td>`
  + `<td class="alignLeft"><a href="/secure/api/report?documentID=${id}&amp;format=PDF&amp;symbol=${ticker}" target="_blank">Company</a></td></tr>`
const listing = (rows: string) => JSON.stringify({
  apps: [{ id: 'com_13_4', status: 'SUCCESS', data: {}, html: `<table><thead><tr><th>Date</th></tr></thead><tbody>${rows}${rows}</tbody></table>` }],
  inlineScripts: [],
})

describe('reading the Value Line issue list', () => {
  it('lists each issue once, newest first, with its document id', () => {
    const issues = parseValueLineIssuesBlock(listing(row('MU', 'Jun 19, 2026', '2185-B') + row('MU', 'Sep 18, 2026', '2185-A%2Ba')), 'MU')
    expect(issues).toEqual([
      { issueDate: '2026-09-18', key: '2185-A+a' },
      { issueDate: '2026-06-19', key: '2185-B' },
    ])
  })

  it('answers empty for a ticker with no reports, and null for any page that is not the module', () => {
    expect(parseValueLineIssuesBlock(listing(''), 'TQQQ')).toEqual([])
    expect(parseValueLineIssuesBlock('<html><form action="/login">', 'MU')).toBeNull()
    expect(parseValueLineIssuesBlock('{"apps":[]}', 'MU')).toBeNull()
  })

  it('ignores rows for another ticker', () => {
    expect(parseValueLineIssuesBlock(listing(row('MUX', 'Sep 18, 2026', 'A')), 'MU')).toEqual([])
  })
})
