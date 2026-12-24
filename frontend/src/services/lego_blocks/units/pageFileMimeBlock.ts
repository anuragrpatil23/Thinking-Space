// What kind a file is that an HTML page uses, by the end of its name: for the files
// `thinkspc drawing build` packs, and for the ones a page asks for beside itself.

const MIME = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon',
  woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json', csv: 'text/csv', txt: 'text/plain', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', wasm: 'application/wasm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm',
}))

export const pageFileMimeBlock = (path: string): string => MIME.get(path.split('.').pop()!.toLowerCase()) ?? 'application/octet-stream'
