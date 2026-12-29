import crypto from "node:crypto";

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error(
    'Usage: node scripts/hash-analytics-password.mjs "<strong-password-at-least-8-chars>"',
  );
  process.exit(1);
}

const salt = crypto.randomBytes(16);
const derived = crypto.scryptSync(password, salt, 32);
console.log(`scrypt:${salt.toString("hex")}:${derived.toString("hex")}`);
