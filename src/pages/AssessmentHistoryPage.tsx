import React, { useMemo, useState } from 'react';
import { Download, Search, GitCompare, ArrowUpRight, FileText } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { downloadAssessmentPdf, downloadCsvFile } from '../lib/pdfReports';

export function AssessmentHistoryPage() {
  const { assessments, setSelectedAssessment, setActiveModule } = useApp();
  const [queryText, setQueryText] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | 'Low' | 'Moderate' | 'High'>('All');
  const [catFilter, setCatFilter] = useState<string>('All');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(assessments.map((a) => a.pesticideCategory)))],
    [assessments]
  );

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return assessments.filter((a) => {
      if (riskFilter !== 'All' && a.predictedRisk !== riskFilter) return false;
      if (catFilter !== 'All' && a.pesticideCategory !== catFilter) return false;
      if (q) {
        const hay = `${a.assessmentRef} ${a.patientName || ''} ${a.patientCode || ''} ${a.pesticideName || ''} ${a.district || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assessments, riskFilter, catFilter, queryText]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    );
  };

  const comparePair = compareIds
    .map((id) => assessments.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Assessment History</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Search, filter, compare two screenings side-by-side, or export PDF/CSV reports.
          </p>
        </div>
        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() =>
            downloadCsvFile(
              'agroshield_assessment_history.csv',
              filtered.map((a) => ({
                Ref: a.assessmentRef,
                Date: a.createdAt.slice(0, 10),
                Patient: a.patientName || 'Anonymous',
                District: a.district || '',
                Category: a.pesticideCategory,
                DurationHrs: a.exposureDurationHours ?? 0,
                Symptoms: (a.symptoms || []).join('; '),
                Risk: a.predictedRisk,
                HighProb: a.highRiskProbability ?? 0,
                Model: a.modelName,
              }))
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Filtered CSV</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search by ref ID, worker name, product, or district..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-emerald-900 bg-transparent"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1712] rounded-lg">
          {(['All', 'Low', 'Moderate', 'High'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRiskFilter(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                riskFilter === r
                  ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Side-by-Side Assessment Comparison Panel */}
      {comparePair.length === 2 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-emerald-700/40 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <GitCompare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Side-by-Side Assessment Comparison</span>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:underline cursor-pointer"
            >
              Clear comparison
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            {comparePair.map((item) => (
              <div key={item.id} className="space-y-2 p-4 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                <div className="flex justify-between font-mono font-semibold">
                  <span>{item.assessmentRef}</span>
                  <span>{item.predictedRisk} Risk</span>
                </div>
                <div>Worker: {item.patientName || 'Anonymous'} · {item.district || 'N/A'}</div>
                <div>Category: {item.pesticideCategory} ({item.exposureDurationHours ?? 0} hrs)</div>
                <div>PPE Items: {(item.ppeUsed || []).join(', ') || 'None'}</div>
                <div>Symptoms ({(item.symptoms || []).length}): {(item.symptoms || []).join(', ') || 'None'}</div>
                <div className="font-mono tabular-nums">
                  Probabilities — L: {((item.lowRiskProbability ?? 0) * 100).toFixed(1)}% · M:{' '}
                  {((item.moderateRiskProbability ?? 0) * 100).toFixed(1)}% · H:{' '}
                  {((item.highRiskProbability ?? 0) * 100).toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Records Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching assessments found. Adjust your filters or run a new risk assessment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#0B1712] border-b border-slate-200 dark:border-emerald-950 text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-medium">Compare</th>
                  <th className="py-3 px-4 font-medium">Reference</th>
                  <th className="py-3 px-4 font-medium">Worker & Date</th>
                  <th className="py-3 px-4 font-medium">Pesticide Class</th>
                  <th className="py-3 px-4 font-medium">Duration / PPE</th>
                  <th className="py-3 px-4 font-medium">Classification</th>
                  <th className="py-3 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-emerald-950/30">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(a.id)}
                        onChange={() => toggleCompare(a.id)}
                        aria-label={`Select ${a.assessmentRef} for comparison`}
                        className="rounded border-slate-300 text-emerald-700 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold">
                      {a.assessmentRef}
                      {a.isDemo && <div className="text-[10px] font-sans text-slate-400">Demo</div>}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {a.patientName || a.patientCode || 'Anonymous'}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {a.createdAt.slice(0, 10)} · {a.district || 'Unspecified'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div>{a.pesticideCategory}</div>
                      <div className="text-[11px] text-slate-400">{a.pesticideName || 'Unspecified'}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {a.exposureDurationHours ?? 0}h · {(a.ppeUsed || []).length}/4 PPE
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          a.predictedRisk === 'High'
                            ? 'text-red-700 dark:text-red-400'
                            : a.predictedRisk === 'Moderate'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {a.predictedRisk} Risk
                      </span>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        H: {((a.highRiskProbability ?? 0) * 100).toFixed(0)}%
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => downloadAssessmentPdf(a)}
                        title="Download PDF Report"
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssessment(a);
                          setActiveModule('assessment_results');
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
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
