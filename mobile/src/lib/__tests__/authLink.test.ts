import { isPasswordRecoveryLink, parseAuthLink } from '../authLink';

describe('parseAuthLink', () => {
  it('reads implicit-flow tokens from the hash (Supabase default)', () => {
    const p = parseAuthLink(
      'prayerlock://reset-password#access_token=AT&expires_in=3600&refresh_token=RT&token_type=bearer&type=recovery',
    );
    expect(p.accessToken).toBe('AT');
    expect(p.refreshToken).toBe('RT');
    expect(p.type).toBe('recovery');
  });

  it('reads a PKCE code from the query', () => {
    expect(parseAuthLink('https://grow.app/reset-password?code=abc').code).toBe('abc');
  });

  it('reads token_hash links', () => {
    const p = parseAuthLink('https://grow.app/reset-password?token_hash=th&type=recovery');
    expect(p.tokenHash).toBe('th');
    expect(p.type).toBe('recovery');
  });

  it('reads an expired-link error', () => {
    const p = parseAuthLink(
      'https://grow.app/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    );
    expect(p.error).toBe('Email link is invalid or has expired');
  });
});

describe('isPasswordRecoveryLink', () => {
  it.each([
    'prayerlock://reset-password#access_token=a&refresh_token=b&type=recovery',
    'prayerlock://reset-password?code=x',
    'https://grow.netlify.app/reset-password',
    'https://grow.netlify.app/reset-password/',
    'https://grow.netlify.app/#access_token=a&refresh_token=b&type=recovery',
    'http://localhost:8081/?code=x&type=recovery',
  ])('true for %s', (url) => {
    expect(isPasswordRecoveryLink(url)).toBe(true);
  });

  it.each([
    null,
    '',
    'https://grow.netlify.app/',
    'https://grow.netlify.app/verify-email?code=x',
    'prayerlock://add-friend?code=abc',
    'prayerlock://today',
  ])('false for %s', (url) => {
    expect(isPasswordRecoveryLink(url)).toBe(false);
  });
});
