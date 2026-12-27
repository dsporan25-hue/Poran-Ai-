import type { LocalPatternSignal, RiskLevel } from '../types';

interface RuleDefinition {
  id: string;
  category: LocalPatternSignal['category'];
  severity: LocalPatternSignal['severity'];
  titleBn: string;
  titleEn: string;
  keywords: string[];
}

const SCAM_RULES: RuleDefinition[] = [
  {
    id: 'otp-password',
    category: 'otp',
    severity: 'high',
    titleBn: 'OTP, PIN বা পাসওয়ার্ড চাওয়ার লক্ষণ',
    titleEn: 'OTP, PIN, or password request detected',
    keywords: [
      'otp',
      'pin',
      'password',
      'passcode',
      'verification code',
      'verify code',
      'পিন',
      'পাসওয়ার্ড',
      'ওটিপি',
      'কোডটা দাও',
      'কোড পাঠাও',
      'কোড বলো',
      'কোড দিন',
      'ভেরিফিকেশন কোড',
      'ভুলে চলে গেছে',
    ],
  },
  {
    id: 'mfs-transfer',
    category: 'mfs',
    severity: 'high',
    titleBn: 'বিকাশ / নগদ / রকেট বা টাকা পাঠানোর অনুরোধ',
    titleEn: 'bKash / Nagad / Rocket or money transfer request',
    keywords: [
      'bkash',
      'b-kash',
      'nagad',
      'rocket',
      'upay',
      'send money',
      'cash out',
      'টাকা পাঠাও',
      'টাকা পাঠান',
      'বিকাশ',
      'নগদ',
      'রকেট',
      'উপায়',
      'ক্যাশ আউট',
      'সেন্ড মানি',
      'টাকা লাগবে',
      'ধার দাও',
      'ধার দিন',
      'হাতে টাকা নেই',
    ],
  },
  {
    id: 'urgency-pressure',
    category: 'urgency',
    severity: 'medium',
    titleBn: 'জরুরি চাপ ও দ্রুত সিদ্ধান্ত নেওয়ার তাগিদ',
    titleEn: 'Urgent pressure language detected',
    keywords: [
      'urgent',
      'immediately',
      'right now',
      'account blocked',
      'suspended',
      'locked',
      'police',
      'arrest',
      'hospital',
      'accident',
      'জরুরি',
      'এখনই',
      'তাড়াতাড়ি',
      'দ্রুত',
      'বিপদে',
      'অ্যাকাউন্ট বন্ধ',
      'ব্লক হয়ে যাবে',
      'হসপিটালে',
      'এক্সিডেন্ট',
      'মামলা',
      'পুলিশ',
    ],
  },
  {
    id: 'impersonation',
    category: 'impersonation',
    severity: 'medium',
    titleBn: 'পরিচিত ব্যক্তি বা অফিসিয়াল প্রতিনিধি হিসেবে পরিচয় দেওয়ার চেষ্টা',
    titleEn: 'Possible impersonation phrasing',
    keywords: [
      'customer care',
      'head office',
      'bank manager',
      'helpline',
      'official support',
      'new number',
      'lost my phone',
      'কাস্টমার কেয়ার',
      'হেড অফিস',
      'ব্যাংক থেকে বলছি',
      'নতুন নম্বর',
      'ফোন হারিয়ে গেছে',
      'আমার আগের নম্বর বন্ধ',
      'চিনতে পারছ',
      'আমি তোর',
    ],
  },
  {
    id: 'prize-lottery',
    category: 'prize',
    severity: 'high',
    titleBn: 'লটারি, পুরস্কার বা অবাস্তব আয়ের প্রলোভন',
    titleEn: 'Prize, lottery, or unrealistic income lure',
    keywords: [
      'lottery',
      'congratulations you won',
      'claim prize',
      'bonus offer',
      'free money',
      'double your money',
      'লটারি',
      'জিতেছেন',
      'পুরস্কার',
      'ডাবল হবে',
      'রেজিস্ট্রেশন ফি',
      'অফার জিতেছেন',
      'ঘরে বসে আয়',
    ],
  },
];

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+|(?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|goo\.gl|is\.gd|shorturl\.at)\/[^\s]+/gi;

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX) ?? [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?)]+$/, ''))));
}

export function detectLocalScamSignals(text: string): LocalPatternSignal[] {
  const input = (text ?? '').trim();
  if (!input) return [];

  const lower = input.toLowerCase();
  const signals: LocalPatternSignal[] = [];

  for (const rule of SCAM_RULES) {
    const matched = rule.keywords.filter((kw) => lower.includes(kw.toLowerCase()));
    if (matched.length > 0) {
      signals.push({
        id: rule.id,
        category: rule.category,
        severity: rule.severity,
        titleBn: rule.titleBn,
        titleEn: rule.titleEn,
        matchedTerms: matched.slice(0, 6),
      });
    }
  }

  const urls = extractUrls(input);
  if (urls.length > 0) {
    const suspiciousHosts = [
      'bit.ly',
      'tinyurl.com',
      'cutt.ly',
      'rb.gy',
      'is.gd',
      'shorturl.at',
      '.xyz',
      '.top',
      '.click',
      '.tk',
      '.ml',
      '.gq',
      '.cfd',
    ];
    const flagged = urls.filter((url) => {
      const l = url.toLowerCase();
      return (
        l.startsWith('http://') ||
        suspiciousHosts.some((h) => l.includes(h)) ||
        /bkash|nagad|rocket|facebook|login|verify|bonus|claim/i.test(l)
      );
    });
    signals.push({
      id: 'suspicious-links',
      category: 'link',
      severity: flagged.length > 0 ? 'high' : 'medium',
      titleBn:
        flagged.length > 0
          ? 'সন্দেহজনক বা শর্ট লিংক পাওয়া গেছে'
          : 'মেসেজে বাহ্যিক লিংক পাওয়া গেছে — ক্লিক করার আগে যাচাই করুন',
      titleEn:
        flagged.length > 0
          ? 'Suspicious or shortened link detected'
          : 'External link found — verify before opening',
      matchedTerms: (flagged.length > 0 ? flagged : urls).slice(0, 4),
    });
  }

  return signals;
}

export function estimateBaselineRisk(
  signals: LocalPatternSignal[],
  inputLength: number
): RiskLevel {
  if (inputLength < 10 && signals.length === 0) {
    return 'INSUFFICIENT INFORMATION';
  }
  const highCount = signals.filter((s) => s.severity === 'high').length;
  const mediumCount = signals.filter((s) => s.severity === 'medium').length;
  if (highCount >= 2 || (highCount >= 1 && mediumCount >= 1)) {
    return 'HIGH RISK';
  }
  if (highCount === 1 || mediumCount >= 2) {
    return 'MEDIUM RISK';
  }
  if (mediumCount === 1) {
    return 'MEDIUM RISK';
  }
  return inputLength < 25 ? 'INSUFFICIENT INFORMATION' : 'LOW RISK';
}
