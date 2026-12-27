import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeBlacklistPayload,
  sanitizeContactPayload,
  sanitizeControlPrefs,
  sanitizeDocId,
  sanitizeHistoryPayload,
} from './firebaseValidation';

test('sanitizes document IDs and blocks invalid characters', () => {
  assert.equal(sanitizeDocId('bad$$id/123'), 'bad__id_123');
  assert.ok(sanitizeDocId('a'.repeat(300)).length <= 128);
});

test('clamps blacklist payload fields to blueprint limits and rejects invalid E.164', () => {
  assert.equal(
    sanitizeBlacklistPayload('uid_1', {
      id: 'b1',
      e164: 'invalid',
      displayPhone: 'bad',
      label: 'Test',
      reason: 'Scam',
      category: 'scam',
      reportCount: 1,
      createdAt: '',
      updatedAt: '',
    }),
    null
  );

  const valid = sanitizeBlacklistPayload('uid_1', {
    id: 'b1',
    e164: '+8801712345678',
    displayPhone: '+880 1712-345678',
    label: 'A'.repeat(200),
    reason: 'B'.repeat(700),
    category: 'scam',
    reportCount: 5000,
    createdAt: '',
    updatedAt: '',
  });
  assert.ok(valid);
  assert.equal(valid.docId, 'e_8801712345678');
  assert.equal(valid.data.label.length, 120);
  assert.equal(valid.data.reason.length, 500);
  assert.equal(valid.data.reportCount, 1000);
});

test('clamps control prefs threshold and omits empty optional contact notes', () => {
  const prefs = sanitizeControlPrefs('uid_1', {
    cloudSyncEnabled: true,
    syncContacts: false,
    syncBlacklist: true,
    syncHistory: false,
    language: 'bn',
    repeatCallerAlertThreshold: 99,
    autoSaveHistory: true,
  });
  assert.equal(prefs.repeatCallerAlertThreshold, 10);

  const contact = sanitizeContactPayload('uid_1', {
    id: 'c1',
    name: 'Rahim',
    rawPhone: '01712345678',
    e164: '+8801712345678',
    note: '   ',
    createdAt: '',
  });
  assert.ok(contact);
  assert.equal('note' in contact.data, false);
});

test('sanitizes history record and preserves valid risk level', () => {
  const item = sanitizeHistoryPayload('uid_1', {
    id: 'hst_1',
    kind: 'scam',
    query: 'OTP requested',
    summary: 'High risk detected',
    riskLevel: 'HIGH RISK',
    createdAt: new Date().toISOString(),
  });
  assert.ok(item);
  assert.equal(item.data.riskLevel, 'HIGH RISK');
  assert.equal(item.data.ownerId, 'uid_1');
});
