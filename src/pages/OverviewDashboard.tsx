import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import {
  ClipboardPlus,
  ScanLine,
  ShieldAlert,
  Download,
  Search,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { downloadCsvFile } from '../lib/pdfReports';

const RISK_COLORS: Record<string, string> = {
  Low: '#16A34A',
  Moderate: '#D97706',
  High: '#DC2626',
};

export function OverviewDashboard() {
  const {
    profile,
    isDemoMode,
    patients,
    assessments,
    dataLoading,
    setActiveModule,
    setSelectedAssessment,
  } = useApp();

  const [rangeDays, setRangeDays] = useState<'all' | '7' | '30' | '90'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = useMemo(() => {
    const now = Date.now();
    const q = searchTerm.trim().toLowerCase();
    return assessments.filter((a) => {
      if (rangeDays !== 'all') {
        const diffDays = (now - new Date(a.createdAt).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > Number(rangeDays)) return false;
      }
      if (q) {
        const hay = `${a.assessmentRef} ${a.patientName || ''} ${a.pesticideCategory} ${a.district || ''} ${a.predictedRisk}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assessments, rangeDays, searchTerm]);

  const counts = useMemo(() => {
    const low = filtered.filter((a) => a.predictedRisk === 'Low').length;
    const mod = filtered.filter((a) => a.predictedRisk === 'Moderate').length;
    const high = filtered.filter((a) => a.predictedRisk === 'High').length;
    return { total: filtered.length, low, mod, high };
  }, [filtered]);

  const riskDonutData = useMemo(
    () =>
      [
        { name: 'Low Risk', value: counts.low, key: 'Low' },
        { name: 'Moderate Risk', value: counts.mod, key: 'Moderate' },
        { name: 'High Risk', value: counts.high, key: 'High' },
      ].filter((d) => d.value > 0),
    [counts]
  );

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((a) => {
      map.set(a.pesticideCategory, (map.get(a.pesticideCategory) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name: name.replace(' / Unknown', ''), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filtered]);

  const symptomData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((a) => {
      (a.symptoms || []).forEach((s) => map.set(s, (map.get(s) || 0) + 1));
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [filtered]);

  const trendData = useMemo(() => {
    const byDate = new Map<string, { date: string; total: number; high: number }>();
    [...filtered]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .forEach((a) => {
        const d = a.createdAt.slice(0, 10);
        const cur = byDate.get(d) || { date: d.slice(5), total: 0, high: 0 };
        cur.total += 1;
        if (a.predictedRisk === 'High') cur.high += 1;
        byDate.set(d, cur);
      });
    return Array.from(byDate.values()).slice(-12);
  }, [filtered]);

  const ageGroupData = useMemo(() => {
    const buckets = [
      { group: '18–30', count: 0 },
      { group: '31–45', count: 0 },
      { group: '46–60', count: 0 },
      { group: '60+', count: 0 },
    ];
    filtered.forEach((a) => {
      const age = a.age ?? 35;
      if (age <= 30) buckets[0].count++;
      else if (age <= 45) buckets[1].count++;
      else if (age <= 60) buckets[2].count++;
      else buckets[3].count++;
    });
    return buckets;
  }, [filtered]);

  const handleExport = () => {
    downloadCsvFile(
      'agroshield_dashboard_export.csv',
      filtered.map((a) => ({
        Reference: a.assessmentRef,
        Date: a.createdAt.slice(0, 10),
        PatientCode: a.patientCode || 'Anonymous',
        Category: a.pesticideCategory,
        DurationHrs: a.exposureDurationHours ?? 0,
        PredictedRisk: a.predictedRisk,
        HighProb: a.highRiskProbability ?? 0,
        EmergencyTriggered: a.emergencyTriggered,
        Model: a.modelName,
        IsDemo: Boolean(a.isDemo),
      }))
    );
  };

  if (dataLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 bg-slate-200 dark:bg-emerald-950/60 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 bg-slate-200 dark:bg-emerald-950/60 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-slate-200 dark:bg-emerald-950/60 rounded-xl" />
          <div className="h-72 bg-slate-200 dark:bg-emerald-950/60 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDemoMode
              ? 'Educational Demonstration Workspace · Clearly Labeled Demo Records'
              : `Authenticated Clinical Workspace · ${profile?.district ? `${profile.district}, ` : ''}${profile?.state || 'India'}`}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            Welcome back, {isDemoMode ? 'Guest Reviewer' : profile?.displayName || 'User'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#0F1E17] rounded-lg">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: '7', label: '7D' },
                { id: '30', label: '30D' },
                { id: '90', label: '90D' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRangeDays(r.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  rangeDays === r.id
                    ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:bg-slate-50 dark:hover:bg-emerald-950/60 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveModule('new_assessment')}
          className="p-4 rounded-xl border border-emerald-700/30 bg-[#0D3B2A] text-white hover:bg-[#14533C] transition-colors text-left flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold">Start Risk Assessment</div>
            <div className="text-xs text-emerald-200 mt-0.5">5-step wizard with live ML + SHAP</div>
          </div>
          <ClipboardPlus className="w-5 h-5 text-emerald-300 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('pesticide_scanner')}
          className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0F1E17] hover:border-emerald-600 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold">Scan Pesticide Label</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Extract active ingredient via OCR</div>
          </div>
          <ScanLine className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('emergency')}
          className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/20 hover:border-red-400 transition-colors text-left flex items-center justify-between gap-3 cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-red-900 dark:text-red-200">Emergency Protocol</div>
            <div className="text-xs text-red-700 dark:text-red-300/90 mt-0.5">108 / 112 & verified first aid</div>
          </div>
          <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
        </button>
      </div>

      {/* 5-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Assessments', value: counts.total, tone: 'text-slate-900 dark:text-white', note: 'Stored records' },
          { label: 'Registered Workers', value: patients.length, tone: 'text-slate-900 dark:text-white', note: 'Authorised registry' },
          { label: 'Low Risk', value: counts.low, tone: 'text-emerald-700 dark:text-emerald-400', note: 'Routine monitoring' },
          { label: 'Moderate Risk', value: counts.mod, tone: 'text-amber-700 dark:text-amber-400', note: 'Clinical follow-up' },
          { label: 'High Risk', value: counts.high, tone: 'text-red-700 dark:text-red-400', note: 'Urgent attention' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-5 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className={`text-3xl font-bold font-mono tabular-nums mt-2 ${kpi.tone}`}>
              {kpi.value}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">{kpi.note}</div>
          </div>
        ))}
      </div>

      {/* Empty State if zero real assessments */}
      {filtered.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] text-center space-y-3">
          <h3 className="text-lg font-semibold">No risk assessments recorded yet</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Dashboard metrics and visualisations populate strictly from actual stored assessment
            records. Run your first supervised ML screening to view live risk distributions and SHAP
            explanations.
          </p>
          <button
            type="button"
            onClick={() => setActiveModule('new_assessment')}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer"
          >
            <ClipboardPlus className="w-4 h-4" />
            <span>Start First Risk Assessment</span>
          </button>
        </div>
      ) : (
        <>
          {/* Charts Grid Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Risk Distribution Donut */}
            <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold">Risk Distribution</h3>
                <span className="text-xs text-slate-400 tabular-nums">{counts.total} total</span>
              </div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={riskDonutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {riskDonutData.map((entry) => (
                        <Cell key={entry.key} fill={RISK_COLORS[entry.key]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-5 text-xs mt-2">
                {(['Low', 'Moderate', 'High'] as const).map((k) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: RISK_COLORS[k] }}
                    />
                    <span className="text-slate-600 dark:text-slate-300">{k}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Assessment Trend */}
            <div className="lg:col-span-8 p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold">Assessment & High-Risk Trend</h3>
                <span className="text-xs text-slate-400">By recorded date</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="total" name="Total Screenings" stroke="#059669" fill="#10B98130" strokeWidth={2} />
                    <Area type="monotone" dataKey="high" name="High Risk" stroke="#DC2626" fill="#DC262625" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Grid Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
              <h3 className="text-sm font-semibold mb-4">Common Pesticide Categories</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Assessments" fill="#0D3B2A" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
              <h3 className="text-sm font-semibold mb-4">Frequently Reported Symptoms</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={symptomData} layout="vertical" margin={{ left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Reports" fill="#059669" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950">
              <h3 className="text-sm font-semibold mb-4">Worker Age-Group Distribution</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ageGroupData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                    <XAxis dataKey="group" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Workers" fill="#14532D" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Assessments Table + Activity Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Recent Assessments</h3>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter ref, district, chemical..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-emerald-900 bg-transparent focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-emerald-950 text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Ref ID</th>
                      <th className="py-2.5 pr-4 font-medium">Worker / Region</th>
                      <th className="py-2.5 pr-4 font-medium">Category</th>
                      <th className="py-2.5 pr-4 font-medium">Risk Classification</th>
                      <th className="py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60">
                    {filtered.slice(0, 6).map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-emerald-950/30">
                        <td className="py-3 pr-4 font-mono tabular-nums font-medium">{a.assessmentRef}</td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {a.patientName || a.patientCode || 'Anonymous Screening'}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {a.district || 'Unspecified'} · {a.createdAt.slice(0, 10)}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{a.pesticideCategory}</td>
                        <td className="py-3 pr-4">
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
                          {a.emergencyTriggered && (
                            <span className="ml-2 text-[11px] text-red-600 font-medium">· Urgent Flag</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAssessment(a);
                              setActiveModule('assessment_results');
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            <span>View</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Activity Timeline */}
            <div className="lg:col-span-4 p-6 rounded-xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Recent Activity</h3>
                <Clock className="w-4 h-4 text-slate-400" />
              </div>
              <div className="space-y-4">
                {filtered.slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-emerald-950/60 text-xs"
                  >
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {a.predictedRisk} Risk screening logged ({a.pesticideCategory})
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {a.assessmentRef} · {new Date(a.createdAt).toLocaleDateString()} · {a.modelName}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
