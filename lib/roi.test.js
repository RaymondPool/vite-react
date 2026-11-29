import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRoiInput, calculateRoi } from './roi.js';

const good = { email: 'a@b.co', taskName: 'Data entry', industry: 'Accounting', employees: '2', hoursPerWeek: '10', hourlyRate: '50' };

test('calculates weekly/monthly/yearly consistently on a 52-week year', () => {
  const r = calculateRoi(validateRoiInput(good).values);
  assert.equal(r.weeklyLoss, 1000);
  assert.equal(r.yearlyLoss, 52000);
  assert.equal(r.monthlyLoss, 4333.33);
  assert.equal(r.hoursPerYear, 1040);
  assert.equal(r.yearlyLoss, r.weeklyLoss * 52);
});

test('rounds to cents (no float noise)', () => {
  const r = calculateRoi({ employees: 3, hoursPerWeek: 7.3, hourlyRate: 33.33 });
  for (const k of ['weeklyLoss', 'monthlyLoss', 'yearlyLoss']) assert.equal(r[k], Math.round(r[k] * 100) / 100);
});

for (const [name, patch] of Object.entries({
  'negative rate': { hourlyRate: '-5' },
  'zero rate': { hourlyRate: '0' },
  'blank rate': { hourlyRate: '' },
  'zero employees': { employees: '0' },
  'negative employees': { employees: '-3' },
  'fractional employees': { employees: '1.5' },
  'NaN hours': { hoursPerWeek: 'abc' },
  'too many hours': { hoursPerWeek: '500' },
  'bad email': { email: 'nope' },
  'header-injection email': { email: 'a@b.co\r\nBcc: x@y.z' },
  'blank task': { taskName: '   ' },
  'missing industry': { industry: '' },
})) {
  test(`rejects ${name}`, () => assert.equal(validateRoiInput({ ...good, ...patch }).ok, false));
}

test('accepts numbers as well as numeric strings', () => {
  assert.equal(validateRoiInput({ ...good, employees: 2, hoursPerWeek: 10, hourlyRate: 50 }).ok, true);
});
