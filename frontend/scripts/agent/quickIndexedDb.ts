// The database the notes index is in here is in memory (fake-indexeddb). To replace or remove one row it walked
// every row of each of the 20 indexes, so 300 changed notes among 6,000 took 20 seconds. Which rows of an index
// are of which record is kept beside it instead, from the first time that is asked.

// @ts-expect-error: the package's own part, which it has no types for
import RecordStore from '../../node_modules/fake-indexeddb/build/esm/lib/RecordStore.js'

interface Row { key: unknown; value: unknown }
interface Store {
  records: { getAllRecords: () => Iterable<Row>; delete: (row: Row) => void }
  put: (row: Row, noOverwrite?: boolean) => Row | undefined
  delete: (key: unknown) => Row[]
  deleteByValue: (value: unknown) => Row[]
  clear: () => Row[]
}

const store = (RecordStore as { prototype: Store }).prototype
const { put, delete: remove, deleteByValue, clear } = store
const rowsOf = new WeakMap<Store, Map<unknown, Row[]>>()

function add(rows: Map<unknown, Row[]>, row: Row): void {
  const own = rows.get(row.value)
  if (own) own.push(row)
  else rows.set(row.value, [row])
}

store.deleteByValue = function (value) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    rowsOf.delete(this)
    return deleteByValue.call(this, value)
  }
  let rows = rowsOf.get(this)
  if (!rows) {
    rowsOf.set(this, rows = new Map())
    for (const row of this.records.getAllRecords()) add(rows, row)
  }
  const own = rows.get(value) ?? []
  rows.delete(value)
  for (const row of own) this.records.delete(row)
  return own
}

store.put = function (row, noOverwrite) {
  const replaced = put.call(this, row, noOverwrite)
  const rows = rowsOf.get(this)
  if (replaced) rowsOf.delete(this)
  else if (rows) add(rows, row)
  return replaced
}

store.delete = function (key) {
  rowsOf.delete(this)
  return remove.call(this, key)
}

store.clear = function () {
  rowsOf.delete(this)
  return clear.call(this)
}
