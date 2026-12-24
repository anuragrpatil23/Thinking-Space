// What Google Drive wrote in its file is not the app's to drop: whose account it is, the key a shared one opens with.
import { expect, it } from 'vitest'
import { decodeGoogleDocDocumentBlock, encodeGoogleDocDocumentBlock } from '@/services/lego_blocks/integrations/googleDocDocumentCodecBlock'
import { decodeTableDocumentBlock, encodeTableDocumentBlock } from '@/services/lego_blocks/integrations/tableDocumentCodecBlock'

const BEFORE = JSON.stringify({ doc_id: 'one', resource_key: 'key', email: 'someone@example.com', url: 'https://docs.google.com/open?id=one' })
const bytes = new TextEncoder().encode(BEFORE)

it('a new title leaves the rest of a Google Doc file as it was', () => {
  const doc = decodeGoogleDocDocumentBlock('a.gdoc', { text: BEFORE })
  const next = JSON.parse(encodeGoogleDocDocumentBlock({ ...doc, descriptor: { ...doc.descriptor, title: 'New' } }, BEFORE).text)
  expect(next).toMatchObject({ ...JSON.parse(BEFORE), fileId: 'one', title: 'New' })
})

it('another document takes nothing of the old one along', () => {
  const doc = decodeGoogleDocDocumentBlock('a.gdoc', { text: BEFORE })
  const text = encodeGoogleDocDocumentBlock({ ...doc, descriptor: { kind: 'google_doc', fileId: 'two' } }, BEFORE).text
  expect(JSON.parse(text)).toEqual({ kind: 'google_doc', fileId: 'two' })
})

it('a cell typed in a Google Sheet file leaves the rest as it was', () => {
  const sheet = decodeTableDocumentBlock('a.gsheet', { text: BEFORE, bytes })
  expect(JSON.parse(encodeTableDocumentBlock('a.gsheet', sheet, bytes).text!)).toMatchObject({ resource_key: 'key', email: 'someone@example.com' })
})
