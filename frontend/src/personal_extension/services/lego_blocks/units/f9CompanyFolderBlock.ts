// Where a company keeps its files: one folder per ticker, in F9-execution/companies/.
// Until 2026-12-18 the 359 company folders sat in F9-execution itself, among its working folders.
// Every path to a company's folder is made here, so the layout is decided in one place
// (tests/f9CompanyFolderSeam.test.ts fails when a file builds one by hand).
//
// Companies only watched for drops have their folder here too (until 2026-12-18 they had one under
// market/<TICKER>/). Which companies are yours is not told by the folder: f9TrackedTickersBlock.

/** The folder, inside F9-execution, that holds the company folders. */
export const F9_COMPANIES_FOLDER_NAME_BLOCK = 'companies'

const trimRootBlock = (executionRoot: string) => executionRoot.replace(/\/+$/, '')
const tickerFolderNameBlock = (ticker: string) => ticker.trim().toUpperCase()

/** The folder that holds every tracked company's folder. */
export function f9CompaniesRootBlock(executionRoot: string): string {
  const root = trimRootBlock(executionRoot)
  return F9_COMPANIES_FOLDER_NAME_BLOCK ? `${root}/${F9_COMPANIES_FOLDER_NAME_BLOCK}` : root
}

/** A tracked company's folder. */
export function f9CompanyFolderBlock(executionRoot: string, ticker: string): string {
  return `${f9CompaniesRootBlock(executionRoot)}/${tickerFolderNameBlock(ticker)}`
}

/** A tracked company's folder, as a path relative to the F9-execution folder. */
export function f9CompanyRelativeFolderBlock(ticker: string): string {
  const name = tickerFolderNameBlock(ticker)
  return F9_COMPANIES_FOLDER_NAME_BLOCK ? `${F9_COMPANIES_FOLDER_NAME_BLOCK}/${name}` : name
}
