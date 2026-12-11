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
} from 'recharts';
import {
  Upload,
  Play,
  RotateCcw,
  Download,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Database,
  FlaskConical,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import type { AlgorithmId, DatasetEDA, ModelEvaluationMetrics } from '../../server/ml/types';

const ALL_ALGORITHMS: { id: AlgorithmId; label: string }[] = [
  { id: 'random_forest', label: 'Random Forest' },
  { id: 'gradient_boosting', label: 'Gradient Boosting' },
  { id: 'logistic_regression', label: 'Logistic Regression' },
  { id: 'decision_tree', label: 'Decision Tree' },
  { id: 'svm', label: 'Linear SVM' },
  { id: 'knn', label: 'K-Nearest Neighbours' },
];

export function ResearchLabPage({ initialTab = 'lab' }: { initialTab?: 'lab' | 'dataset' }) {
  const { getAuthToken, isDemoMode, isResearcher, isAdmin, logAuditEvent } = useApp();
  const [tab, setTab] = useState<'lab' | 'dataset'>(initialTab);
  const [eda, setEda] = useState<DatasetEDA | null>(null);
  const [models, setModels] = useState<ModelEvaluationMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [training, setTraining] = useState(false);

  // Training hyperparameters
  const [selectedAlgos, setSelectedAlgos] = useState<AlgorithmId[]>([
    'random_forest',
    'gradient_boosting',
    'logistic_regression',
    'decision_tree',
    'svm',
    'knn',
  ]);
  const [testSplitRatio, setTestSplitRatio] = useState(0.2);
  const [useSmote, setUseSmote] = useState(true);
  const [nEstimators, setNEstimators] = useState(35);
  const [maxDepth, setMaxDepth] = useState(7);
  const [kNeighbors, setKNeighbors] = useState(7);

  // CSV upload & export state
  const [datasetName, setDatasetName] = useState('');
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/ml/metrics');
      const data = await res.json();
      setEda(data.dataset);
      setModels(data.models || []);
    } catch {
      toast.error('Could not load research laboratory state.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const canMutateModels = !isDemoMode && (isResearcher || isAdmin);

  const handleTrain = async () => {
    if (!canMutateModels) {
      toast.error('Sign in with a verified Researcher or Administrator account to execute live model training.');
      return;
    }
    if (selectedAlgos.length === 0) {
      toast.error('Select at least one supervised learning algorithm.');
      return;
    }
    setTraining(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/ml/train', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          algorithms: selectedAlgos,
          testSplitRatio,
          useSmote,
          nEstimators,
          maxDepth,
          kNeighbors,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Training failed.');
      setModels(data.allModels || []);
      await logAuditEvent(
        'TRAIN_MODELS',
        'modelVersions',
        `Trained ${selectedAlgos.length} classifiers (SMOTE=${useSmote}, active=${data.activeModel?.version})`
      );
      toast.success(`Training finished! Best model activated: ${data.activeModel?.modelName}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Model training failed.');
    } finally {
      setTraining(false);
    }
  };

  const handleActivateModel = async (versionId: string) => {
    if (!canMutateModels) {
      toast.error('Verified Researcher or Admin authentication is required to activate or rollback models.');
      return;
    }
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/ml/models/activate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ versionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Activation failed.');
      setModels(data.allModels || []);
      await logAuditEvent('ACTIVATE_MODEL', 'modelVersions', `Activated model version ${versionId}`, versionId);
      toast.success(`Activated model ${versionId}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to switch active model.');
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canMutateModels) {
      toast.error('Sign in as a verified Researcher or Administrator to upload datasets.');
      return;
    }
    setUploadingCsv(true);
    try {
      const csvText = await file.text();
      const token = await getAuthToken();
      const res = await fetch('/api/ml/dataset/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          csvText,
          datasetName: datasetName.trim() || file.name.replace(/\.csv$/i, ''),
          isSynthetic: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'CSV validation failed.');
      setEda(data.eda);
      await logAuditEvent('UPLOAD_DATASET', 'datasets', `Uploaded CSV dataset ${data.eda.name} (${data.eda.cleanedRows} cleaned rows)`);
      toast.success(`Dataset "${data.eda.name}" loaded (${data.eda.cleanedRows} valid rows).`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to parse CSV dataset.');
    } finally {
      setUploadingCsv(false);
      e.target.value = '';
    }
  };

  const handleResetDataset = async () => {
    if (!canMutateModels) {
      toast.error('Verified Researcher or Admin authentication required.');
      return;
    }
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/ml/dataset/reset', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (res.ok) {
        setEda(data.eda);
        toast.success('Restored clearly labeled Synthetic Demonstration Cohort.');
      }
    } catch {
      toast.error('Could not reset dataset.');
    }
  };

  const handleExportCsv = async () => {
    if (exportingCsv) return;
    if (!canMutateModels) {
      toast.error('Verified Researcher or Administrator authentication is required to export the cleaned CSV dataset.');
      return;
    }
    setExportingCsv(true);
    try {
      const token = await getAuthToken();
      if (!token) {
        toast.error('Authentication token unavailable. Please sign in again and retry.');
        return;
      }
      const res = await fetch('/api/ml/dataset/export', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        let message = 'Could not export cleaned CSV dataset.';
        if (res.status === 401) {
          message = 'Your session has expired. Please sign in again to export the dataset.';
        } else if (res.status === 403) {
          message = 'Verified Researcher or Administrator privileges are required to export the dataset CSV.';
        } else {
          try {
            const errBody = await res.json();
            if (typeof errBody?.error === 'string' && errBody.error.trim()) {
              message = errBody.error;
            }
          } catch {
            // keep safe default error message
          }
        }
        toast.error(message);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'agroshield_cleaned_dataset.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      toast.success('Cleaned dataset CSV downloaded.');
    } catch {
      toast.error('Could not export cleaned CSV dataset. Please try again.');
    } finally {
      setExportingCsv(false);
    }
  };

  const exportMetadataJson = () => {
    const blob = new Blob([JSON.stringify({ dataset: eda, models }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'agroshield_model_metadata.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !eda) {
    return (
      <div className="p-12 flex items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
        <span>Loading Research Laboratory &amp; EDA...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {tab === 'dataset' ? 'Dataset Management & EDA' : 'Research Laboratory & Model Training'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Active Dataset: <strong>{eda.name}</strong> ({eda.cleanedRows} cleaned rows ·{' '}
            {eda.isSynthetic ? 'Synthetic Demonstration Cohort' : 'Uploaded Research Dataset'})
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#0F1E17] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('dataset')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'dataset' ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>Dataset & EDA</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('lab')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'lab' ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Training & Versions</span>
            </button>
          </div>
        </div>
      </div>

      {!canMutateModels && (
        <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Read-only preview: Sign in with a verified Researcher or Administrator account to upload
            custom CSV datasets, launch training runs, or activate/rollback model versions.
          </span>
        </div>
      )}

      {tab === 'dataset' && (
        <div className="space-y-6">
          {/* Upload & Export Controls */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3 flex-1">
              <div className="min-w-[200px] flex-1">
                <label className="block text-xs font-medium mb-1">Custom Dataset Label</label>
                <input
                  type="text"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  placeholder="e.g., District Hospital Toxicology Study 2026"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer">
                {uploadingCsv ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>Upload CSV Dataset</span>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exportingCsv || !canMutateModels}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 hover:border-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {exportingCsv ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{exportingCsv ? 'Exporting CSV...' : 'Export Cleaned CSV'}</span>
              </button>
              <button
                type="button"
                onClick={handleResetDataset}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-emerald-900 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo</span>
              </button>
            </div>
          </div>

          {/* Dataset Quality KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Raw Records Loaded', val: eda.totalRows },
              { label: 'Cleaned Unique Rows', val: eda.cleanedRows },
              { label: 'Duplicates Removed', val: eda.duplicateRowsRemoved },
              { label: 'Encoded ML Features', val: eda.featureCount },
            ].map((k) => (
              <div key={k.label} className="p-4 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
                <div className="text-xs text-slate-500">{k.label}</div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-1">{k.val}</div>
              </div>
            ))}
          </div>

          {/* Class Distribution + Feature Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
              <h3 className="text-sm font-bold">Target Class Distribution</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={eda.classDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Records" fill="#0D3B2A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
              <h3 className="text-sm font-bold">PPE Protection Count by Risk Class</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={eda.featureDistributions[1]?.bins || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Low" stackId="a" fill="#16A34A" />
                    <Bar dataKey="Moderate" stackId="a" fill="#D97706" />
                    <Bar dataKey="High" stackId="a" fill="#DC2626" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Pearson Correlation Heatmap */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Pearson Correlation Heatmap (Numeric Features & Risk Tier)</h3>
              <span className="text-[11px] text-slate-400">−1.0 (Inverse) to +1.0 (Positive)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-[11px] font-mono tabular-nums border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 text-left font-sans">Feature</th>
                    {eda.correlationMatrix.labels.map((l) => (
                      <th key={l} className="p-2 font-sans font-semibold">{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {eda.correlationMatrix.matrix.map((row, rIdx) => (
                    <tr key={eda.correlationMatrix.labels[rIdx]}>
                      <td className="p-2 text-left font-sans font-semibold whitespace-nowrap">
                        {eda.correlationMatrix.labels[rIdx]}
                      </td>
                      {row.map((val, cIdx) => {
                        const mag = Math.min(1, Math.abs(val));
                        const bg =
                          val >= 0
                            ? `rgba(5, 150, 105, ${0.08 + mag * 0.55})`
                            : `rgba(220, 38, 38, ${0.08 + mag * 0.55})`;
                        return (
                          <td
                            key={cIdx}
                            style={{ backgroundColor: bg }}
                            className="p-2 border border-slate-200 dark:border-emerald-950"
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Statistical Summary & Missing Values */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
              <h3 className="text-sm font-bold">Numeric Feature Statistical Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-emerald-950 text-slate-500">
                      <th className="py-2 pr-3">Feature</th>
                      <th className="py-2 pr-3 text-right">Min</th>
                      <th className="py-2 pr-3 text-right">Median</th>
                      <th className="py-2 pr-3 text-right">Mean</th>
                      <th className="py-2 pr-3 text-right">Std Dev</th>
                      <th className="py-2 text-right">Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60 font-mono tabular-nums">
                    {eda.numericSummary.map((s) => (
                      <tr key={s.column}>
                        <td className="py-2.5 pr-3 font-sans font-medium">{s.label}</td>
                        <td className="py-2.5 pr-3 text-right">{s.min}</td>
                        <td className="py-2.5 pr-3 text-right">{s.median}</td>
                        <td className="py-2.5 pr-3 text-right">{s.mean}</td>
                        <td className="py-2.5 pr-3 text-right">{s.std}</td>
                        <td className="py-2.5 text-right">{s.max}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-3">
              <h3 className="text-sm font-bold">Missing Value Audit</h3>
              <div className="space-y-2 text-xs max-h-64 overflow-y-auto">
                {eda.missingValueCounts
                  .filter((m) => m.missingCount > 0)
                  .map((m) => (
                    <div key={m.column} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-emerald-950/60">
                      <span className="font-mono">{m.column}</span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {m.missingCount} ({m.missingPercent}%)
                      </span>
                    </div>
                  ))}
                {eda.missingValueCounts.every((m) => m.missingCount === 0) && (
                  <p className="text-slate-500">Zero missing values detected in current dataset.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'lab' && (
        <div className="space-y-6">
          {/* Training Configuration Panel */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">Configure & Launch Supervised Training Run</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Trains selected classifiers with stratified CV and activates the highest High-Risk Sensitivity model.
                </p>
              </div>
              <button
                type="button"
                onClick={exportMetadataJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Model JSON</span>
              </button>
            </div>

            <div>
              <div className="text-xs font-semibold mb-2">Algorithms to Train & Benchmark</div>
              <div className="flex flex-wrap gap-2">
                {ALL_ALGORITHMS.map((a) => {
                  const sel = selectedAlgos.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() =>
                        setSelectedAlgos((prev) =>
                          prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                        )
                      }
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        sel
                          ? 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-700'
                          : 'border-slate-300 dark:border-emerald-900'
                      }`}
                    >
                      {a.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block font-medium mb-1">
                  Test Split Ratio: <span className="font-mono">{Math.round(testSplitRatio * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0.15}
                  max={0.35}
                  step={0.05}
                  value={testSplitRatio}
                  onChange={(e) => setTestSplitRatio(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Ensemble Estimators: <span className="font-mono">{nEstimators}</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={60}
                  step={5}
                  value={nEstimators}
                  onChange={(e) => setNEstimators(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  Tree Max Depth: <span className="font-mono">{maxDepth}</span>
                </label>
                <input
                  type="range"
                  min={3}
                  max={10}
                  step={1}
                  value={maxDepth}
                  onChange={(e) => setMaxDepth(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">
                  KNN Neighbors (k): <span className="font-mono">{kNeighbors}</span>
                </label>
                <input
                  type="range"
                  min={3}
                  max={13}
                  step={2}
                  value={kNeighbors}
                  onChange={(e) => setKNeighbors(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-emerald-950">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSmote}
                  onChange={(e) => setUseSmote(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>Apply SMOTE oversampling strictly inside training folds (Zero Test Leakage)</span>
              </label>

              <button
                type="button"
                disabled={training || !canMutateModels}
                onClick={handleTrain}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {training ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>{training ? 'Training & Validating...' : 'Run Training Experiment'}</span>
              </button>
            </div>
          </div>

          {/* Model Version Registry & Rollback */}
          <div className="rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-emerald-950 flex items-center justify-between">
              <h3 className="text-sm font-bold">Model Version Registry & Activation / Rollback</h3>
              <span className="text-xs text-slate-400 tabular-nums">{models.length} versions stored</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0B1712] border-b border-slate-200 dark:border-emerald-950 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Version ID</th>
                    <th className="py-3 px-4">Algorithm</th>
                    <th className="py-3 px-4 text-right">High-Risk Sens.</th>
                    <th className="py-3 px-4 text-right">Macro F1</th>
                    <th className="py-3 px-4 text-right">Accuracy</th>
                    <th className="py-3 px-4 text-right">ROC-AUC</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60 font-mono tabular-nums">
                  {models.map((m) => (
                    <tr key={m.version} className="hover:bg-slate-50 dark:hover:bg-emerald-950/30">
                      <td className="py-3 px-4 font-semibold">{m.version}</td>
                      <td className="py-3 px-4 font-sans">{m.modelName}</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                        {(m.highRiskSensitivity * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right">{(m.macroF1 * 100).toFixed(1)}%</td>
                      <td className="py-3 px-4 text-right">{(m.accuracy * 100).toFixed(1)}%</td>
                      <td className="py-3 px-4 text-right">{m.rocAucHighRisk.toFixed(3)}</td>
                      <td className="py-3 px-4 text-right font-sans">
                        {m.isActive ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canMutateModels}
                            onClick={() => handleActivateModel(m.version)}
                            className="text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-700 underline disabled:opacity-40 cursor-pointer"
                          >
                            Activate / Rollback
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
