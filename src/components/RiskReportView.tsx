import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import type { AppLanguage, RiskLevel, RiskReport } from '../types';

interface RiskReportViewProps {
  report: RiskReport;
  language: AppLanguage;
}

const RISK_META: Record<
  RiskLevel,
  { colorClass: string; borderClass: string; Icon: typeof ShieldAlert; labelBn: string }
> = {
  'HIGH RISK': {
    colorClass: 'text-[#F87171]',
    borderClass: 'border-[#DC2626]/50',
    Icon: ShieldAlert,
    labelBn: 'উচ্চ ঝুঁকি',
  },
  'MEDIUM RISK': {
    colorClass: 'text-[#FBBF24]',
    borderClass: 'border-[#D97706]/50',
    Icon: AlertTriangle,
    labelBn: 'মাঝারি ঝুঁকি',
  },
  'LOW RISK': {
    colorClass: 'text-[#4ADE80]',
    borderClass: 'border-[#16A34A]/50',
    Icon: CheckCircle2,
    labelBn: 'কম ঝুঁকি',
  },
  'INSUFFICIENT INFORMATION': {
    colorClass: 'text-[#94A3B8]',
    borderClass: 'border-[#2F4361]',
    Icon: HelpCircle,
    labelBn: 'পর্যাপ্ত তথ্য নেই',
  },
};

export function RiskReportView({ report, language }: RiskReportViewProps) {
  const isBn = language === 'bn';
  const meta = RISK_META[report.riskLevel];
  const Icon = meta.Icon;

  return (
    <section
      className={`rounded-xl border ${meta.borderClass} bg-[#0F1623] p-5 md:p-6`}
      aria-label={isBn ? 'ঝুঁকি বিশ্লেষণ রিপোর্ট' : 'Risk analysis report'}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E2D45] pb-4">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${meta.colorClass}`} aria-hidden="true" />
          <div>
            <p className={`text-lg font-bold tracking-tight ${meta.colorClass}`}>
              {report.riskLevel}
              {isBn ? ` · ${meta.labelBn}` : ''}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[#E2E8F0]">
              {report.summary}
            </p>
          </div>
        </div>
        <p className="font-mono text-xs text-[#64748B] tabular-nums">
          {report.source === 'gemini' ? 'Gemini AI' : isBn ? 'স্থানীয় প্যাটার্ন' : 'Local pattern'}
          {' · '}
          {new Date(report.analyzedAt).toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {report.reasons.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[#94A3B8]">
              {isBn ? 'ঝুঁকি নির্ধারণের কারণ' : 'Reasons'}
            </h3>
            <ol className="mt-2 space-y-2 text-sm leading-relaxed text-[#E2E8F0]">
              {report.reasons.map((reason, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="font-mono text-xs text-[#64748B] tabular-nums mt-0.5">
                    0{idx + 1}.
                  </span>
                  <span>{reason}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {report.evidence.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-[#94A3B8]">
              {isBn ? 'চিহ্নিত প্রমাণ ও লক্ষণ' : 'Extracted evidence'}
            </h3>
            <ul className="mt-2 space-y-2 text-sm leading-relaxed text-[#CBD5E1]">
              {report.evidence.map((item, idx) => (
                <li
                  key={idx}
                  className="border-b border-[#1E2D45]/80 pb-2 last:border-b-0 font-mono text-xs break-words"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {report.recommendedActions.length > 0 && (
        <div className="mt-5 border-t border-[#1E2D45] pt-4">
          <h3 className="text-xs font-semibold text-[#94A3B8]">
            {isBn ? 'করণীয় ও নিরাপত্তা পরামর্শ' : 'Recommended actions'}
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-[#E2E8F0]">
            {report.recommendedActions.map((action, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="text-[#10B981]" aria-hidden="true">–</span>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.limitations && (
        <p className="mt-4 border-t border-[#1E2D45] pt-3 text-xs leading-relaxed text-[#94A3B8]">
          <strong className="font-medium text-[#CBD5E1]">
            {isBn ? 'সীমাবদ্ধতা: ' : 'Limitations: '}
          </strong>
          {report.limitations}
        </p>
      )}
    </section>
  );
}
