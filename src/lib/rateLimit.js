export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 10,
} = {}) {
  const requests = new Map();

  return function rateLimit(key) {
    const now = Date.now();
    const record = requests.get(key);

    if (!record || now - record.start >= windowMs) {
      requests.set(key, { start: now, count: 1 });
      return { allowed: true };
    }

    if (record.count >= maxRequests) {
      return {
        allowed: false,
        retryAfter: Math.ceil(
          (windowMs - (now - record.start)) / 1000
        ),
      };
    }

    record.count += 1;
    return { allowed: true };
  };
}
