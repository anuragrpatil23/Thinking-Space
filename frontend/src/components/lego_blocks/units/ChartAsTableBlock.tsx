import type { ReactNode } from 'react'

/** What a chart shows, as a table nobody sees and a screen reader reads: a row for each day or thing, its name first. */
export default function ChartAsTableBlock({ caption, head, rows }: {
  caption: string
  head: readonly string[]
  rows: ReadonlyArray<{ key: string; cells: readonly ReactNode[] }>
}) {
  return (
    // In a box: a table does not keep to the one pixel it is given, and would stand past an iPhone's edge.
    <div className="sr-only"><table>
      <caption>{caption}</caption>
      <thead><tr>{head.map(words => <th key={words} scope="col">{words}</th>)}</tr></thead>
      <tbody>
        {rows.map(({ key, cells: [name, ...rest] }) => (
          <tr key={key}><th scope="row">{name}</th>{rest.map((cell, at) => <td key={at}>{cell}</td>)}</tr>
        ))}
      </tbody>
    </table></div>
  )
}
