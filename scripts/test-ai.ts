/**
 * Runnable tests for the src/ai systems — no test framework needed.
 * Run: node_modules/.bin/esbuild scripts/test-ai.ts --bundle --platform=node \
 *        --format=esm --outfile=/tmp/test-ai.mjs && node /tmp/test-ai.mjs
 */
import { PlayerModel, DdaController, DDA_CAPS, SeededRng, generateSession, rollPowerUp } from '../src/ai/index';

let failures = 0;

function check(name: string, cond: boolean, detail = ''): void {
  if (cond) {
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function approx(a: number, b: number, eps = 1e-9): boolean {
  return Math.abs(a - b) <= eps;
}

// ---------- (a) Skilled player -> difficulty rises, within caps ----------
console.log('Case A — skilled player (30 hits, acc 0.95, reaction 400ms, streak 30):');
{
  const model = new PlayerModel();
  const dda = new DdaController();
  let t = 0;
  for (let i = 0; i < 300; i++) {
    t += 0.1;
    if (i % 10 === 0) model.recordHit(0.95, 400);
    dda.update(0.1, model.snapshot(t));
  }
  const p = dda.params;
  const snap = model.snapshot(t);
  console.log(`        skill=${snap.skill.toFixed(3)} level=${p.difficultyLevel} leak=${p.leakMultiplier.toFixed(3)} crawlMax=${p.crawlMaxMultiplier.toFixed(3)} powerUp=${p.powerUpIntervalSec.toFixed(1)}s`);
  check('difficulty level rises (>= 6)', p.difficultyLevel >= 6, `level=${p.difficultyLevel}`);
  check('leak multiplier rises (> 1.0)', p.leakMultiplier > 1.0, `leak=${p.leakMultiplier.toFixed(3)}`);
  check('crawl max multiplier rises (> 1.0)', p.crawlMaxMultiplier > 1.0, `crawlMax=${p.crawlMaxMultiplier.toFixed(3)}`);
  check('leak within cap', p.leakMultiplier <= DDA_CAPS.leakMax);
  check('crawl max within cap', p.crawlMaxMultiplier <= DDA_CAPS.crawlMaxMax);
  check('power-up interval shortens for skilled players (< 18s)', p.powerUpIntervalSec < 18, `${p.powerUpIntervalSec.toFixed(1)}s`);
  check('level within cap', p.difficultyLevel >= 1 && p.difficultyLevel <= 10);
}

// ---------- (b) Struggling player -> difficulty eases ----------
console.log('Case B — struggling player (10 misses + 3 explosions in 20s):');
{
  const model = new PlayerModel();
  const dda = new DdaController();
  let t = 0;
  for (let i = 0; i < 200; i++) {
    t += 0.1;
    if (i % 20 === 0 && i < 200) model.recordMiss(); // 10 misses
    if (i === 50 || i === 100 || i === 150) model.recordExplosion(t);
    dda.update(0.1, model.snapshot(t));
  }
  const p = dda.params;
  const snap = model.snapshot(t);
  console.log(`        skill=${snap.skill.toFixed(3)} frustration=${snap.frustration.toFixed(2)} level=${p.difficultyLevel} leak=${p.leakMultiplier.toFixed(3)} powerUp=${p.powerUpIntervalSec.toFixed(1)}s`);
  check('frustration is high (>= 0.7)', snap.frustration >= 0.7, `frustration=${snap.frustration}`);
  check('leak multiplier eases (< 1.0)', p.leakMultiplier < 1.0, `leak=${p.leakMultiplier.toFixed(3)}`);
  check('leak never below floor', p.leakMultiplier >= DDA_CAPS.leakMin);
  check('power-up interval lengthens for struggling players (> 18s)', p.powerUpIntervalSec > 18, `${p.powerUpIntervalSec.toFixed(1)}s`);
  check('level drops below neutral', p.difficultyLevel < 5, `level=${p.difficultyLevel}`);
}

// ---------- (c) Caps never exceeded + gradual slew ----------
console.log('Case C — caps + gradual change under extreme inputs:');
{
  // Extreme skilled: 200 perfect hits, 50ms reactions.
  const hot = new PlayerModel();
  for (let i = 0; i < 200; i++) hot.recordHit(1.0, 50);
  const hotTarget = DdaController.targetFor(hot.snapshot(100));
  check('extreme skill: leak capped', hotTarget.leakMultiplier <= DDA_CAPS.leakMax, `${hotTarget.leakMultiplier}`);
  check('extreme skill: crawlMax capped', hotTarget.crawlMaxMultiplier <= DDA_CAPS.crawlMaxMax);
  check('extreme skill: level capped at 10', hotTarget.difficultyLevel <= 10);
  check('extreme skill: power-up interval floored', hotTarget.powerUpIntervalSec >= DDA_CAPS.powerUpIntervalMin);

  // Extreme struggling: 50 misses + 10 explosions at once.
  const cold = new PlayerModel();
  for (let i = 0; i < 50; i++) cold.recordMiss();
  for (let i = 0; i < 10; i++) cold.recordExplosion(100);
  const coldTarget = DdaController.targetFor(cold.snapshot(100));
  check('extreme struggle: leak floored', coldTarget.leakMultiplier >= DDA_CAPS.leakMin, `${coldTarget.leakMultiplier}`);
  check('extreme struggle: crawlMax floored', coldTarget.crawlMaxMultiplier >= DDA_CAPS.crawlMaxMin);
  check('extreme struggle: level floored at 1', coldTarget.difficultyLevel >= 1);
  check('extreme struggle: power-up interval capped', coldTarget.powerUpIntervalSec <= DDA_CAPS.powerUpIntervalMax);

  // Gradual: a single 0.1s update cannot jump the leak multiplier.
  const dda = new DdaController();
  const before = dda.params.leakMultiplier;
  dda.update(0.1, hot.snapshot(100));
  const step = Math.abs(dda.params.leakMultiplier - before);
  check('single 0.1s update moves leak by at most the slew cap', step <= DDA_CAPS.maxSlewPerSec * 0.1 + 1e-9, `step=${step.toFixed(4)}`);
}

// ---------- (d) Seeds: deterministic + distinct; power-up rarity ----------
console.log('Case D — seeded generation:');
{
  const s1 = generateSession(42);
  const s1b = generateSession(42);
  const s2 = generateSession(1337);
  check('same seed reproduces the same session', JSON.stringify(s1) === JSON.stringify(s1b));
  check(
    'different seeds produce distinct sessions',
    JSON.stringify(s1) !== JSON.stringify(s2),
    `seed42 baby=${s1.baby.name}/${s1.theme.name} vs seed1337 baby=${s2.baby.name}/${s2.theme.name}`,
  );
  check('baby variant fields present', Boolean(s1.baby.name && s1.baby.skinTone && s1.baby.outfitColor && s1.baby.accessory && s1.baby.crawlStyle));
  check('theme fields present', Boolean(s1.theme.name && s1.theme.accent && s1.theme.mood));

  const rng = new SeededRng(7);
  const counts: Record<string, number> = {};
  for (let i = 0; i < 2000; i++) {
    const def = rollPowerUp(rng);
    counts[def.kind] = (counts[def.kind] || 0) + 1;
  }
  console.log(`        rolls n=2000: ${JSON.stringify(counts)}`);
  const common = (counts['slow-mo'] || 0) + (counts['double-points'] || 0);
  check('commons outnumber rares', common > (counts['shield'] || 0), `common=${common} shield=${counts['shield']}`);
  check('rares outnumber epics', (counts['shield'] || 0) > (counts['wide-wipe'] || 0), `shield=${counts['shield']} wide-wipe=${counts['wide-wipe']}`);
  check('every power-up kind appears', ['slow-mo', 'double-points', 'shield', 'wide-wipe'].every((k) => (counts[k] || 0) > 0));
}

// ---------- (f) Sessions visibly differ across restarts ----------
console.log('Case F — sessions differ across restarts (seeds 1..50):');
{
  const seen = new Set<string>();
  for (let s = 1; s <= 50; s++) {
    const sess = generateSession(s);
    seen.add(`${sess.baby.name}|${sess.theme.name}|${sess.baby.outfitColor}|${sess.baby.accessory}|${sess.baby.skinTone}`);
  }
  console.log(`        distinct sessions: ${seen.size}/50`);
  check('at least 40 distinct sessions out of 50 seeds', seen.size >= 40, `${seen.size}/50`);
}

// ---------- Sanity: neutral model ----------
console.log('Case E — neutral model sanity:');
{
  const model = new PlayerModel();
  const snap = model.snapshot(0);
  check('fresh model skill is neutral 0.5', approx(snap.skill, 0.5), `skill=${snap.skill}`);
  check('fresh model frustration is 0', approx(snap.frustration, 0));
  const dda = new DdaController();
  const p = dda.update(1, snap);
  check('neutral player stays near neutral params', approx(p.leakMultiplier, 1, 0.09), `leak=${p.leakMultiplier.toFixed(3)}`);
}

console.log(failures === 0 ? '\nALL TESTS PASSED' : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
