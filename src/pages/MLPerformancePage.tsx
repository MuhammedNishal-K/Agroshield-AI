import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from 'recharts';
import { Download, RefreshCw, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { downloadModelEvaluationPdf } from '../lib/pdfReports';
import type { ModelEvaluationMetrics } from '../../server/ml/types';

export function MLPerformancePage() {
  const [models, setModels] = useState<ModelEvaluationMetrics[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ml/metrics');
      if (!res.ok) throw new Error('Could not fetch supervised ML evaluation metrics.');
      const data = await res.json();
      const list = (data.models || []) as ModelEvaluationMetrics[];
      setModels(list);
      const active = list.find((m) => m.isActive) || list[0];
      if (active) setSelectedVersion(active.version);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed loading model metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  // Show latest benchmark batch (unique algorithms from top of history)
  const latestByAlgo = models.reduce<ModelEvaluationMetrics[]>((acc, m) => {
    if (!acc.some((x) => x.algorithmId === m.algorithmId)) acc.push(m);
    return acc;
  }, []);

  const selected = models.find((m) => m.version === selectedVersion) || latestByAlgo[0] || null;

  const comparisonData = latestByAlgo.map((m) => ({
    name: m.modelName
      .replace(' Classifier', '')
      .replace(' (Multinomial)', '')
      .replace(' (Linear OvR)', '')
      .replace(/ \(k=\d+\)/, ''),
    Accuracy: Number((m.accuracy * 100).toFixed(1)),
    'High-Risk Sensitivity': Number((m.highRiskSensitivity * 100).toFixed(1)),
    'Macro F1': Number((m.macroF1 * 100).toFixed(1)),
    'ROC-AUC': Number((m.rocAucHighRisk * 100).toFixed(1)),
  }));

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
        <span>Loading calculated supervised ML metrics...</span>
      </div>
    );
  }

  if (error || !selected) {
    return (
      <div className="p-8 rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-200 space-y-3">
        <div className="font-semibold">Unable to retrieve model evaluation metrics</div>
        <p className="text-xs">{error}</p>
        <button
          type="button"
          onClick={loadMetrics}
          className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const cmLabels = ['Low', 'Moderate', 'High'];
  const cmMax = Math.max(1, ...selected.confusionMatrix.flat());

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Held-out Stratified Test Evaluation · 5-Fold Cross-Validation · Zero Data Leakage
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            Supervised ML Model Performance Dashboard
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadMetrics}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              downloadModelEvaluationPdf(latestByAlgo);
              toast.success('Model evaluation PDF downloaded.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Evaluation PDF</span>
          </button>
        </div>
      </div>

      {/* Synthetic Dataset Transparency Banner */}
      {selected.isSyntheticDataset && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>Synthetic Demonstration Dataset Active ({selected.datasetName}):</strong> Every
            metric below is authentically calculated on the held-out stratified test split, but
            synthetic-data performance illustrates ML engineering methodology and does{' '}
            <strong>not</strong> establish clinical diagnostic accuracy.
          </span>
        </div>
      )}

      {/* Algorithm Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {latestByAlgo.map((m) => (
          <button
            key={m.version}
            type="button"
            onClick={() => setSelectedVersion(m.version)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              selected.version === m.version
                ? 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-700 dark:border-emerald-500'
                : 'bg-white dark:bg-[#0F1E17] border-slate-200 dark:border-emerald-950 hover:border-emerald-600'
            }`}
          >
            <span>{m.modelName.replace(' Classifier', '')}</span>
            {m.isActive && (
              <span className="ml-2 text-[10px] font-mono text-emerald-300">ACTIVE</span>
            )}
          </button>
        ))}
      </div>

      {/* 6 KPI Cards for Selected Model */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'High-Risk Sensitivity', val: `${(selected.highRiskSensitivity * 100).toFixed(1)}%`, highlight: true },
          { label: 'High-Risk Specificity', val: `${(selected.highRiskSpecificity * 100).toFixed(1)}%` },
          { label: 'Test Accuracy', val: `${(selected.accuracy * 100).toFixed(1)}%` },
          { label: 'Macro F1-Score', val: `${(selected.macroF1 * 100).toFixed(1)}%` },
          { label: 'ROC-AUC (High)', val: selected.rocAucHighRisk.toFixed(3) },
          { label: '5-Fold CV Acc', val: `${(selected.cvMeanAccuracy * 100).toFixed(1)}%` },
        ].map((k) => (
          <div
            key={k.label}
            className="p-4 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{k.label}</div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${
                k.highlight ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
              }`}
            >
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Model Comparison Bar Chart */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Cross-Algorithm Benchmark Comparison</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Model selection prioritizes High-Risk Sensitivity (60%) + Macro F1 (40%) rather than accuracy alone.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-400 tabular-nums">
            Train: {selected.trainSize} · Test: {selected.testSize} · SMOTE: {selected.smoteApplied ? 'Train Folds Only' : 'Off'}
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="High-Risk Sensitivity" fill="#0D3B2A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Macro F1" fill="#059669" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Accuracy" fill="#64748B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Confusion Matrix + Classification Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Confusion Matrix ({selected.modelName})</h3>
            <span className="text-[11px] font-mono text-slate-400">Rows = Actual · Cols = Pred</span>
          </div>
          <table className="w-full text-center text-xs border-collapse">
            <thead>
              <tr>
                <th className="p-2 text-left text-slate-400">Actual \ Pred</th>
                {cmLabels.map((l) => (
                  <th key={l} className="p-2 font-semibold">{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {selected.confusionMatrix.map((row, rIdx) => (
                <tr key={cmLabels[rIdx]}>
                  <td className="p-2 text-left font-semibold">{cmLabels[rIdx]}</td>
                  {row.map((cell, cIdx) => {
                    const intensity = cell / cmMax;
                    const isDiag = rIdx === cIdx;
                    const bg = isDiag
                      ? `rgba(5, 150, 105, ${0.14 + intensity * 0.55})`
                      : cell > 0
                        ? `rgba(220, 38, 38, ${0.12 + intensity * 0.45})`
                        : 'transparent';
                    return (
                      <td
                        key={cIdx}
                        style={{ backgroundColor: bg }}
                        className="p-3.5 font-mono tabular-nums font-bold border border-slate-200 dark:border-emerald-950 rounded"
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-1">
            5-Fold CV Scores: [{selected.cvFoldScores.map((s) => `${(s * 100).toFixed(1)}%`).join(', ')}] · σ = {(selected.cvStdAccuracy * 100).toFixed(2)}%
          </div>
        </div>

        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Per-Class Classification Report</h3>
            <span className="text-[11px] font-mono text-slate-400">
              Trained in {selected.trainingDurationMs} ms · {selected.version}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-emerald-950 text-slate-500">
                  <th className="py-2 pr-4">Class</th>
                  <th className="py-2 pr-4 text-right">Precision</th>
                  <th className="py-2 pr-4 text-right">Recall (Sensitivity)</th>
                  <th className="py-2 pr-4 text-right">Specificity</th>
                  <th className="py-2 pr-4 text-right">F1-Score</th>
                  <th className="py-2 text-right">Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60 font-mono tabular-nums">
                {selected.classificationReport.map((r) => (
                  <tr key={r.label}>
                    <td className="py-3 pr-4 font-sans font-semibold">{r.label} Risk</td>
                    <td className="py-3 pr-4 text-right">{(r.precision * 100).toFixed(1)}%</td>
                    <td className="py-3 pr-4 text-right font-semibold">{(r.recall * 100).toFixed(1)}%</td>
                    <td className="py-3 pr-4 text-right">{(r.specificity * 100).toFixed(1)}%</td>
                    <td className="py-3 pr-4 text-right">{(r.f1 * 100).toFixed(1)}%</td>
                    <td className="py-3 text-right">{r.support}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-6 gap-y-1 pt-2 border-t border-slate-100 dark:border-emerald-950">
            <span>Last trained: {new Date(selected.trainedAt).toLocaleString()}</span>
            <span>
              Status:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {selected.isActive ? 'Active Production Classifier' : 'Benchmarked Candidate'}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* ROC Curve, PR Curve & Global Permutation Feature Importance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">ROC Curve (High Risk OvR)</h3>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
              AUC {selected.rocAucHighRisk.toFixed(3)}
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={selected.rocCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                <XAxis dataKey="x" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} name="FPR" />
                <YAxis dataKey="y" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} name="TPR" />
                <Tooltip />
                <Line type="monotone" dataKey="y" name="True Positive Rate" stroke="#059669" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Precision-Recall Curve</h3>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
              PR-AUC {selected.prAucHighRisk.toFixed(3)}
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={selected.prCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                <XAxis dataKey="x" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} name="Recall" />
                <YAxis dataKey="y" type="number" domain={[0, 1]} tick={{ fontSize: 10 }} name="Precision" />
                <Tooltip />
                <Line type="monotone" dataKey="y" name="Precision" stroke="#0D3B2A" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Global Feature Importance</h3>
            <span className="text-[11px] text-slate-400">Permutation F1 drop</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={selected.featureImportance.slice(0, 8).map((f) => ({
                  name: f.featureLabel.length > 18 ? `${f.featureLabel.slice(0, 17)}…` : f.featureLabel,
                  score: Number((f.importance * 100).toFixed(1)),
                }))}
                layout="vertical"
                margin={{ left: 6 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                <XAxis type="number" unit="%" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="score" name="Relative Importance %" fill="#059669" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Model Governance Note */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-3">
        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Zero-Leakage Guarantee:</strong> Feature scaling, median imputation, and SMOTE
          minority oversampling are fitted strictly within each training fold and never applied to
          validation or held-out test records. See <code className="font-mono">/ml-backend/train_pipeline.py</code> for
          the companion Python Scikit-learn &amp; XGBoost Joblib pipeline.
        </p>
      </div>
    </div>
  );
}
