import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectLocalScamSignals,
  estimateBaselineRisk,
  extractUrls,
} from './scamRules';

test('detects Bangla bKash + OTP + urgency scam signals as HIGH RISK', () => {
  const msg = 'ভাই জরুরি ২০০০ টাকা বিকাশে পাঠাও, আমার OTP কোডটা দাও এখনই।';
  const signals = detectLocalScamSignals(msg);
  const categories = signals.map((s) => s.category);
  assert.ok(categories.includes('mfs'));
  assert.ok(categories.includes('otp'));
  assert.ok(categories.includes('urgency'));
  assert.equal(estimateBaselineRisk(signals, msg.length), 'HIGH RISK');
});

test('detects suspicious shortened links', () => {
  const msg = 'Claim your prize here https://bit.ly/free-bkash-bonus now';
  const urls = extractUrls(msg);
  assert.deepEqual(urls, ['https://bit.ly/free-bkash-bonus']);
  const signals = detectLocalScamSignals(msg);
  assert.ok(signals.some((s) => s.category === 'link' && s.severity === 'high'));
  assert.equal(estimateBaselineRisk(signals, msg.length), 'HIGH RISK');
});

test('returns INSUFFICIENT INFORMATION for very short benign input', () => {
  const signals = detectLocalScamSignals('hello');
  assert.equal(signals.length, 0);
  assert.equal(estimateBaselineRisk(signals, 5), 'INSUFFICIENT INFORMATION');
});

test('returns LOW RISK for normal longer non-scam message', () => {
  const msg = 'আগামীকাল বিকাল ৫টায় ধানমন্ডির কফি শপে দেখা হচ্ছে, ঠিক আছে?';
  const signals = detectLocalScamSignals(msg);
  assert.equal(signals.length, 0);
  assert.equal(estimateBaselineRisk(signals, msg.length), 'LOW RISK');
});
