import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bombGoesOff, catStage } from '../src/lib/cat.ts';

test('catStage follows the share of the time, whatever the budget', () => {
  for (const budget of [60_000, 3_600_000]) {
    const at = (share) => catStage(budget * share, budget);
    assert.equal(at(0), 'wait');
    assert.equal(at(0.01), 'calm');
    assert.equal(at(0.4), 'doubt');
    assert.equal(at(0.6), 'nervous');
    assert.equal(at(0.8), 'panic');
    assert.equal(at(1), 'panic'); // 00:00 on the clock, not over yet
    assert.equal(catStage(budget + 1, budget), 'burnt');
  }
});

test('the bomb goes off once, only when a running turn is seen crossing the limit', () => {
  const moment = (spokenMs, over = {}) => ({ turn: 'day:ana', spokenMs, budgetMs: 1000, running: true, ...over });
  assert.equal(bombGoesOff(moment(1000), moment(1250)), true);
  assert.equal(bombGoesOff(moment(1250), moment(1500)), false); // already over
  assert.equal(bombGoesOff(null, moment(1500)), false); // reload
  assert.equal(bombGoesOff(moment(0, { turn: 'day:bruno' }), moment(1500)), false); // undo back to someone over
  assert.equal(bombGoesOff(moment(900), moment(1500, { running: false })), false);
});
