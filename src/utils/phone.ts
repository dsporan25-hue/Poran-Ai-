import type { PhoneAnalysis } from '../types';

const BD_OPERATORS: Record<string, string> = {
  '013': 'Grameenphone (Skitto / GP)',
  '014': 'Banglalink',
  '015': 'Teletalk',
  '016': 'Airtel (Robi)',
  '017': 'Grameenphone',
  '018': 'Robi',
  '019': 'Banglalink',
};

const KNOWN_COUNTRY_CODES: Array<{ code: string; name: string }> = [
  { code: '880', name: 'Bangladesh' },
  { code: '91', name: 'India' },
  { code: '92', name: 'Pakistan' },
  { code: '977', name: 'Nepal' },
  { code: '971', name: 'UAE' },
  { code: '966', name: 'Saudi Arabia' },
  { code: '974', name: 'Qatar' },
  { code: '965', name: 'Kuwait' },
  { code: '60', name: 'Malaysia' },
  { code: '65', name: 'Singapore' },
  { code: '44', name: 'United Kingdom' },
  { code: '1', name: 'United States / Canada' },
  { code: '61', name: 'Australia' },
  { code: '49', name: 'Germany' },
  { code: '39', name: 'Italy' },
];

export function convertBengaliDigitsToAscii(input: string): string {
  const bengaliDigits = '০১২৩৪৫৬৭৮৯';
  return input.replace(/[০-৯]/g, (digit) => {
    const idx = bengaliDigits.indexOf(digit);
    return idx >= 0 ? String(idx) : digit;
  });
}

export function normalizePhoneNumber(
  rawInput: string,
  defaultCountryCode = '880'
): PhoneAnalysis {
  const trimmed = convertBengaliDigitsToAscii(rawInput ?? '').trim();

  if (!trimmed) {
    return invalidResult(rawInput, 'empty');
  }

  // Reject clearly non-phone characters (allow digits, +, spaces, dashes, parentheses, dots)
  if (!/^[+\d\s\-().]+$/.test(trimmed)) {
    return invalidResult(rawInput, 'invalid_chars');
  }

  let hasPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
    hasPlus = true;
  }

  if (digits.length < 7) {
    return invalidResult(rawInput, 'too_short', digits);
  }
  if (digits.length > 15) {
    return invalidResult(rawInput, 'too_long', digits);
  }

  let normalizedDigits = digits;

  if (!hasPlus) {
    if (defaultCountryCode === '880') {
      if (digits.startsWith('01') && digits.length === 11) {
        normalizedDigits = `880${digits.slice(1)}`;
      } else if (digits.startsWith('1') && digits.length === 10) {
        normalizedDigits = `880${digits}`;
      } else if (digits.startsWith('8801') && digits.length === 13) {
        normalizedDigits = digits;
      } else if (digits.startsWith('02') && digits.length >= 9 && digits.length <= 10) {
        normalizedDigits = `880${digits.slice(1)}`;
      } else if (digits.startsWith('880')) {
        normalizedDigits = digits;
      } else if (digits.length === 10 && defaultCountryCode === '880') {
        // Leave unknown format with default CC only if plausible
        normalizedDigits = `${defaultCountryCode}${digits}`;
      }
    } else if (digits.startsWith('0')) {
      normalizedDigits = `${defaultCountryCode}${digits.slice(1)}`;
    } else {
      normalizedDigits = `${defaultCountryCode}${digits}`;
    }
  } else if (normalizedDigits.startsWith('88001') && normalizedDigits.length === 14) {
    // Handle common mistake: +880 017...
    normalizedDigits = `880${normalizedDigits.slice(4)}`;
  }

  if (normalizedDigits.length < 8 || normalizedDigits.length > 15) {
    return invalidResult(rawInput, normalizedDigits.length < 8 ? 'too_short' : 'too_long', normalizedDigits);
  }

  const countryMatch = KNOWN_COUNTRY_CODES.find((entry) =>
    normalizedDigits.startsWith(entry.code)
  );
  const countryCode = countryMatch ? `+${countryMatch.code}` : `+${normalizedDigits.slice(0, 2)}`;
  const countryName = countryMatch ? countryMatch.name : 'International';
  const isBangladesh = normalizedDigits.startsWith('880');

  let operator = isBangladesh ? 'Unknown BD Prefix' : 'External Network';
  let displayFormatted = `+${normalizedDigits}`;

  if (isBangladesh) {
    const national = normalizedDigits.slice(3); // e.g., 1712345678
    if (national.length === 10 && national.startsWith('1')) {
      const prefix = `0${national.slice(0, 2)}`;
      operator = BD_OPERATORS[prefix] ?? 'Bangladesh Mobile';
      displayFormatted = `+880 ${national.slice(0, 4)}-${national.slice(4)}`;
    } else if (national.startsWith('2')) {
      operator = 'BTCL Landline (Dhaka)';
      displayFormatted = `+880 ${national.slice(0, 1)}-${national.slice(1)}`;
    } else {
      displayFormatted = `+880 ${national}`;
    }
  } else if (countryMatch) {
    const rest = normalizedDigits.slice(countryMatch.code.length);
    displayFormatted = `+${countryMatch.code} ${rest.replace(/(\d{3,4})(?=\d)/g, '$1 ').trim()}`;
  }

  const e164 = `+${normalizedDigits}`;
  const waDigits = normalizedDigits;

  return {
    valid: true,
    rawInput,
    digitsOnly: normalizedDigits,
    e164,
    waDigits,
    displayFormatted,
    countryCode,
    countryName,
    isBangladesh,
    operator,
    whatsappUrl: `https://wa.me/${waDigits}`,
    imoDeepLink: `imo://search?phone=${encodeURIComponent(e164)}`,
    telUrl: `tel:${e164}`,
  };
}

function invalidResult(
  rawInput: string,
  errorKey: NonNullable<PhoneAnalysis['errorKey']>,
  digitsOnly = ''
): PhoneAnalysis {
  return {
    valid: false,
    rawInput,
    digitsOnly,
    e164: '',
    waDigits: '',
    displayFormatted: '',
    countryCode: '',
    countryName: '',
    isBangladesh: false,
    operator: '',
    whatsappUrl: '',
    imoDeepLink: '',
    telUrl: '',
    errorKey,
  };
}

export function normalizePhoneKeyForMatch(raw: string): string {
  const analysis = normalizePhoneNumber(raw);
  if (analysis.valid) return analysis.e164;
  return convertBengaliDigitsToAscii(raw).replace(/\D/g, '');
}

export function isSafeExternalUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateFacebookProfileUrl(url: string): {
  valid: boolean;
  normalizedUrl: string;
  handle: string;
  error?: string;
} {
  const trimmed = (url ?? '').trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', handle: '', error: 'empty' };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, normalizedUrl: '', handle: '', error: 'invalid_scheme' };
    }
    const host = parsed.hostname.toLowerCase();
    const isFbHost =
      host === 'facebook.com' ||
      host === 'www.facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'mbasic.facebook.com' ||
      host === 'web.facebook.com' ||
      host === 'fb.com' ||
      host === 'www.fb.com';
    if (!isFbHost) {
      return { valid: false, normalizedUrl: '', handle: '', error: 'not_facebook' };
    }
    const profileId = parsed.searchParams.get('id');
    const pathHandle = parsed.pathname.replace(/^\/+|\/+$/g, '');
    const handle = profileId
      ? `profile.php?id=${profileId}`
      : pathHandle || parsed.hostname;
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      handle,
    };
  } catch {
    return { valid: false, normalizedUrl: '', handle: '', error: 'invalid_url' };
  }
}

export function buildReverseImageSearchLinks(): Array<{
  id: string;
  name: string;
  url: string;
}> {
  return [
    { id: 'google-lens', name: 'Google Lens', url: 'https://lens.google.com/' },
    { id: 'tineye', name: 'TinEye Reverse Search', url: 'https://tineye.com/' },
    { id: 'bing-visual', name: 'Bing Visual Search', url: 'https://www.bing.com/visualsearch' },
  ];
}
