import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertBengaliDigitsToAscii,
  normalizePhoneNumber,
  validateFacebookProfileUrl,
  isSafeExternalUrl,
} from './phone';

test('converts Bengali numerals to ASCII digits', () => {
  assert.equal(convertBengaliDigitsToAscii('০১৭১২-৩৪৫৬৭৮'), '01712-345678');
});

test('normalizes local Bangladeshi mobile number and detects Grameenphone', () => {
  const result = normalizePhoneNumber('01712345678');
  assert.equal(result.valid, true);
  assert.equal(result.e164, '+8801712345678');
  assert.equal(result.waDigits, '8801712345678');
  assert.equal(result.displayFormatted, '+880 1712-345678');
  assert.equal(result.operator, 'Grameenphone');
  assert.equal(result.whatsappUrl, 'https://wa.me/8801712345678');
  assert.equal(result.isBangladesh, true);
});

test('normalizes BD numbers with Bengali digits and +880 01 mistake', () => {
  const bn = normalizePhoneNumber('০১৮১২৩৪৫৬৭৮');
  assert.equal(bn.e164, '+8801812345678');
  assert.equal(bn.operator, 'Robi');

  const doubleZero = normalizePhoneNumber('+880 01911223344');
  assert.equal(doubleZero.e164, '+8801911223344');
  assert.equal(doubleZero.operator, 'Banglalink');
});

test('normalizes international numbers cleanly', () => {
  const uk = normalizePhoneNumber('+44 7911 123456');
  assert.equal(uk.valid, true);
  assert.equal(uk.e164, '+447911123456');
  assert.equal(uk.countryName, 'United Kingdom');
  assert.equal(uk.isBangladesh, false);
});

test('rejects invalid or short phone inputs', () => {
  assert.equal(normalizePhoneNumber('').valid, false);
  assert.equal(normalizePhoneNumber('12345').valid, false);
  assert.equal(normalizePhoneNumber('abc01712345678').valid, false);
});

test('validates Facebook URLs and blocks non-Facebook / javascript schemes', () => {
  const ok = validateFacebookProfileUrl('https://www.facebook.com/profile.php?id=10001234567');
  assert.equal(ok.valid, true);
  assert.equal(ok.handle, 'profile.php?id=10001234567');

  const noScheme = validateFacebookProfileUrl('facebook.com/fake.user');
  assert.equal(noScheme.valid, true);
  assert.equal(noScheme.handle, 'fake.user');

  assert.equal(validateFacebookProfileUrl('https://example.com/user').valid, false);
  assert.equal(validateFacebookProfileUrl('javascript:alert(1)').valid, false);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('https://wa.me/8801712345678'), true);
});
