// ⚠ SECURITY-CRITICAL — the address check of every fetch main makes for a page: public
// http(s) hosts only, never this computer, the home network or a cloud's metadata service.
// These bridges exist to read public things past the renderer's CSP and CORS. Hosts are
// judged by what is written: a public name that points at a private address passes, and is
// then stopped by its certificate, because the requests are https only.
// Contract: docs/contracts/SECURITY.md, "Outbound network bridges".

function isPrivateIpv4(a: number, b: number): boolean {
  return a === 0 || a === 127 || a === 10
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127)
    || a >= 224;
}

/** The eight groups of an IPv6 address as `new URL` writes it (hex only, at most one `::`). */
function ipv6Groups(host: string): number[] {
  const [head, tail] = host.split('::').map(half => half.split(':').filter(Boolean).map(group => parseInt(group, 16)));
  return tail === undefined ? head : [...head, ...Array<number>(Math.max(0, 8 - head.length - tail.length)).fill(0), ...tail];
}

function isPrivateIpv6(host: string): boolean {
  const g = ipv6Groups(host);
  if (g.length !== 8 || g.some(group => !Number.isInteger(group))) return true;
  const ipv4At = (i: number) => isPrivateIpv4(g[i] >> 8, g[i] & 0xff);
  if (g.slice(0, 5).every(group => group === 0) && (g[5] === 0xffff || g[5] === 0)) return g[5] === 0 || ipv4At(6); // ::, ::1, ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return ipv4At(6); // an IPv4 address through NAT64
  if (g[0] === 0x2002) return ipv4At(1); // and through 6to4
  return (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xfe00) === 0xfc00 || g[0] >= 0xff00;
}

/** Gives the address back trimmed, or throws when it is not a public web address. */
export function assertPublicFetchUrlBlock(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only http/https URLs are allowed.');
  // `localhost.` is localhost
  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (host.startsWith('[')) {
    if (isPrivateIpv6(host.slice(1, -1))) throw new Error(`Refusing to fetch internal IPv6 address: ${parsed.hostname}`);
    return trimmed;
  }
  if (!host || host === 'localhost' || /\.(localhost|local|internal)$/.test(host)) throw new Error(`Refusing to fetch internal host: ${parsed.hostname}`);
  // `new URL` has already turned 127.1, 0x7f000001 and 2130706433 into four numbers
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (ipv4 && isPrivateIpv4(Number(ipv4[1]), Number(ipv4[2]))) throw new Error(`Refusing to fetch private/link-local address: ${parsed.hostname}`);
  return trimmed;
}
