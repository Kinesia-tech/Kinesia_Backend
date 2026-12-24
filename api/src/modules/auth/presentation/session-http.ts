import type { CookieOptions } from 'express';
import { REFRESH_TOKEN_TTL_MS } from '../domain/refresh-token.js';

export const SESSION_HTTP_SETTINGS = Symbol('SESSION_HTTP_SETTINGS');

export interface SessionHttpSettings {
  allowedOrigins: string[];
  cookieSameSite: 'lax' | 'none';
  cookieSecure: boolean;
}

export const REFRESH_COOKIE = 'kinesia_rt';
/** The browser sends the cookie only to the session routes. */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export function refreshCookieOptions(
  settings: SessionHttpSettings,
): CookieOptions {
  return {
    httpOnly: true,
    secure: settings.cookieSecure,
    sameSite: settings.cookieSameSite,
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}
