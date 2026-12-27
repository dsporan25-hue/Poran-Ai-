import type { PermissionDefinition } from '../types';

export const PERMISSION_DEFINITIONS: Record<string, PermissionDefinition> = {
  notifications: {
    key: 'notifications',
    titleBn: 'Notifications Permission (নোটিফিকেশন)',
    titleEn: 'Notifications Permission',
    featureBn: 'সন্দেহজনক নম্বর ও স্ক্যাম সতর্কবার্তা',
    featureEn: 'Scam & repeat caller alerts',
    reasonBn:
      'কোনো ব্ল্যাকলিস্টেড বা পুনরাবৃত্ত সন্দেহজনক নম্বর শনাক্ত হলে এবং জরুরি নিরাপত্তা সতর্কতা পাঠাতে নোটিফিকেশন অনুমতি প্রয়োজন।',
    reasonEn:
      'Used to display local security alerts when you flag high-risk scam messages or repeat blacklisted numbers.',
    fallbackBn:
      'অনুমতি না দিলেও অ্যাপের ভিতরেই প্রতিটি সতর্কতা ও ঝুঁকি রিপোর্ট স্পষ্টভাবে দেখা যাবে।',
    fallbackEn:
      'If declined, all risk reports and warnings will still appear directly inside the app.',
    platform: 'web',
  },
  camera: {
    key: 'camera',
    titleBn: 'Camera Permission (ক্যামেরা)',
    titleEn: 'Camera Permission',
    featureBn: 'স্ক্রিনশট বা ডকুমেন্ট ছবি সরাসরি স্ক্যান',
    featureEn: 'Live camera scan for scam messages',
    reasonBn:
      'অন্য ফোন বা কাগজের মেসেজ সরাসরি ক্যামেরা দিয়ে ছবি তুলে AI স্ক্যাম বিশ্লেষণ করার জন্য ক্যামেরা অনুমতি প্রয়োজন।',
    reasonEn:
      'Used to capture a photo of a suspicious SMS, screen, or profile directly for scam analysis.',
    fallbackBn:
      'ক্যামেরা অনুমতি না দিলে আপনি গ্যালারি/ফাইল থেকে স্ক্রিনশট বা ছবি আপলোড করতে পারবেন।',
    fallbackEn:
      'Without camera access, you can upload existing screenshots or image files from your device.',
    platform: 'web',
  },
  microphone: {
    key: 'microphone',
    titleBn: 'Microphone Permission (মাইক্রোফোন)',
    titleEn: 'Microphone Permission',
    featureBn: 'ভয়েস দিয়ে বাংলা বা ইংরেজিতে AI প্রশ্ন',
    featureEn: 'Voice input for AI Assistant',
    reasonBn:
      'টাইপ না করে সরাসরি কথা বলে AI নিরাপত্তা সহকারীর কাছে সন্দেহজনক কল বা মেসেজ সম্পর্কে প্রশ্ন করতে মাইক্রোফোন প্রয়োজন।',
    reasonEn:
      'Used strictly while you press the voice input button to dictate questions to the AI Assistant.',
    fallbackBn:
      'মাইক্রোফোন অনুমতি না দিলেও আপনি কিবোর্ড দিয়ে বাংলা বা ইংরেজিতে লিখে সব ফিচার ব্যবহার করতে পারবেন।',
    fallbackEn:
      'You can type your queries in Bangla or English anytime without granting microphone access.',
    platform: 'web',
  },
  contacts: {
    key: 'contacts',
    titleBn: 'Contacts Permission (কন্টাক্টস)',
    titleEn: 'Contacts Permission',
    featureBn: 'ফোনের পরিচিত নম্বরের সঙ্গে মিলিয়ে দেখা',
    featureEn: 'Match lookups against your contacts',
    reasonBn:
      'অচেনা নম্বরটি আপনার নিজের Contacts-এ সংরক্ষিত আছে কি না তা স্থানীয়ভাবে মিলিয়ে দেখতে এই অনুমতি প্রয়োজন। কোনো Contact সার্ভারে আপলোড করা হয় না।',
    reasonEn:
      'Used locally on your device to match numbers against your saved contacts. Contacts are never uploaded to any server.',
    fallbackBn:
      'আপনার ব্রাউজারে সরাসরি Contact Picker সাপোর্ট না থাকলে বা অনুমতি না দিলে, আপনি ম্যানুয়ালি নম্বর যোগ করতে বা CSV / .vcf ফাইল ইমপোর্ট করতে পারবেন।',
    fallbackEn:
      'If declined or unsupported by your browser, add contacts manually or import a local CSV / .vcf file.',
    platform: 'web',
  },
  clipboard: {
    key: 'clipboard',
    titleBn: 'Clipboard Access (ক্লিপবোর্ড)',
    titleEn: 'Clipboard Access',
    featureBn: 'কপি করা নম্বর বা সন্দেহজনক মেসেজ দ্রুত পেস্ট',
    featureEn: 'Quick paste for copied numbers or messages',
    reasonBn:
      'আপনার কপি করা ফোন নম্বর বা সন্দেহজনক মেসেজ এক ক্লিকে ইনপুট বক্সে পেস্ট করতে ক্লিপবোর্ড অনুমতি প্রয়োজন।',
    reasonEn:
      'Used only when you tap Paste to insert a copied phone number or suspicious message.',
    fallbackBn:
      'অনুমতি না দিলে সাধারণ Ctrl+V বা দীর্ঘক্ষণ চেপে (Long Press) Paste করে নিতে পারবেন।',
    fallbackEn:
      'You can always paste manually using your keyboard or long-press context menu.',
    platform: 'web',
  },
  internet: {
    key: 'internet',
    titleBn: 'Internet Access (ইন্টারনেট সংযোগ)',
    titleEn: 'Internet Access',
    featureBn: 'AI স্ক্যাম বিশ্লেষণ ও অফিসিয়াল লিংক খোলা',
    featureEn: 'AI scam analysis & official external links',
    reasonBn:
      'Google Gemini দিয়ে মেসেজ ও স্ক্রিনশট বিশ্লেষণ এবং WhatsApp / IMO অফিসিয়াল লিংক খুলতে ইন্টারনেট সংযোগ প্রয়োজন।',
    reasonEn:
      'Required for secure server-side Gemini analysis and opening official WhatsApp or reverse-image search links.',
    fallbackBn:
      'ইন্টারনেট না থাকলেও Phone Number Formatting, Operator Detection, Local Contacts, Blacklist এবং Search History অফলাইনে কাজ করবে।',
    fallbackEn:
      'Offline mode keeps phone formatting, operator detection, local contacts, blacklist, and history working locally.',
    platform: 'web',
  },
  call_screening: {
    key: 'call_screening',
    titleBn: 'Android Call Screening Role',
    titleEn: 'Android Call Screening Role',
    featureBn: 'ইনকামিং কল স্ক্রিনিং (Android Native)',
    featureEn: 'Real-time incoming call screening',
    reasonBn:
      'আসল সেলুলার কল আসার সময় স্বয়ংক্রিয়ভাবে ব্ল্যাকলিস্ট মিলিয়ে দেখতে Android-এর RoleManager (ROLE_CALL_SCREENING) প্রয়োজন।',
    reasonEn:
      'Required on native Android via RoleManager (ROLE_CALL_SCREENING) to screen cellular calls in real time.',
    fallbackBn:
      'ওয়েব/PWA সীমাবদ্ধতার কারণে ব্রাউজার সরাসরি সেলুলার কল ইন্টারসেপ্ট করতে পারে না। বিকল্প হিসেবে Unknown Caller Protection পেজে নম্বর পেস্ট করে তাৎক্ষণিক চেক ও ব্ল্যাকলিস্ট ম্যাচিং করুন।',
    fallbackEn:
      'Web browsers cannot intercept cellular calls directly. Use the Unknown Caller Protection lookup screen to check and flag callers manually.',
    platform: 'android_only',
  },
  call_log: {
    key: 'call_log',
    titleBn: 'Android Call Log Permission',
    titleEn: 'Android Call Log Permission',
    featureBn: 'কল হিস্ট্রি থেকে অচেনা নম্বর যাচাই',
    featureEn: 'Read recent call log for unknown numbers',
    reasonBn:
      'সাম্প্রতিক অচেনা ইনকামিং কল শনাক্ত করতে Android-এ অনুমোদিত ও প্রয়োজনীয় ক্ষেত্রে READ_CALL_LOG অনুমতি লাগে।',
    reasonEn:
      'On native Android, READ_CALL_LOG requires strict Play policy justification and explicit user approval.',
    fallbackBn:
      'ওয়েব ভার্সনে অনুমতি ছাড়া কোনো Call Log পড়া হয় না। আপনি কল হিস্ট্রি থেকে নম্বর কপি করে সরাসরি এখানে সার্চ করতে পারবেন।',
    fallbackEn:
      'Not accessible from web browsers. Copy any number from your phone dialer and check it in Phone Search.',
    platform: 'android_only',
  },
  phone_state: {
    key: 'phone_state',
    titleBn: 'Android Phone State Permission',
    titleEn: 'Android Phone State Permission',
    featureBn: 'কল অবস্থা শনাক্তকরণ (কল রেকর্ড ছাড়া)',
    featureEn: 'Incoming call state detection',
    reasonBn:
      'শুধুমাত্র কল আসছে কি না তা বুঝতে Android-এ READ_PHONE_STATE ব্যবহৃত হয়। PORAN AI কখনো কল রেকর্ড করে না।',
    reasonEn:
      'Detects incoming ring state on native Android. PORAN AI never records phone calls.',
    fallbackBn:
      'ওয়েব অ্যাপে এই অনুমতি প্রযোজ্য নয়; নিরাপদ ম্যানুয়াল কলার লুকআপ ও স্প্যাম রিপোর্ট ব্যবহার করুন।',
    fallbackEn:
      'Not applicable in web/PWA mode. Use manual caller lookup and personal spam reporting.',
    platform: 'android_only',
  },
};

export const NAV_ITEMS = [
  { key: 'assistant' as const, labelBn: 'হোম (AI চ্যাট)', labelEn: 'Home', shortBn: 'হোম', shortEn: 'Home', group: 'core' as const },
  { key: 'voice' as const, labelBn: 'ভয়েস ও লাইভ', labelEn: 'Voice & Live', shortBn: 'ভয়েস', shortEn: 'Voice', group: 'core' as const },
  { key: 'tools' as const, labelBn: 'AI টুলস', labelEn: 'Tools Center', shortBn: 'টুলস', shortEn: 'Tools', group: 'core' as const },
  { key: 'studio' as const, labelBn: 'ইমেজ ও ফাইল', labelEn: 'File Studio', shortBn: 'ফাইল', shortEn: 'Studio', group: 'core' as const },
  { key: 'memory' as const, labelBn: 'AI মেমোরি', labelEn: 'AI Memory', shortBn: 'মেমোরি', shortEn: 'Memory', group: 'core' as const },
  { key: 'reminders' as const, labelBn: 'রিমাইন্ডার', labelEn: 'Reminders', shortBn: 'রিমাইন্ড', shortEn: 'Remind', group: 'core' as const },
  { key: 'android-control' as const, labelBn: 'মোবাইল কন্ট্রোল', labelEn: 'Mobile Control', shortBn: 'কন্ট্রোল', shortEn: 'Control', group: 'core' as const },
  { key: 'history' as const, labelBn: 'হিস্ট্রি ও চ্যাট', labelEn: 'History', shortBn: 'হিস্ট্রি', shortEn: 'History', group: 'core' as const },
  { key: 'settings' as const, labelBn: 'সেটিংস ও অনুমতি', labelEn: 'Settings', shortBn: 'সেটিংস', shortEn: 'Settings', group: 'core' as const },
  { key: 'phone-search' as const, labelBn: 'নম্বর সার্চ', labelEn: 'Phone Search', shortBn: 'সার্চ', shortEn: 'Search', group: 'security' as const },
  { key: 'whatsapp' as const, labelBn: 'WhatsApp চেকার', labelEn: 'WhatsApp Checker', shortBn: 'WA', shortEn: 'WA', group: 'security' as const },
  { key: 'imo' as const, labelBn: 'IMO চেকার', labelEn: 'IMO Checker', shortBn: 'IMO', shortEn: 'IMO', group: 'security' as const },
  { key: 'facebook' as const, labelBn: 'Facebook Fake ID', labelEn: 'Facebook Analysis', shortBn: 'FB ID', shortEn: 'FB ID', group: 'security' as const },
  { key: 'scam' as const, labelBn: 'স্ক্যাম শনাক্তকরণ', labelEn: 'Scam Detection', shortBn: 'স্ক্যাম', shortEn: 'Scam', group: 'security' as const },
  { key: 'caller' as const, labelBn: 'অচেনা কলার সুরক্ষা', labelEn: 'Caller Protection', shortBn: 'কলার', shortEn: 'Caller', group: 'security' as const },
  { key: 'blacklist' as const, labelBn: 'ব্ল্যাকলিস্ট', labelEn: 'Blacklist', shortBn: 'ব্লক', shortEn: 'Block', group: 'security' as const },
];
