import React, { useMemo } from 'react';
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
import { Download, MapPin, ShieldCheck } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { downloadCsvFile } from '../lib/pdfReports';

export function AnalyticsExposurePage({ mode = 'analytics' }: { mode?: 'analytics' | 'exposure' }) {
  const { assessments } = useApp();

  const categoryRiskStack = useMemo(() => {
    const map = new Map<string, { category: string; Low: number; Moderate: number; High: number }>();
    assessments.forEach((a) => {
      const key = a.pesticideCategory.replace(' / Unknown', '');
      const row = map.get(key) || { category: key, Low: 0, Moderate: 0, High: 0 };
      row[a.predictedRisk]++;
      map.set(key, row);
    });
    return Array.from(map.values());
  }, [assessments]);

  const ppeUsageData = useMemo(() => {
    const items = ['Gloves', 'Mask', 'Protective clothing', 'Safety goggles'];
    const total = Math.max(1, assessments.length);
    return items.map((item) => {
      const worn = assessments.filter((a) => (a.ppeUsed || []).includes(item)).length;
      return {
        item,
        worn,
        compliancePct: Math.round((worn / total) * 100),
      };
    });
  }, [assessments]);

  const districtHeatmap = useMemo(() => {
    const map = new Map<
      string,
      { district: string; state: string; total: number; high: number; moderate: number; avgDuration: number }
    >();
    assessments.forEach((a) => {
      const dist = (a.district || 'Unspecified').trim();
      const cur = map.get(dist) || {
        district: dist,
        state: a.state || 'India',
        total: 0,
        high: 0,
        moderate: 0,
        avgDuration: 0,
      };
      cur.total++;
      if (a.predictedRisk === 'High') cur.high++;
      if (a.predictedRisk === 'Moderate') cur.moderate++;
      cur.avgDuration += a.exposureDurationHours ?? 0;
      map.set(dist, cur);
    });
    return Array.from(map.values())
      .map((d) => ({ ...d, avgDuration: Number((d.avgDuration / Math.max(1, d.total)).toFixed(1)) }))
      .sort((a, b) => b.high - a.high || b.total - a.total);
  }, [assessments]);

  const routeStats = useMemo(() => {
    const routes = ['Skin contact', 'Inhalation', 'Ingestion', 'Eye contact'];
    return routes.map((r) => ({
      route: r,
      cases: assessments.filter((a) => (a.exposureRoutes || []).includes(r)).length,
      highCases: assessments.filter(
        (a) => (a.exposureRoutes || []).includes(r) && a.predictedRisk === 'High'
      ).length,
    }));
  }, [assessments]);

  const avgDuration = useMemo(() => {
    if (assessments.length === 0) return 0;
    const sum = assessments.reduce((s, a) => s + (a.exposureDurationHours ?? 0), 0);
    return Number((sum / assessments.length).toFixed(1));
  }, [assessments]);

  const ppeZeroPct = useMemo(() => {
    if (assessments.length === 0) return 0;
    const none = assessments.filter((a) => (a.ppeUsed || []).length === 0).length;
    return Math.round((none / assessments.length) * 100);
  }, [assessments]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Privacy-Preserving Aggregated Statistics · Zero Individual PII Exposed
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            {mode === 'exposure' ? 'Exposure & PPE Compliance Monitoring' : 'Epidemiological Analytics & Regional Patterns'}
          </h2>
        </div>

        <button
          type="button"
          disabled={districtHeatmap.length === 0}
          onClick={() =>
            downloadCsvFile(
              'agroshield_anonymized_district_analytics.csv',
              districtHeatmap.map((d) => ({
                District: d.district,
                State: d.state,
                TotalAssessments: d.total,
                HighRiskCount: d.high,
                ModerateRiskCount: d.moderate,
                AvgExposureHours: d.avgDuration,
              }))
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Anonymised CSV</span>
        </button>
      </div>

      {/* Key Exposure Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
          <div className="text-xs text-slate-500">Analyzed Screenings</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{assessments.length}</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
          <div className="text-xs text-slate-500">Mean Exposure Duration</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{avgDuration} hrs</div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
          <div className="text-xs text-slate-500">Zero-PPE Exposure Rate</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-amber-700 dark:text-amber-400">
            {ppeZeroPct}%
          </div>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
          <div className="text-xs text-slate-500">Districts Tracked</div>
          <div className="text-2xl font-bold font-mono tabular-nums mt-1">{districtHeatmap.length}</div>
        </div>
      </div>

      {assessments.length === 0 ? (
        <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] text-center text-sm text-slate-500">
          No assessment records available yet for aggregated analytics. Complete risk screenings to populate exposure charts and district patterns.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Risk by Chemical Class */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <h3 className="text-sm font-bold">Risk Distribution by Pesticide Category</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryRiskStack}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Low" stackId="r" fill="#16A34A" />
                    <Bar dataKey="Moderate" stackId="r" fill="#D97706" />
                    <Bar dataKey="High" stackId="r" fill="#DC2626" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Exposure Routes vs High Risk */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <h3 className="text-sm font-bold">Exposure Route Frequency vs. High-Risk Cases</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={routeStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="route" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="cases" name="Total Reported" fill="#0D3B2A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="highCases" name="High-Risk Cases" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* PPE Compliance & Anonymised District Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-sm font-bold">PPE Usage Compliance</h3>
              </div>
              <div className="space-y-3.5 text-xs">
                {ppeUsageData.map((p) => (
                  <div key={p.item} className="space-y-1">
                    <div className="flex justify-between">
                      <span>{p.item}</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {p.compliancePct}% ({p.worn}/{assessments.length})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-emerald-950 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${p.compliancePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold">Anonymised District Exposure Heatmap</h3>
                </div>
                <span className="text-[11px] text-slate-400">Aggregated regional view</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {districtHeatmap.map((d) => {
                  const highRatio = d.high / Math.max(1, d.total);
                  const borderTone =
                    highRatio >= 0.4
                      ? 'border-red-300 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20'
                      : highRatio > 0 || d.moderate > 0
                        ? 'border-amber-300 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20';
                  return (
                    <div key={d.district} className={`p-4 rounded-xl border ${borderTone} text-xs`}>
                      <div className="flex justify-between items-baseline">
                        <span className="font-bold text-sm">{d.district}</span>
                        <span className="text-[11px] text-slate-500">{d.state}</span>
                      </div>
                      <div className="mt-2 font-mono tabular-nums flex justify-between text-[11px]">
                        <span>Total: {d.total}</span>
                        <span className="text-red-700 dark:text-red-400">High: {d.high}</span>
                        <span className="text-amber-700 dark:text-amber-400">Mod: {d.moderate}</span>
                        <span>Avg: {d.avgDuration}h</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
