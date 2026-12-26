import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface PostsPayload {
  posts: string[];
}

const POST_URL_RE = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function validatePosts(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    fail('Invalid POSTS.json: expected a JSON object.');
  }

  const candidate = (raw as { posts?: unknown }).posts;
  if (!Array.isArray(candidate)) {
    fail('Invalid POSTS.json: "posts" must be an array.');
  }

  if (candidate.length < 1 || candidate.length > 4) {
    fail(`Invalid POSTS.json: "posts" must contain 1 to 4 entries (got ${candidate.length}).`);
  }

  const seenPosts = new Set<string>();
  let expectedHandle: string | null = null;
  const validated: string[] = [];

  for (let i = 0; i < candidate.length; i++) {
    const item = candidate[i];
    if (typeof item !== 'string') {
      fail(`Invalid POSTS.json: posts[${i}] must be a string.`);
    }

    const match = POST_URL_RE.exec(item);
    if (!match) {
      fail(`Invalid POSTS.json: posts[${i}] must match https://x.com/<handle>/status/<digits> (got "${item}").`);
    }

    const handle = match[1].toLowerCase();
    if (expectedHandle === null) {
      expectedHandle = handle;
    } else if (handle !== expectedHandle) {
      fail(`Invalid POSTS.json: all posts must share a single X handle (expected "@${expectedHandle}", got "@${handle}").`);
    }

    const canonicalKey = `${handle}/${match[2]}`;
    if (seenPosts.has(canonicalKey)) {
      fail(`Invalid POSTS.json: duplicate post URL "${item}".`);
    }
    seenPosts.add(canonicalKey);
    validated.push(item);
  }

  return validated;
}

const botDir = process.env.MAKEFUN_BOT_DIR || '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inputPath = join(botDir, 'POSTS.json');
const outputPath = join(outputDir, 'POSTS.json');

let parsed: unknown;
try {
  parsed = JSON.parse(readFileSync(inputPath, 'utf8'));
} catch (err) {
  fail(`Failed to read ${inputPath}: ${(err as Error).message}`);
}

const posts = validatePosts(parsed);
const payload: PostsPayload = { posts };

try {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
} catch (err) {
  fail(`Failed to write ${outputPath}: ${(err as Error).message}`);
}

console.log(`Emitted ${posts.length} validated post(s) to ${outputPath}.`);
