// ⚠ SECURITY-CRITICAL — requests to Google for the page: https only, and only to the hosts listed here, on
// every redirect too.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import * as https from 'https';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'zlib';

interface HttpsTextResponseBlock {
  status: number;
  body: string;
}

const GOOGLE_REQUEST_MAX_REDIRECTS_BLOCK = 10;

function assertAllowedGoogleApiUrlBlock(url: string): URL {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') {
    throw new Error('Google API requests require https:// URLs.');
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = new Set([
    'oauth2.googleapis.com',
    'www.googleapis.com',
    'sheets.googleapis.com',
    'docs.googleapis.com',
    'drive.googleapis.com',
  ]);
  if (!allowedHosts.has(host)) {
    throw new Error(`Unsupported Google API host: ${parsed.hostname}`);
  }
  return parsed;
}

export function requestGoogleTextOverHttpsBlock(
  method: 'GET' | 'POST' | 'PUT',
  url: string,
  headers: Record<string, string>,
  body = '',
  redirects = 0,
): Promise<HttpsTextResponseBlock> {
  return new Promise((resolve, reject) => {
    const parsed = assertAllowedGoogleApiUrlBlock(url);
    const request = https.request(
      parsed,
      {
        method,
        headers: {
          ...headers,
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = res.headers.location;

        if ([301, 302, 303, 307, 308].includes(status) && location) {
          if (redirects >= GOOGLE_REQUEST_MAX_REDIRECTS_BLOCK) {
            res.resume();
            reject(new Error('Too many redirects while requesting Google API'));
            return;
          }
          const redirected = new URL(location, parsed.toString()).toString();
          res.resume();
          requestGoogleTextOverHttpsBlock(method, redirected, headers, body, redirects + 1).then(resolve).catch(reject);
          return;
        }

        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const rawBody = Buffer.concat(chunks);
          const contentEncodingHeader = res.headers['content-encoding'];
          const contentEncoding = Array.isArray(contentEncodingHeader)
            ? (contentEncodingHeader[0] ?? '').toLowerCase()
            : (contentEncodingHeader ?? '').toLowerCase();

          let decodedBody = rawBody;
          try {
            if (contentEncoding.includes('gzip')) {
              decodedBody = gunzipSync(rawBody);
            } else if (contentEncoding.includes('deflate')) {
              decodedBody = inflateSync(rawBody);
            } else if (contentEncoding.includes('br')) {
              decodedBody = brotliDecompressSync(rawBody);
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            reject(new Error(`Failed to decode Google API response body (${contentEncoding || 'unknown encoding'}): ${message}`));
            return;
          }

          resolve({
            status,
            body: decodedBody.toString('utf-8'),
          });
        });
      },
    );

    request.on('error', reject);
    if (body) {
      request.write(body);
    }
    request.end();
  });
}
