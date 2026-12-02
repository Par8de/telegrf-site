
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'" };
const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export default {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.hostname.startsWith('www.')) { u.hostname = u.hostname.slice(4); return Response.redirect(u.toString(), 301); }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
        if (u.pathname === '/googlee8d2f44af7d97e4c.html') return new Response('google-site-verification: googlee8d2f44af7d97e4c.html', { headers: { 'Content-Type': 'text/html' } });
    let p = u.pathname; if (p === '/index.html') p = '/';
    const a = A[p];
    if (!a) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...SEC } });
    return new Response(req.method === 'HEAD' ? null : bin(a.b), { headers: { 'Content-Type': a.t, 'Cache-Control': a.c, ...SEC } });
  }
};
