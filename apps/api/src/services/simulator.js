import { env } from '../config/env.js';
import { recordBall } from './matchService.js';
import { handleRecordedBallOutcome } from './matchBroadcast.js';

let timer = null;
let ticking = false;

export function startDemoSimulator() {
  if (!env.enableSimulator) {
    console.log('[simulator] Disabled via ENABLE_SIMULATOR=false');
    return;
  }
  if (timer) return;

  const intervalMs = Math.min(env.demoBallIntervalMs, 2900);
  console.log(
    `[simulator] Starting always-live demo match loop every ${intervalMs}ms (${env.demoOvers} overs)`,
  );

  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const outcome = await recordBall('demo');
      await handleRecordedBallOutcome('demo', outcome);
    } catch (err) {
      console.error('[simulator] Tick failed:', err.message);
    } finally {
      ticking = false;
    }
  };

  // Emit an initial ball shortly after boot, then loop forever
  setTimeout(tick, 1000);
  timer = setInterval(tick, intervalMs);
}

export function stopDemoSimulator() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
