/**
 * Words without a flag, put under theirs: `threads post 12 "words"` is `--where=12 --text=words`.
 * `-` for the field named `stdin` means it comes on stdin. `switches` are flags that say yes by being there.
 */
export function flagWordsBlock(name: string, positions: readonly string[], args: string[], stdin?: string, switches: readonly string[] = []): string[] {
  const out: string[] = []
  let at = 0
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '-h' || arg === '--help' || arg === '--text-stdin' || arg === '--dryRun' || arg === '--dry-run' || /^--[\w-]+=/.test(arg)) { out.push(arg); continue }
    if (switches.includes(arg)) { out.push(`${arg}=true`); continue }
    if (/^--[\w-]+$/.test(arg)) {
      if (i + 1 >= args.length) throw new Error(`Missing value for ${arg}`)
      i += 1
      out.push(`${arg}=${args[i]}`)
      continue
    }
    if (at >= positions.length) throw new Error(`Too many words for ${name.replace('.', ' ')}: it takes ${positions.map(field => `<${field}>`).join(' ')}. Put quotes around each.`)
    const field = positions[at]
    at += 1
    out.push(field === stdin && arg === '-' ? '--text-stdin' : `--${field}=${arg}`)
  }
  return out
}
