export function applySafeCors(
  req: any,
  res: any,
  methods = 'GET,POST,PUT,PATCH,DELETE,OPTIONS'
): void {
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  const host = typeof req?.headers?.host === 'string' ? req.headers.host.trim() : '';
  const appUrl = typeof process.env.APP_URL === 'string' ? process.env.APP_URL.trim() : '';

  let allowed = false;
  if (origin) {
    try {
      const parsed = new URL(origin);
      const originHost = parsed.host.toLowerCase();
      if (host && originHost === host.toLowerCase()) {
        allowed = true;
      } else if (appUrl) {
        try {
          if (new URL(appUrl).origin === parsed.origin) allowed = true;
        } catch {
          // ignore malformed APP_URL
        }
      }
      if (
        !allowed &&
        (parsed.hostname === 'localhost' ||
          parsed.hostname === '127.0.0.1' ||
          parsed.hostname.endsWith('.vercel.app'))
      ) {
        allowed = true;
      }
    } catch {
      allowed = false;
    }
  }

  if (allowed && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  );
}
