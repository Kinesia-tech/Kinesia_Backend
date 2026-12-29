/**
 * INSTRUCTIONS §13: for routes that check a password or a link, per IP.
 * Each route has its own counter.
 */
export const STRICT_RATE_LIMIT = { default: { ttl: 60_000, limit: 5 } };

/** Per person: enough for typing mistakes, useless for guessing CLS- codes (DEC-72). */
export const CLASSROOM_CODE_RATE_LIMIT = { ttl: 60_000, limit: 5 };
