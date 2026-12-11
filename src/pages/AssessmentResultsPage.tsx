import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import {
  Download,
  Printer,
  ClipboardPlus,
  Share2,
  ShieldAlert,
  PhoneCall,
  AlertTriangle,
  CheckCircle2,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import { downloadAssessmentPdf } from '../lib/pdfReports';
import { speakText } from '../lib/i18n';

function RiskGauge({
  risk,
  highProb,
  modProb,
  lowProb,
}: {
  risk: 'Low' | 'Moderate' | 'High';
  highProb: number;
  modProb: number;
  lowProb: number;
}) {
  // Composite visual severity index 0..100 for gauge needle position
  const score = Math.round(Math.min(100, Math.max(4, highProb * 100 + modProb * 48 + lowProb * 8)));
  const angle = -90 + (score / 100) * 180;
  const accent =
    risk === 'High' ? '#DC2626' : risk === 'Moderate' ? '#D97706' : '#16A34A';

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 128" className="w-56 h-32" aria-label={`Predicted ${risk} risk gauge`}>
        <path
          d="M 22 110 A 88 88 0 0 1 78 28"
          fill="none"
          stroke="#16A34A"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M 84 26 A 88 88 0 0 1 136 26"
          fill="none"
          stroke="#D97706"
          strokeWidth="14"
        />
        <path
          d="M 142 28 A 88 88 0 0 1 198 110"
          fill="none"
          stroke="#DC2626"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <g transform={`translate(110, 110) rotate(${angle})`}>
          <line x1="0" y1="0" x2="0" y2="-68" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="0" cy="0" r="6" fill={accent} />
        </g>
      </svg>
      <div className="text-center -mt-2">
        <div
          className="text-xl font-extrabold tracking-tight"
          style={{ color: accent }}
        >
          {risk} Risk
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
          Top class probability:{' '}
          {(
            Math.max(lowProb, modProb, highProb) * 100
          ).toFixed(1)}
          %
        </div>
      </div>
    </div>
  );
}

export function AssessmentResultsPage() {
  const {
    selectedAssessment,
    assessments,
    setSelectedAssessment,
    setActiveModule,
    isVerifiedDoctor,
    isAdmin,
    updateAssessmentNotes,
    language,
  } = useApp();

  const current = selectedAssessment || assessments[0] || null;
  const [notes, setNotes] = useState(current?.doctorNotes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  if (!current) {
    return (
      <div className="max-w-2xl mx-auto p-10 rounded-2xl border border-dashed border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] text-center space-y-4">
        <h2 className="text-xl font-bold">No Assessment Result Selected</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Complete a new 5-step risk assessment or choose a past screening from Assessment History to
          view supervised ML probabilities and SHAP feature explanations.
        </p>
        <button
          type="button"
          onClick={() => setActiveModule('new_assessment')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer"
        >
          Start New Assessment
        </button>
      </div>
    );
  }

  const prediction = current.payloadSummary?.prediction;
  const shapTop = (prediction?.shapContributions || []).slice(0, 8);
  const lowP = current.lowRiskProbability ?? prediction?.probabilities.Low ?? 0;
  const modP = current.moderateRiskProbability ?? prediction?.probabilities.Moderate ?? 0;
  const highP = current.highRiskProbability ?? prediction?.probabilities.High ?? 0;

  const shapChartData = shapTop.map((f) => ({
    name: f.featureLabel.length > 22 ? `${f.featureLabel.slice(0, 21)}…` : f.featureLabel,
    fullLabel: f.featureLabel,
    value: Number((f.contribution * 100).toFixed(1)),
    featureValue: f.featureValue,
  }));

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await updateAssessmentNotes(current.id, notes, 'reviewed');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleShareSummary = async () => {
    const shareText = `AgroShield AI Screening Summary\nRef: ${current.assessmentRef}\nCategory: ${current.pesticideCategory}\nPredicted Classification: ${current.predictedRisk} Risk (Low ${(lowP * 100).toFixed(1)}%, Mod ${(modP * 100).toFixed(1)}%, High ${(highP * 100).toFixed(1)}%)\nModel: ${current.modelName} (${current.modelVersion})\nNote: Academic decision-support prototype — not a clinical diagnosis.`;
    try {
      await navigator.clipboard.writeText(shareText);
      toast.success('De-identified assessment summary copied for secure clinical sharing.');
    } catch {
      toast.info('Copy permission unavailable. Use Download PDF Report to share.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Ref {current.assessmentRef} · {new Date(current.createdAt).toLocaleString()} ·{' '}
            {current.modelName} ({current.modelVersion})
          </div>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            Risk Assessment & Explainable AI Report
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              speakText(
                prediction?.humanSummary ||
                  `Assessment ${current.assessmentRef} classified as ${current.predictedRisk} risk.`,
                language
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:border-emerald-600 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Read Aloud</span>
          </button>
          <button
            type="button"
            onClick={() => downloadAssessmentPdf(current)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleShareSummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('new_assessment')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-300 cursor-pointer"
          >
            <ClipboardPlus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Emergency Triage Banner if triggered */}
      {current.emergencyTriggered && (
        <div className="p-5 rounded-xl border-2 border-red-600 bg-red-50 dark:bg-red-950/50 text-red-950 dark:text-red-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold">Emergency Warning Triggered (Independent of ML Model)</h3>
              <p className="text-xs mt-1 leading-relaxed">
                {prediction?.emergencyWarning.guidance ||
                  'Seek immediate hospital evaluation (Call 108 / 112). Bring the pesticide label or container.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('emergency')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-lg shrink-0 cursor-pointer no-print"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Emergency Help</span>
          </button>
        </div>
      )}

      {/* Primary Result & Probabilities Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 flex flex-col items-center justify-between gap-4">
          <RiskGauge
            risk={current.predictedRisk}
            highProb={highP}
            modProb={modP}
            lowProb={lowP}
          />

          <div className="w-full space-y-2.5 pt-4 border-t border-slate-100 dark:border-emerald-950 text-xs">
            {[
              { label: 'Low Risk Probability', val: lowP, color: 'bg-emerald-600' },
              { label: 'Moderate Risk Probability', val: modP, color: 'bg-amber-500' },
              { label: 'High Risk Probability', val: highP, color: 'bg-red-600' },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-300">{bar.label}</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {(bar.val * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-emerald-950 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bar.color}`}
                    style={{ width: `${Math.max(2, Math.round(bar.val * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="w-full pt-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Model probabilities represent statistical estimates from the trained classifier—not
            confirmed medical certainty. A Low-risk result never proves poisoning is absent.
          </div>
        </div>

        {/* Explainable AI (SHAP Waterfall / Bar Chart) */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">Explainable AI — Feature Contributions (SHAP)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Positive values (+pts) push risk higher; negative values (−pts) shift toward lower risk.
              </p>
            </div>
            {current.isSyntheticModel && (
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                Synthetic Demo Cohort
              </span>
            )}
          </div>

          {shapChartData.length > 0 ? (
            <>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shapChartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis type="number" tick={{ fontSize: 11 }} unit=" pts" />
                    <YAxis type="category" dataKey="name" width={145} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val) => {
                        const num = Number(val ?? 0);
                        return [`${num >= 0 ? '+' : ''}${num} pts`, 'Risk shift'];
                      }}
                    />
                    <ReferenceLine x={0} stroke="#64748b" />
                    <Bar dataKey="value" radius={[4, 4, 4, 4]}>
                      {shapChartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={entry.value > 0 ? '#DC2626' : '#059669'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-emerald-950">
                {shapTop.slice(0, 4).map((f) => (
                  <div key={f.featureKey} className="text-xs text-slate-600 dark:text-slate-300">
                    • {f.plainExplanation}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="p-6 text-xs text-slate-500 rounded-xl bg-slate-50 dark:bg-[#0B1712]">
              Detailed per-feature SHAP values are attached to newly executed predictions from the live
              supervised learning engine. Run a fresh assessment to inspect interactive waterfall contributions.
            </div>
          )}
        </div>
      </div>

      {/* Clinical Summary, Safety Follow-up & Doctor Notes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <h3 className="text-sm font-bold">Exposure & Symptom Summary</h3>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-slate-400">Worker / Code</dt>
              <dd className="font-medium mt-0.5">{current.patientName || current.patientCode || 'Anonymous'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Chemical Class</dt>
              <dd className="font-medium mt-0.5">{current.pesticideCategory}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Product / Ingredient</dt>
              <dd className="font-medium mt-0.5">
                {current.pesticideName || 'Unspecified'} ({current.activeIngredient || 'Unknown'})
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Exposure Duration</dt>
              <dd className="font-mono tabular-nums mt-0.5">
                {current.exposureDurationHours ?? 0} hrs · {current.exposureFrequency || 'N/A'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-400">Routes & PPE</dt>
              <dd className="mt-0.5">
                Routes: {(current.exposureRoutes || []).join(', ') || 'None'} · PPE:{' '}
                {(current.ppeUsed || []).length > 0 ? (current.ppeUsed || []).join(', ') : 'None worn'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-400">Reported Symptoms ({current.symptomSeverity || 'Mild'})</dt>
              <dd className="mt-0.5">
                {(current.symptoms || []).length > 0 ? (current.symptoms || []).join(', ') : 'None reported'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <h3 className="text-sm font-bold">Recommended Follow-Up & Limitations</h3>
          <div className="text-xs text-slate-700 dark:text-slate-200 space-y-2 leading-relaxed">
            {current.predictedRisk === 'High' ? (
              <p className="font-medium text-red-700 dark:text-red-400">
                Urgent clinical evaluation advised. Transport to the nearest hospital or Primary Health
                Centre immediately with the chemical label. Avoid further pesticide exposure until
                medically cleared.
              </p>
            ) : current.predictedRisk === 'Moderate' ? (
              <p className="font-medium text-amber-800 dark:text-amber-300">
                Schedule same-day evaluation by a healthcare professional, wash exposed skin/clothes
                thoroughly, stop spraying immediately, and monitor for delayed cholinergic or
                respiratory progression over 24–48 hours.
              </p>
            ) : (
              <p className="font-medium text-emerald-800 dark:text-emerald-300">
                Low statistical risk estimate. Continue routine hygiene (soap decontamination after
                spraying), upgrade missing PPE items, and seek medical care promptly if any new or
                delayed symptoms appear.
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Model & Clinical Limitations</span>
            </div>
            {(prediction?.modelLimitations || [
              'Academic decision-support model trained on synthetic demonstration data — not clinically validated.',
              'Statistical feature associations do not establish medical causality.',
            ]).map((lim, i) => (
              <div key={i}>• {lim}</div>
            ))}
          </div>
        </div>
      </div>

      {/* Healthcare Professional Clinical Notes */}
      {(isVerifiedDoctor || isAdmin || current.doctorNotes) && (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Healthcare Professional Observations</h3>
            <span className="text-xs text-slate-400">Status: {current.status}</span>
          </div>
          {isVerifiedDoctor || isAdmin ? (
            <>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Record physician examination findings, cholinesterase follow-up orders, or clearance notes..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
              />
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveNotes}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer no-print"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{savingNotes ? 'Saving...' : 'Save Clinical Review'}</span>
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300">{current.doctorNotes}</p>
          )}
        </div>
      )}

      {/* Switch between recent assessments quickly */}
      {assessments.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
          <span className="text-xs text-slate-400 shrink-0">Recent records:</span>
          {assessments.slice(0, 6).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setSelectedAssessment(a);
                setNotes(a.doctorNotes || '');
              }}
              className={`px-3 py-1.5 text-xs font-mono rounded-lg border shrink-0 cursor-pointer ${
                a.id === current.id
                  ? 'bg-[#0D3B2A] text-white border-[#0D3B2A]'
                  : 'border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]'
              }`}
            >
              {a.assessmentRef} ({a.predictedRisk})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
