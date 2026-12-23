import type { CookieOptions, Response } from 'express';
import type { Session } from '../application/session.service.js';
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

/** The refresh token goes only in the cookie; the rest is the response body. */
export function sendSession(
  session: Session,
  response: Response,
  settings: SessionHttpSettings,
): Pick<Session, 'accessToken' | 'user'> {
  response.cookie(
    REFRESH_COOKIE,
    session.refreshToken,
    refreshCookieOptions(settings),
  );
  return { accessToken: session.accessToken, user: session.user };
}
