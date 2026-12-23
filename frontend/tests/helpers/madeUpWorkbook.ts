import { XlsxZipBlock } from '@/services/lego_blocks/units/xlsxZipBlock'

// A small made-up workbook as Excel writes one, with what a save must not lose: formulas (one copied down),
// number formats, widths, a merged title, a note, a frozen row, a filter, a chart, a picture, a second sheet.

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels = (...items: Array<[string, string, string]>) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`

export const GARDEN_SHEET = `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetPr filterMode="0"/><dimension ref="A1:F6"/><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="31.5" customWidth="1"/><col min="4" max="4" width="14" style="3" customWidth="1"/></cols><sheetData><row r="1" spans="1:6" ht="30" customHeight="1"><c r="A1" s="1" t="s"><v>0</v></c><c r="B1" s="1"/></row><row r="2" spans="1:6"><c r="A2" t="s"><v>1</v></c><c r="B2" t="s"><v>2</v></c><c r="C2" t="s"><v>3</v></c><c r="D2" t="s"><v>4</v></c><c r="E2" t="s"><v>5</v></c><c r="F2" t="s"><v>6</v></c></row><row r="3" spans="1:6"><c r="A3" t="s"><v>7</v></c><c r="B3"><v>20</v></c><c r="C3" s="2"><v>1.5</v></c><c r="D3" s="3"><f>B3*C3</f><v>30</v></c><c r="E3" s="4"><v>46374</v></c><c r="F3" s="5"><v>0.256</v></c></row><row r="4" spans="1:6"><c r="A4" t="s"><v>8</v></c><c r="B4"><v>1234.5678</v></c><c r="C4" s="2"><v>2</v></c><c r="D4" s="3"><f t="shared" ref="D4:D5" si="0">B4*C4</f><v>2469.1356</v></c><c r="E4" s="4"><v>46375</v></c><c r="F4" s="5"><v>0.5</v></c></row><row r="5" spans="1:6"><c r="A5" t="s"><v>9</v></c><c r="B5"><v>3</v></c><c r="C5" s="2"><v>4</v></c><c r="D5" s="3"><f t="shared" si="0"/><v>12</v></c><c r="E5" s="4"/><c r="F5" s="5"/></row><row r="6" spans="1:6"><c r="A6" s="6" t="s"><v>10</v></c><c r="B6" t="b"><v>1</v></c><c r="D6" s="3"><f>SUM(D3:D5)</f><v>2511.1356</v></c></row></sheetData><autoFilter ref="A2:F5"/><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><drawing r:id="rId1"/><legacyDrawing r:id="rId2"/></worksheet>`

const PLAIN_SHEET = `${HEAD}<worksheet xmlns="${MAIN}"><dimension ref="A1:B3"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Bird</t></is></c><c r="B1" t="inlineStr"><is><t>Seen</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Wren</t></is></c><c r="B2" s="5"><v>0.1</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Robin</t></is></c><c r="B3"><v>7</v></c></row></sheetData></worksheet>`

const STRINGS = ['Garden costs', 'Plant', 'Count', 'Each', 'Total', 'Bought', 'Share', 'Tomato', 'Bean &amp; pea', 'Fern', '00712']

const PARTS: Record<string, string> = {
  '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/><Override PartName="/xl/comments1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`,
  '_rels/.rels': rels(['rId1', 'officeDocument', 'xl/workbook.xml']),
  'xl/workbook.xml': `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><workbookPr defaultThemeVersion="124226"/><bookViews><workbookView xWindow="240" yWindow="15"/></bookViews><sheets><sheet name="Garden" sheetId="1" r:id="rId1"/><sheet name="Birds" sheetId="4" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Garden!$A$2:$F$5</definedName></definedNames><calcPr calcId="191029"/></workbook>`,
  'xl/_rels/workbook.xml.rels': rels(['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', 'worksheets/sheet2.xml'], ['rId3', 'styles', 'styles.xml'], ['rId4', 'sharedStrings', 'sharedStrings.xml'], ['rId5', 'calcChain', 'calcChain.xml']),
  'xl/worksheets/sheet1.xml': GARDEN_SHEET,
  'xl/worksheets/sheet2.xml': PLAIN_SHEET,
  'xl/worksheets/_rels/sheet1.xml.rels': rels(['rId1', 'drawing', '../drawings/drawing1.xml'], ['rId2', 'vmlDrawing', '../drawings/vmlDrawing1.vml'], ['rId3', 'comments', '../comments1.xml']),
  'xl/sharedStrings.xml': `${HEAD}<sst xmlns="${MAIN}" count="${STRINGS.length}" uniqueCount="${STRINGS.length}">${STRINGS.map((text, at) => (at === 9 ? '<si><r><rPr><b/></rPr><t>Fe</t></r><r><t>rn</t></r><rPh sb="0" eb="1"><t>said aloud</t></rPh></si>' : `<si><t>${text}</t></si>`)).join('')}</sst>`,
  'xl/styles.xml': `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\-mmm\\-yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF7A0000"/><name val="Georgia"/></font><font><sz val="11"/><color rgb="FF101010"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="7" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" quotePrefix="1" applyFont="1"/></cellXfs></styleSheet>`,
  'xl/calcChain.xml': `${HEAD}<calcChain xmlns="${MAIN}"><c r="D6" i="1"/><c r="D5"/><c r="D4"/><c r="D3"/></calcChain>`,
  'xl/comments1.xml': `${HEAD}<comments xmlns="${MAIN}"><authors><author>A gardener</author></authors><commentList><comment ref="B3" authorId="0"><text><t>Counted twice</t></text></comment></commentList></comments>`,
  'xl/drawings/vmlDrawing1.vml': '<xml xmlns:v="urn:schemas-microsoft-com:vml"/>',
  'xl/drawings/drawing1.xml': `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"/>`,
  'xl/charts/chart1.xml': `${HEAD}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"/>`,
  'xl/media/image1.png': 'not really a picture, and nobody may touch it',
}

const EMPTY_ZIP = new Uint8Array(22)
new DataView(EMPTY_ZIP.buffer).setUint32(0, 0x06054b50, true)

/** The workbook, with parts put in another way or (null) left out. */
export function madeUpWorkbook(parts: Record<string, string | null> = {}): Uint8Array {
  const zip = XlsxZipBlock.read(EMPTY_ZIP)
  for (const [name, text] of Object.entries({ ...PARTS, ...parts })) if (text !== null) zip.setText(name, text)
  return zip.write()
}

/** Every part of a workbook as text. */
export function partsOfWorkbook(bytes: Uint8Array): Record<string, string> {
  const zip = XlsxZipBlock.read(bytes)
  return Object.fromEntries(zip.names().map(name => [name, zip.text(name)!]))
}

