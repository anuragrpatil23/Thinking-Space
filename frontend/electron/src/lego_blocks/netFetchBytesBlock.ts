// ⚠ SECURITY-CRITICAL — `net:fetchBytes` and `net:fetchText`: one GET of a public
// web address, for the renderer, which CORS and the CSP keep from most sites (feeds,
// logos, filings, a tab's downloads). The address guard is assertPublicFetchUrlBlock
// (publicFetchUrlBlock.ts) and runs again on every redirect. An answer is held whole in
// memory, so it is stopped at 100 MB, and a loop of redirects at ten.
// Contract: docs/contracts/SECURITY.md, "Outbound network bridges".
import type { IncomingHttpHeaders } from 'http';
import * as https from 'https';
import { promisify } from 'util';
import { brotliDecompress, gunzip, inflate } from 'zlib';

export interface NetBytesAnswerBlock { status: number; bytesBase64: string; contentType: string | null }

export interface NetFetchBytesDepsBlock {
  /** Throws for an address that is not public; gives back the address to use. */
  assertPublicFetchUrl: (url: string) => string;
  /** https.request; a test's own server stands in for it. */
  request?: typeof https.request;
  maxBytes?: number;
}

const MAX_BYTES = 100 * 1024 * 1024;
const MAX_REDIRECTS = 10;
const REDIRECTS = [301, 302, 303, 307, 308];

interface Answer { status: number; headers: IncomingHttpHeaders; body: Buffer }

async function get(channel: string, url: unknown, options: { userAgent?: unknown } | undefined, accept: Record<string, string>, deps: NetFetchBytesDepsBlock): Promise<Answer> {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) throw new Error(`${channel} requires an http/https URL`);
  const { assertPublicFetchUrl, request = https.request, maxBytes = MAX_BYTES } = deps;
  const tooLarge = () => new Error(`This download is over ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
  const headers = {
    // A site that asks callers to say who they are (SEC filings) gets the caller's name
    'User-Agent': typeof options?.userAgent === 'string' && /^[\x20-\x7E]{1,200}$/.test(options.userAgent) ? options.userAgent : 'Mozilla/5.0 (compatible; ThinkingSpace/1.0)',
    ...accept,
  };
  const once = (target: string, redirectsLeft: number): Promise<Answer> => new Promise((resolve, reject) => {
    // Some pages (Yahoo Finance) send ~35KB of headers, over Node's 16KB default: the request
    // then fails with "Header overflow" before any of the body is read.
    const req = request(target, { method: 'GET', headers, maxHeaderSize: 128 * 1024 }, (res) => {
      const status = res.statusCode ?? 0;
      const location = res.headers.location;
      if (REDIRECTS.includes(status) && location) {
        res.resume();
        try {
          if (redirectsLeft <= 0) throw new Error('This address redirects too many times.');
          once(assertPublicFetchUrl(new URL(location, target).toString()), redirectsLeft - 1).then(resolve, reject);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }
      const stop = () => { reject(tooLarge()); res.destroy(); };
      if (Number(res.headers['content-length']) > maxBytes) { stop(); return; }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) { stop(); return; }
        chunks.push(chunk);
      });
      // A connection dropped part way is an error, never a short file handed over as whole.
      res.on('error', reject);
      res.on('end', () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
  return once(assertPublicFetchUrl(url), MAX_REDIRECTS);
}

export async function netFetchBytesBlock(url: unknown, options: { userAgent?: unknown } | undefined, deps: NetFetchBytesDepsBlock): Promise<NetBytesAnswerBlock> {
  const { status, headers, body } = await get('net:fetchBytes', url, options, { 'Accept': '*/*' }, deps);
  return { status, bytesBase64: body.toString('base64'), contentType: headers['content-type'] ?? null };
}

const TEXT_ACCEPT = {
  'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*',
  'Accept-Encoding': 'gzip, deflate, br',
};

/** The same request as text, unpacked. A small answer that unpacks past the limit is refused too. */
export async function netFetchTextBlock(url: unknown, options: { userAgent?: unknown } | undefined, deps: NetFetchBytesDepsBlock): Promise<{ status: number; body: string }> {
  const { status, headers, body } = await get('net:fetchText', url, options, TEXT_ACCEPT, deps);
  const encoding = (headers['content-encoding'] ?? '').toLowerCase();
  const unpack = encoding.includes('gzip') ? gunzip : encoding.includes('deflate') ? inflate : encoding.includes('br') ? brotliDecompress : null;
  if (!unpack) return { status, body: body.toString('utf-8') };
  try {
    const limited = promisify(unpack as (data: Buffer, options: { maxOutputLength: number }, done: (error: Error | null, out: Buffer) => void) => void);
    return { status, body: (await limited(body, { maxOutputLength: deps.maxBytes ?? MAX_BYTES })).toString('utf-8') };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') throw new Error('This page is too large to read.');
    return { status, body: body.toString('utf-8') }; // some sites name a packing they did not use
  }
}
