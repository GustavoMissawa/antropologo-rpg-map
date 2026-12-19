import {todayKey} from './schedule.ts';

// Find the first instant of the next civil day in São Paulo, including offset changes.
export function nextDemoReset(now = Date.now()) {
  const day = todayKey(new Date(now));
  let before = now;
  let after = now + 30 * 60 * 60 * 1000;
  while (after - before > 1) {
    const middle = Math.floor((after + before) / 2);
    if (todayKey(new Date(middle)) === day) before = middle;
    else after = middle;
  }
  return after;
}
