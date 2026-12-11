import React, { useEffect, useState } from 'react';
import {
  FileText,
  Download,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Info,
  Printer,
  FileSpreadsheet,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import { downloadAssessmentPdf, downloadCsvFile, downloadModelEvaluationPdf } from '../lib/pdfReports';
import type { ModelEvaluationMetrics } from '../../server/ml/types';

interface Props {
  mode: 'reports' | 'notifications';
}

export default function ReportsNotificationsPage({ mode }: Props) {
  const {
    assessments,
    patients,
    notifications,
    markNotificationRead,
    setSelectedAssessment,
    setActiveModule,
    isDemoMode,
  } = useApp();

  const [models, setModels] = useState<ModelEvaluationMetrics[]>([]);
  const [notifPrefs, setNotifPrefs] = useState({
    highRiskAlerts: true,
    followUpReminders: true,
    safetyDigests: true,
    modelUpdates: false,
  });

  useEffect(() => {
    if (mode !== 'reports') return;
    fetch('/api/ml/metrics')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.models) setModels(data.models);
      })
      .catch(() => {
        // ignore
      });
  }, [mode]);

  if (mode === 'notifications') {
    const unreadCount = notifications.filter((n) => !n.read).length;

    const markAllRead = async () => {
      const unread = notifications.filter((n) => !n.read);
      for (const item of unread) {
        await markNotificationRead(item.id);
      }
      toast.success('All notifications marked as read.');
    };

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Notifications & Safety Alerts
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Privacy-preserving in-app alerts for risk screenings, clinical follow-ups, and system activity.
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Mark all read ({unreadCount})
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
          {notifications.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No notifications yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed risk screenings and high-risk alerts will appear here without exposing sensitive patient symptoms.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors ${
                    n.read ? 'bg-white dark:bg-slate-900' : 'bg-emerald-50/40 dark:bg-emerald-950/20'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 p-2 rounded-lg shrink-0 ${
                        n.category === 'high_risk_alert'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                      }`}
                    >
                      {n.category === 'high_risk_alert' ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <Info className="w-4 h-4" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</span>
                        {!n.read && (
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                            · Unread
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                      <div className="text-xs text-slate-400 tabular-nums">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      className="shrink-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notification Preferences */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Alert Preferences</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'highRiskAlerts', label: 'Urgent High-Risk Screening Alerts', desc: 'Notify immediately when an assessment is classified High Risk.' },
              { key: 'followUpReminders', label: 'Clinical Follow-Up Reminders', desc: 'Track scheduled check-ins for exposed workers.' },
              { key: 'safetyDigests', label: 'Seasonal Spraying Safety Advisories', desc: 'PPE and heat/wind discipline reminders.' },
              { key: 'modelUpdates', label: 'ML Retraining & Version Logs', desc: 'Alert when researchers activate a new supervised classifier.' },
            ].map((item) => {
              const k = item.key as keyof typeof notifPrefs;
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{item.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPrefs[k]}
                    onChange={(e) => {
                      setNotifPrefs((prev) => ({ ...prev, [k]: e.target.checked }));
                      toast.success('Notification preference saved.');
                    }}
                    className="mt-0.5 accent-emerald-700 w-4 h-4"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // REPORTS MODE
  const handleExportAssessmentsCsv = () => {
    if (assessments.length === 0) {
      toast.info('No assessments available to export yet.');
      return;
    }
    downloadCsvFile(
      `AgroShield_Assessments_${new Date().toISOString().slice(0, 10)}.csv`,
      assessments.map((a) => ({
        assessmentRef: a.assessmentRef,
        date: a.createdAt,
        patientCode: a.patientCode || '',
        district: a.district || '',
        state: a.state || '',
        pesticideCategory: a.pesticideCategory,
        pesticideName: a.pesticideName || '',
        exposureDurationHours: a.exposureDurationHours ?? 0,
        symptomSeverity: a.symptomSeverity || '',
        predictedRisk: a.predictedRisk,
        highRiskProb: a.highRiskProbability ?? 0,
        emergencyTriggered: a.emergencyTriggered,
        modelName: a.modelName,
        modelVersion: a.modelVersion,
        isDemo: Boolean(a.isDemo),
      }))
    );
    toast.success(`Exported ${assessments.length} assessment records to CSV.`);
  };

  const handleExportPatientsCsv = () => {
    if (patients.length === 0) {
      toast.info('No registered worker profiles available to export yet.');
      return;
    }
    downloadCsvFile(
      `AgroShield_Workers_${new Date().toISOString().slice(0, 10)}.csv`,
      patients.map((p) => ({
        patientCode: p.patientCode,
        age: p.age,
        gender: p.gender,
        occupation: p.occupation,
        district: p.district,
        state: p.state,
        consentGiven: p.consentGiven,
        lastRiskLevel: p.lastRiskLevel || 'None',
        followUpDate: p.followUpDate || '',
        isDemo: Boolean(p.isDemo),
      }))
    );
    toast.success(`Exported ${patients.length} de-identified worker rows to CSV.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Reports & Clinical Exports
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Generate structured PDF assessment summaries, supervised ML evaluation tables, and CSV surveillance datasets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Current View
        </button>
      </div>

      {isDemoMode && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          Demo Mode active: exported reports are clearly tagged as demonstration data.
        </div>
      )}

      {/* Batch Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Assessments Surveillance CSV</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Export all {assessments.length} authorised risk screening records including categories, model versions, and probabilities.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportAssessmentsCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Download Assessments CSV
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <FileText className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">ML Evaluation Report (PDF)</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Landscape academic benchmark table covering accuracy, high-risk sensitivity, macro F1, ROC-AUC, and 5-fold CV across {models.length || 6} classifiers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (models.length === 0) {
                toast.error('ML metrics are still loading.');
                return;
              }
              downloadModelEvaluationPdf(models);
              toast.success('Downloaded ML evaluation PDF.');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Download ML Benchmark PDF
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">De-Identified Worker Registry CSV</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Export {patients.length} registered agricultural worker summaries (coded IDs without personal names) for district trend review.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportPatientsCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Download Worker CSV
          </button>
        </div>
      </div>

      {/* Individual Clinical PDF Reports Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Individual Assessment PDF Reports
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each downloadable PDF includes model version metadata, SHAP feature factors, and the mandatory clinical disclaimer.
            </p>
          </div>
        </div>
        {assessments.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No completed assessments yet. Run a risk screening to generate a downloadable clinical PDF report.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 font-semibold">Reference</th>
                  <th className="py-3 px-4 font-semibold">Worker / District</th>
                  <th className="py-3 px-4 font-semibold">Pesticide Class</th>
                  <th className="py-3 px-4 font-semibold">Classification</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {assessments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {a.assessmentRef}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {a.patientName || a.patientCode || 'Anonymous'} · {a.district || 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{a.pesticideCategory}</td>
                    <td className="py-3 px-4 font-semibold">
                      <span
                        className={
                          a.predictedRisk === 'High'
                            ? 'text-red-700 dark:text-red-400'
                            : a.predictedRisk === 'Moderate'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {a.predictedRisk} Risk
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssessment(a);
                          setActiveModule('assessment_results');
                        }}
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadAssessmentPdf(a);
                          toast.success(`Downloaded PDF for ${a.assessmentRef}`);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
