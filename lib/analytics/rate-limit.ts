import { getRedisRestConfig } from "./redis-config";

interface RateLimitEntry {
  timestamps: number[];
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memoryBuckets = new Map<string, RateLimitEntry>();
const MAX_BUCKETS = 5000;

function getRedisConfig() {
  return getRedisRestConfig();
}

function pruneMemoryBuckets(now: number, windowMs: number) {
  if (memoryBuckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of memoryBuckets.entries()) {
    const recent = entry.timestamps.filter((t) => now - t < windowMs);
    if (recent.length === 0) {
      memoryBuckets.delete(key);
    } else {
      entry.timestamps = recent;
    }
  }
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  pruneMemoryBuckets(now, windowMs);

  const entry = memoryBuckets.get(key) ?? { timestamps: [] };
  const recent = entry.timestamps.filter((t) => now - t < windowMs);

  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    entry.timestamps = recent;
    memoryBuckets.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  recent.push(now);
  entry.timestamps = recent;
  memoryBuckets.set(key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSeconds: 0,
  };
}

export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const redis = getRedisConfig();
  if (!redis) {
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }

  try {
    const redisKey = `portfolio:rl:${key}`;
    const response = await fetch(`${redis.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redis.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, windowSeconds, "NX"],
        ["TTL", redisKey],
      ]),
      cache: "no-store",
    });

    if (!response.ok) {
      return checkMemoryRateLimit(key, limit, windowSeconds);
    }

    const data = (await response.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 1);
    const ttl = Math.max(1, Number(data?.[2]?.result ?? windowSeconds));

    if (count > limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds: ttl };
    }
    return {
      allowed: true,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: 0,
    };
  } catch {
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }
}

export async function resetRateLimit(key: string): Promise<void> {
  memoryBuckets.delete(key);
  const redis = getRedisConfig();
  if (!redis) return;
  try {
    await fetch(`${redis.url}/del/portfolio:rl:${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${redis.token}` },
      cache: "no-store",
    });
  } catch {
    // Non-fatal
  }
}
