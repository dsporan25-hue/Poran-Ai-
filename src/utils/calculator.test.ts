import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateExpression } from './calculator';

test('evaluates arithmetic precedence and parentheses', () => {
  assert.equal(evaluateExpression('(12 + 8) * 3 - 4 / 2').formatted, '58');
});

test('evaluates Bengali digits, multiplication symbol, and percentages', () => {
  assert.equal(evaluateExpression('৫০০ × ১৫%').formatted, '75');
});

test('evaluates powers, sqrt, and trig functions in degrees', () => {
  assert.equal(evaluateExpression('2^10').formatted, '1024');
  assert.equal(evaluateExpression('sqrt(144)').formatted, '12');
  assert.equal(evaluateExpression('sin(90)').formatted, '1');
});

test('rejects division by zero and malformed input safely', () => {
  assert.equal(evaluateExpression('10 / 0').ok, false);
  assert.equal(evaluateExpression('alert(1)').ok, false);
});
