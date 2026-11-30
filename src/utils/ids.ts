// Crockford's Base32 ULID generator (sortable, unique across offline devices)
const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const TIME_LEN = 10;
const RANDOM_LEN = 16;

let lastTime = 0;
let lastRandom = new Array<number>(RANDOM_LEN).fill(0);

function encodeTime(now: number): string {
  let str = '';
  let t = now;
  for (let i = TIME_LEN - 1; i >= 0; i--) {
    const mod = t % 32;
    str = ENCODING[mod] + str;
    t = Math.floor(t / 32);
  }
  return str;
}

function randomCharIndex(): number {
  return Math.floor(Math.random() * 32);
}

export function ulid(seedTime?: number): string {
  const now = seedTime ?? Date.now();
  let timePart: string;

  if (now === lastTime) {
    // Monotonic increment within the same millisecond
    for (let i = RANDOM_LEN - 1; i >= 0; i--) {
      if (lastRandom[i] < 31) {
        lastRandom[i] += 1;
        break;
      }
      lastRandom[i] = 0;
    }
    timePart = encodeTime(lastTime);
  } else {
    lastTime = now;
    for (let i = 0; i < RANDOM_LEN; i++) {
      lastRandom[i] = randomCharIndex();
    }
    timePart = encodeTime(now);
  }

  let randomPart = '';
  for (let i = 0; i < RANDOM_LEN; i++) {
    randomPart += ENCODING[lastRandom[i]];
  }
  return timePart + randomPart;
}

