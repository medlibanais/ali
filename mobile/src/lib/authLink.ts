// Reads the tokens Supabase puts on an email link (password reset or email
// verification). Supabase can send them three ways, depending on the auth
// flow and the email template:
//   ?code=...                                   (PKCE)
//   ?token_hash=...&type=recovery               (custom email template)
//   #access_token=...&refresh_token=...&type=recovery   (implicit, the default)
// It may also send an error instead: #error=...&error_description=...

export interface AuthLinkParams {
  code: string | null;
  tokenHash: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  type: string | null;
  error: string | null;
}

/** Query and hash params of a URL, merged (hash wins). */
function urlParams(url: string): URLSearchParams {
  const out = new URLSearchParams();
  const hashIndex = url.indexOf('#');
  const beforeHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const queryIndex = beforeHash.indexOf('?');
  const parts = [
    queryIndex >= 0 ? beforeHash.slice(queryIndex + 1) : '',
    hashIndex >= 0 ? url.slice(hashIndex + 1) : '',
  ];
  for (const part of parts) {
    if (!part) continue;
    try {
      new URLSearchParams(part).forEach((value, key) => out.set(key, value));
    } catch {
      // Malformed part: ignore it.
    }
  }
  return out;
}

export function parseAuthLink(url: string): AuthLinkParams {
  const params = urlParams(url);
  return {
    code: params.get('code'),
    tokenHash: params.get('token_hash'),
    accessToken: params.get('access_token'),
    refreshToken: params.get('refresh_token'),
    type: params.get('type'),
    error: params.get('error_description') ?? params.get('error'),
  };
}

/** Path of a web URL or an app link, without query or hash. */
function linkPath(url: string): string {
  const bare = url.split(/[?#]/)[0] ?? '';
  const afterScheme = bare.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  // Web: drop the host. App link (prayerlock://reset-password): the "host"
  // is the path itself.
  const slash = afterScheme.indexOf('/');
  const isWeb = /^https?:\/\//i.test(bare);
  const path = isWeb ? (slash >= 0 ? afterScheme.slice(slash) : '/') : `/${afterScheme}`;
  return path.replace(/\/+$/, '').toLowerCase();
}

/** True when this URL is the link from a "forgot password" email. */
export function isPasswordRecoveryLink(url: string | null | undefined): boolean {
  if (!url) return false;
  const params = parseAuthLink(url);
  if (params.type === 'recovery') return true;
  return linkPath(url).endsWith('/reset-password');
}
