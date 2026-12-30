export interface RedisRestConfig {
  url: string;
  token: string;
}

const STANDARD_PAIRS: Array<[string, string]> = [
  ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
  ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
  ["REDIS_REST_URL", "REDIS_REST_TOKEN"],
  ["STORAGE_REST_API_URL", "STORAGE_REST_API_TOKEN"],
];

/**
 * Resolves Upstash / Vercel KV REST credentials across standard env names and
 * custom-prefixed names created when connecting Redis to multiple Vercel projects
 * (e.g. `MY_DB_KV_REST_API_URL` + `MY_DB_KV_REST_API_TOKEN`).
 */
export function getRedisRestConfig(): RedisRestConfig | null {
  for (const [urlKey, tokenKey] of STANDARD_PAIRS) {
    const url = process.env[urlKey]?.trim();
    const token = process.env[tokenKey]?.trim();
    if (url && token && url.startsWith("http")) {
      return { url: url.replace(/\/+$/, ""), token };
    }
  }

  for (const [key, value] of Object.entries(process.env)) {
    const url = value?.trim();
    if (!url || !url.startsWith("http")) continue;

    if (key.endsWith("_REST_API_URL")) {
      const tokenKey = key.replace(/_REST_API_URL$/, "_REST_API_TOKEN");
      const token = process.env[tokenKey]?.trim();
      if (token) return { url: url.replace(/\/+$/, ""), token };
    } else if (key.endsWith("_REDIS_REST_URL")) {
      const tokenKey = key.replace(/_REDIS_REST_URL$/, "_REDIS_REST_TOKEN");
      const token = process.env[tokenKey]?.trim();
      if (token) return { url: url.replace(/\/+$/, ""), token };
    }
  }

  return null;
}
