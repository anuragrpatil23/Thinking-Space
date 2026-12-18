// A PyTorch checkpoint (`torch.save`, the zip format) read as data: its plain
// values (a config, numbers, names) and its float tensors. Nothing in the file
// is run: the pickle is walked by a small reader that knows only plain values,
// OrderedDict and the tensor rebuild, and refuses anything else by name. Pure:
// bytes in, values out. Used by `thinkspc drawing build` to carry a model's
// weights into a drawing.

export interface TorchTensorBlock { shape: number[]; dtype: 'float32' | 'float16' | 'bfloat16'; data: Float32Array }

/** The entries of a zip whose files are stored, not compressed (as torch.save writes them). */
export function readStoredZipBlock(bytes: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break }
  if (end < 0) throw new Error('This is not a zip file, so not a PyTorch checkpoint of the current format.')
  let count = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true)
  // zip64: the counts and offset are in the zip64 end record
  if (count === 0xffff || at === 0xffffffff) {
    const loc = end - 20
    if (v.getUint32(loc, true) !== 0x07064b50) throw new Error('A zip64 file without its locator.')
    const z = Number(v.getBigUint64(loc + 8, true))
    count = Number(v.getBigUint64(z + 32, true)); at = Number(v.getBigUint64(z + 48, true))
  }
  const out = new Map<string, Uint8Array>()
  for (let n = 0; n < count; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('The zip directory is damaged.')
    const method = v.getUint16(at + 10, true)
    let size = v.getUint32(at + 20, true), local = v.getUint32(at + 42, true)
    const nameLen = v.getUint16(at + 28, true), extraLen = v.getUint16(at + 30, true), noteLen = v.getUint16(at + 32, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen))
    // zip64 sizes and offsets sit in the extra field
    for (let e = at + 46 + nameLen; e < at + 46 + nameLen + extraLen;) {
      const id = v.getUint16(e, true), len = v.getUint16(e + 2, true)
      if (id === 1) { let p = e + 4; if (size === 0xffffffff) { p += 8; size = Number(v.getBigUint64(p, true)); p += 8 } if (local === 0xffffffff) local = Number(v.getBigUint64(p, true)) }
      e += 4 + len
    }
    if (method !== 0) throw new Error(`${name} is compressed in the zip; a PyTorch checkpoint stores its files as they are.`)
    const data = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
    out.set(name, bytes.subarray(data, data + size))
    at += 46 + nameLen + extraLen + noteLen
  }
  return out
}

type Value = unknown
class Global { constructor(readonly name: string) {} }
class TensorRef { constructor(readonly storage: { key: string; type: string }, readonly offset: number, readonly shape: number[], readonly stride: number[]) {} }

const ALLOWED = new Set(['collections.OrderedDict', 'torch._utils._rebuild_tensor_v2', 'torch.FloatStorage', 'torch.HalfStorage', 'torch.BFloat16Storage', 'torch.LongStorage', 'torch.IntStorage', 'torch.BoolStorage', 'torch.DoubleStorage', 'torch.ByteStorage'])

/** Walk a pickle of plain values and tensors. Any other class is refused by name. */
export function readTorchPickleBlock(p: Uint8Array): Value {
  const v = new DataView(p.buffer, p.byteOffset, p.byteLength), dec = new TextDecoder()
  const stack: Value[] = [], marks: number[] = [], memo = new Map<number, Value>()
  let i = 0
  const pop = () => stack.pop()
  const popMark = () => { const m = marks.pop()!; return stack.splice(m) }
  const str = (n: number) => { const s = dec.decode(p.subarray(i, i + n)); i += n; return s }
  const line = () => { const j = p.indexOf(10, i); const s = dec.decode(p.subarray(i, j)); i = j + 1; return s }
  const setItems = (d: Value, items: Value[]) => { const m = d as Map<Value, Value>; for (let k = 0; k < items.length; k += 2) m.set(items[k], items[k + 1]) }
  for (;;) {
    const op = p[i++]
    switch (op) {
      case 0x80: i++; break                                   // PROTO
      case 0x95: i += 8; break                                // FRAME
      case 0x2e: return stack.pop()                           // STOP
      case 0x28: marks.push(stack.length); break              // MARK
      case 0x7d: stack.push(new Map()); break                 // EMPTY_DICT
      case 0x5d: stack.push([]); break                        // EMPTY_LIST
      case 0x29: stack.push([]); break                        // EMPTY_TUPLE
      case 0x4e: stack.push(null); break                      // NONE
      case 0x88: stack.push(true); break                      // NEWTRUE
      case 0x89: stack.push(false); break                     // NEWFALSE
      case 0x4b: stack.push(p[i++]); break                    // BININT1
      case 0x4d: stack.push(v.getUint16(i, true)); i += 2; break   // BININT2
      case 0x4a: stack.push(v.getInt32(i, true)); i += 4; break    // BININT
      case 0x8a: { const n = p[i++]; let x = 0n; for (let k = n - 1; k >= 0; k--) x = (x << 8n) | BigInt(p[i + k]); if (n && p[i + n - 1] & 0x80) x -= 1n << BigInt(8 * n); i += n; stack.push(Number(x)); break }   // LONG1
      case 0x47: stack.push(v.getFloat64(i, false)); i += 8; break // BINFLOAT
      case 0x58: { const n = v.getUint32(i, true); i += 4; stack.push(str(n)); break }   // BINUNICODE
      case 0x8c: { const n = p[i++]; stack.push(str(n)); break }                          // SHORT_BINUNICODE
      case 0x55: { const n = p[i++]; stack.push(str(n)); break }                          // SHORT_BINSTRING
      case 0x63: { const mod = line(), name = line(); const g = `${mod}.${name}`; if (!ALLOWED.has(g)) throw new Error(`The checkpoint asks for ${g}, which is not read here: only plain values and tensors are.`); stack.push(new Global(g)); break }   // GLOBAL
      case 0x71: memo.set(p[i++], stack[stack.length - 1]); break                         // BINPUT
      case 0x72: memo.set(v.getUint32(i, true), stack[stack.length - 1]); i += 4; break   // LONG_BINPUT
      case 0x94: memo.set(memo.size, stack[stack.length - 1]); break                      // MEMOIZE
      case 0x68: stack.push(memo.get(p[i++])); break                                      // BINGET
      case 0x6a: stack.push(memo.get(v.getUint32(i, true))); i += 4; break                // LONG_BINGET
      case 0x74: stack.push(popMark()); break                                             // TUPLE
      case 0x85: stack.push([pop()]); break                                               // TUPLE1
      case 0x86: { const b = pop(), a = pop(); stack.push([a, b]); break }                // TUPLE2
      case 0x87: { const c = pop(), b = pop(), a = pop(); stack.push([a, b, c]); break }  // TUPLE3
      case 0x61: { const x = pop(); (stack[stack.length - 1] as Value[]).push(x); break } // APPEND
      case 0x65: { const xs = popMark(); (stack[stack.length - 1] as Value[]).push(...xs); break }   // APPENDS
      case 0x73: { const val = pop(), key = pop(); setItems(stack[stack.length - 1], [key, val]); break }   // SETITEM
      case 0x75: { const xs = popMark(); setItems(stack[stack.length - 1], xs); break }   // SETITEMS
      case 0x62: pop(); break                                                             // BUILD: state of an OrderedDict, none here
      case 0x51: { const id = pop() as Value[]; stack.push({ type: (id[1] as Global).name, key: String(id[2]) }); break }   // BINPERSID: ('storage', type, key, location, numel)
      case 0x52: {                                                                        // REDUCE
        const args = pop() as Value[], f = pop() as Global
        if (f.name === 'collections.OrderedDict') stack.push(new Map())
        else if (f.name === 'torch._utils._rebuild_tensor_v2') stack.push(new TensorRef(args[0] as { key: string; type: string }, args[1] as number, args[2] as number[], args[3] as number[]))
        else throw new Error(`The checkpoint calls ${f.name}, which is not read here.`)
        break
      }
      default: throw new Error(`The checkpoint uses pickle step 0x${op.toString(16)}, which this reader does not know.`)
    }
  }
}

const half = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff; return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15) }

/** A checkpoint's top value, with every tensor read as float32 numbers in row order. */
export function readTorchCheckpointBlock(bytes: Uint8Array): Value {
  const files = readStoredZipBlock(bytes)
  const pkl = [...files.keys()].find((k) => k.endsWith('/data.pkl') || k === 'data.pkl')
  if (!pkl) throw new Error('No data.pkl in the zip: not a PyTorch checkpoint.')
  const root = pkl.slice(0, pkl.length - 'data.pkl'.length)
  const order = files.get(`${root}byteorder`)
  if (order && new TextDecoder().decode(order).trim() !== 'little') throw new Error('A big-endian checkpoint, which is not read here.')
  const tensor = (t: TensorRef): TorchTensorBlock => {
    const raw = files.get(`${root}data/${t.storage.key}`)
    if (!raw) throw new Error(`The checkpoint names storage ${t.storage.key}, which is not in it.`)
    const kind = t.storage.type.split('.').pop()!
    const n = t.shape.reduce((a, b) => a * b, 1), out = new Float32Array(n)
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    const read = kind === 'FloatStorage' ? (k: number) => dv.getFloat32(k * 4, true)
      : kind === 'HalfStorage' ? (k: number) => half(dv.getUint16(k * 2, true))
        : kind === 'BFloat16Storage' ? (k: number) => new Float32Array(new Uint32Array([dv.getUint16(k * 2, true) << 16]).buffer)[0]
          : null
    if (!read) throw new Error(`A tensor of ${kind}, which is not read here: only float ones are.`)
    // walk the tensor in row order through its strides
    const idx = new Array(t.shape.length).fill(0)
    for (let o = 0; o < n; o++) {
      let at = t.offset
      for (let d = 0; d < idx.length; d++) at += idx[d] * t.stride[d]
      out[o] = read(at)
      for (let d = idx.length - 1; d >= 0; d--) { if (++idx[d] < t.shape[d]) break; idx[d] = 0 }
    }
    return { shape: t.shape, dtype: kind === 'FloatStorage' ? 'float32' : kind === 'HalfStorage' ? 'float16' : 'bfloat16', data: out }
  }
  const plain = (x: Value): Value => x instanceof TensorRef ? tensor(x) : x instanceof Map ? Object.fromEntries([...x].map(([k, val]) => [String(k), plain(val)])) : Array.isArray(x) ? x.map(plain) : x
  return plain(readTorchPickleBlock(files.get(pkl)!))
}

/** A .safetensors file read as data: its float tensors by name (F32, F16, BF16), in row order. */
export function readSafetensorsBlock(bytes: Uint8Array): Record<string, TorchTensorBlock> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const n = Number(v.getBigUint64(0, true))
  if (n <= 0 || n > 100 * 1024 * 1024 || 8 + n > bytes.length) throw new Error('This is not a .safetensors file.')
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))) as Record<string, { dtype: string; shape: number[]; data_offsets: [number, number] }>
  const body = 8 + n, out: Record<string, TorchTensorBlock> = {}
  for (const [name, t] of Object.entries(head)) {
    if (name === '__metadata__') continue
    const [a, b] = t.data_offsets, count = t.shape.reduce((x, y) => x * y, 1), data = new Float32Array(count)
    if (!(a >= 0 && b >= a && body + b <= bytes.length)) throw new Error(`The tensor ${name} lies outside the file.`)
    if (t.dtype === 'F32') { if (b - a !== count * 4) throw new Error(`The tensor ${name} has the wrong size.`); for (let i = 0; i < count; i++) data[i] = v.getFloat32(body + a + i * 4, true) }
    else if (t.dtype === 'F16' || t.dtype === 'BF16') {
      if (b - a !== count * 2) throw new Error(`The tensor ${name} has the wrong size.`)
      for (let i = 0; i < count; i++) { const h = v.getUint16(body + a + i * 2, true); data[i] = t.dtype === 'F16' ? half(h) : new Float32Array(new Uint32Array([h << 16]).buffer)[0] }
    } else throw new Error(`A tensor of ${t.dtype}, which is not read here: only float ones are.`)
    out[name] = { shape: t.shape, dtype: t.dtype === 'F32' ? 'float32' : t.dtype === 'F16' ? 'float16' : 'bfloat16', data }
  }
  return out
}
