/**
 * INSTRUCTIONS §13: for routes that check a password or a link, per IP.
 * Each route has its own counter.
 */
export const STRICT_RATE_LIMIT = { default: { ttl: 60_000, limit: 5 } };
