/** Shared link checking (E5 link check and the knowledge-base source check).
 *    ok        the page loads (final status 200-399 after redirects)
 *    broken    404 or 410, or the host name does not exist or refuses connections
 *    unknown   the site refuses automated requests (401, 403, 429), a server error (5xx), a timeout,
 *              a certificate problem or another network error; never counted as broken */
export type Verdict = 'ok' | 'broken' | 'unknown';
export interface LinkResult { url: string; verdict: Verdict; status: number | null; final_url: string | null; error: string | null; title?: string | null }

export function classify(status: number | null, error: string | null): Verdict {
  // Only failures that mean the address itself is wrong count as broken: the host name does not exist
  // (ENOTFOUND) or the host refuses connections (ECONNREFUSED). Timeouts, certificate problems and
  // other network errors are 'unknown', so a slow site or a local network problem is not called broken.
  if (status == null) return error && /ENOTFOUND|ECONNREFUSED/.test(error) ? 'broken' : 'unknown';
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'broken';
  return 'unknown';
}

/** Requests a link once. With readTitle, also reads the start of an HTML page and returns its <title>,
 *  so a page that loads but says "page not found" can be recognised. */
export async function checkLink(url: string, timeoutMs: number, readTitle = false): Promise<LinkResult> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'Mozilla/5.0 (research link check; contact via the paper)', accept: 'text/html,application/pdf,*/*' },
    });
    let title: string | null = null;
    if (readTitle && /text\/html/i.test(res.headers.get('content-type') || '')) {
      const html = (await res.text()).slice(0, 200_000);
      const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 200) : null;
    } else {
      await res.body?.cancel().catch(() => {});
    }
    return { url, verdict: classify(res.status, null), status: res.status, final_url: res.url || null, error: null, ...(readTitle ? { title } : {}) };
  } catch (e: any) {
    const msg = [e?.name, e?.message, e?.cause?.code, e?.cause?.message].filter(Boolean).join(' ');
    return { url, verdict: classify(null, msg), status: null, final_url: null, error: msg.slice(0, 200) };
  }
}

/** The name part of a numbered municipal page, e.g. "/168/Building-Zoning" -> {num: "168", name: "building-zoning"}. */
export function numberedPage(u: string): { num: string; name: string } | null {
  let p: string;
  try { p = new URL(u).pathname; } catch { return null; }
  const m = p.match(/^\/(?:DocumentCenter\/View\/)?(\d+)\/([^/]+)\/?$/i);
  return m ? { num: m[1], name: decodeURIComponent(m[2]).toLowerCase() } : null;
}

/** A numbered page that loaded but landed on a page whose name shares no word of four or more letters. */
export function redirectedToUnrelatedPage(l: { verdict: Verdict; url: string; final_url: string | null }): boolean {
  if (l.verdict !== 'ok' || !l.final_url) return false;
  const a = numberedPage(l.url);
  if (!a) return false;
  const b = numberedPage(l.final_url);
  if (!b) return true;
  const words = (n: string) => new Set(n.split(/[^a-z0-9]+/).filter(w => w.length >= 4));
  const wa = words(a.name);
  return ![...words(b.name)].some(w => wa.has(w));
}
