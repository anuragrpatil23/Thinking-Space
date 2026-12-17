// What a site's answer for a page was, in one word. Pure, so a made-up site can
// test it; the listening is in readerSiteCheckBlock.ts.

/** 'check': a "verify you are human" page in place of the page. 'page': the page. 'error': neither. */
export type PageAnswerBlock = 'check' | 'page' | 'error';

/** Told from what the site says about its own answer, never from words on the page. */
export function pageAnswerBlock(statusCode: number, headers: Record<string, string[] | string> | undefined): PageAnswerBlock {
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (name.toLowerCase() !== 'cf-mitigated') continue;
    const values = Array.isArray(value) ? value : [value];
    if (values.some(v => v.trim().toLowerCase() === 'challenge')) return 'check';
  }
  return statusCode >= 200 && statusCode < 400 ? 'page' : 'error';
}
