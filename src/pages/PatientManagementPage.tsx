import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Download,
  Trash2,
  ClipboardPlus,
  Calendar,
  X,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import { downloadCsvFile } from '../lib/pdfReports';
import type { PatientRecord } from '../types/app';

export function PatientManagementPage() {
  const {
    patients,
    assessments,
    savePatient,
    updatePatient,
    removePatient,
    setDraft,
    setActiveModule,
    setSelectedAssessment,
  } = useApp();

  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | 'Low' | 'Moderate' | 'High' | 'None'>('All');
  const [selectedId, setSelectedId] = useState<string | null>(patients[0]?.id || null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add patient form state
  const [form, setForm] = useState({
    patientCode: `PAT-${Math.floor(1000 + Math.random() * 9000)}`,
    name: '',
    age: 38,
    gender: 'Male' as PatientRecord['gender'],
    occupation: 'Agricultural Worker',
    experienceYears: 10,
    district: '',
    state: 'Karnataka',
    medicalHistory: '',
    priorExposureHistory: '',
    consentGiven: false,
    clinicalNotes: '',
    followUpDate: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (riskFilter !== 'All' && (p.lastRiskLevel || 'None') !== riskFilter) return false;
      if (q) {
        const hay = `${p.patientCode} ${p.name} ${p.district} ${p.occupation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [patients, search, riskFilter]);

  const activePatient = patients.find((p) => p.id === selectedId) || filtered[0] || null;
  const patientAssessments = useMemo(
    () =>
      activePatient
        ? assessments.filter(
            (a) => a.patientId === activePatient.id || a.patientCode === activePatient.patientCode
          )
        : [],
    [activePatient, assessments]
  );

  const [editNotes, setEditNotes] = useState(activePatient?.clinicalNotes || '');
  const [editFollowUp, setEditFollowUp] = useState(activePatient?.followUpDate || '');

  const selectPatient = (p: PatientRecord) => {
    setSelectedId(p.id);
    setEditNotes(p.clinicalNotes || '');
    setEditFollowUp(p.followUpDate || '');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.consentGiven) {
      toast.error('Patient / worker informed consent confirmation is required before storing records.');
      return;
    }
    try {
      const created = await savePatient({
        ...form,
        lastRiskLevel: 'None',
      });
      setShowAddModal(false);
      selectPatient(created);
      setForm({
        patientCode: `PAT-${Math.floor(1000 + Math.random() * 9000)}`,
        name: '',
        age: 38,
        gender: 'Male',
        occupation: 'Agricultural Worker',
        experienceYears: 10,
        district: '',
        state: 'Karnataka',
        medicalHistory: '',
        priorExposureHistory: '',
        consentGiven: false,
        clinicalNotes: '',
        followUpDate: '',
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not save patient record.');
    }
  };

  const handleStartAssessmentForPatient = (p: PatientRecord) => {
    setDraft((prev) => ({
      ...prev,
      patientId: p.id,
      patientCode: p.patientCode,
      patientName: p.name,
      age: p.age,
      gender: p.gender,
      occupation: p.occupation,
      experienceYears: p.experienceYears ?? 0,
      district: p.district,
      state: p.state,
      medicalHistory: p.medicalHistory || '',
      priorExposureHistory: p.priorExposureHistory || '',
    }));
    setActiveModule('new_assessment');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Patient & Agricultural Worker Registry</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Role-protected clinical records with consent tracking, exposure history, and follow-up scheduling.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={patients.length === 0}
            onClick={() =>
              downloadCsvFile(
                'agroshield_workers_registry.csv',
                patients.map((p) => ({
                  PatientCode: p.patientCode,
                  Age: p.age,
                  Gender: p.gender,
                  Occupation: p.occupation,
                  District: p.district,
                  State: p.state,
                  ConsentGiven: p.consentGiven,
                  LastRisk: p.lastRiskLevel || 'None',
                  FollowUpDate: p.followUpDate || '',
                }))
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Authorised CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 rounded-lg cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register Worker</span>
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-emerald-950 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search worker ID, name, or district..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-emerald-900 bg-transparent"
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0B1712] rounded-lg">
              {(['All', 'High', 'Moderate', 'Low'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRiskFilter(r)}
                  className={`flex-1 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    riskFilter === r
                      ? 'bg-white dark:bg-[#173025] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-emerald-950/60 max-h-[540px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No worker profiles registered yet. Click &ldquo;Register Worker&rdquo; to add a consented record.
              </div>
            ) : (
              filtered.map((p) => {
                const isSel = activePatient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPatient(p)}
                    className={`w-full p-4 text-left transition-colors cursor-pointer ${
                      isSel
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-emerald-950/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{p.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">{p.patientCode}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {p.age} yrs · {p.gender} · {p.district}, {p.state}
                    </div>
                    <div className="text-[11px] mt-1.5 flex items-center justify-between">
                      <span className="text-slate-500">{p.occupation}</span>
                      {p.lastRiskLevel && p.lastRiskLevel !== 'None' && (
                        <span
                          className={`font-semibold ${
                            p.lastRiskLevel === 'High'
                              ? 'text-red-700 dark:text-red-400'
                              : p.lastRiskLevel === 'Moderate'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          Last: {p.lastRiskLevel}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 space-y-6">
          {activePatient ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-emerald-950">
                <div>
                  <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                    {activePatient.patientCode} · Consent Recorded: {activePatient.consentGiven ? 'Yes' : 'No'}
                  </div>
                  <h3 className="text-xl font-bold mt-1">{activePatient.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activePatient.age} yrs · {activePatient.gender} · {activePatient.occupation} (
                    {activePatient.experienceYears ?? 0} yrs exp.) · {activePatient.district}, {activePatient.state}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartAssessmentForPatient(activePatient)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    <span>New Screening</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removePatient(activePatient.id)}
                    title="Delete Record"
                    className="p-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Medical History</div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {activePatient.medicalHistory || 'No medical history recorded.'}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712]">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Prior Pesticide Exposure</div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    {activePatient.priorExposureHistory || 'No prior exposure notes recorded.'}
                  </p>
                </div>
              </div>

              {/* Clinical Notes & Follow-Up */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-emerald-950">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Clinical Observations & Care Plan</label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Doctor or health-worker notes..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Follow-Up Date</span>
                    </label>
                    <input
                      type="date"
                      value={editFollowUp}
                      onChange={(e) => setEditFollowUp(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updatePatient(activePatient.id, {
                      clinicalNotes: editNotes,
                      followUpDate: editFollowUp,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Update Clinical Record</span>
                </button>
              </div>

              {/* Longitudinal Risk Timeline */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-emerald-950">
                <h4 className="text-xs font-bold">Assessment & Risk Timeline ({patientAssessments.length})</h4>
                {patientAssessments.length === 0 ? (
                  <p className="text-xs text-slate-500">No linked screenings yet for this worker.</p>
                ) : (
                  <div className="space-y-2">
                    {patientAssessments.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setSelectedAssessment(a);
                          setActiveModule('assessment_results');
                        }}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-emerald-950 hover:border-emerald-600 flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div className="text-left">
                          <div className="font-mono font-semibold">{a.assessmentRef} · {a.pesticideCategory}</div>
                          <div className="text-[11px] text-slate-400">{a.createdAt.slice(0, 10)} · {(a.symptoms || []).length} symptoms</div>
                        </div>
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
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-2xl border border-dashed border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] text-center text-sm text-slate-500">
              Select a worker profile from the list or register a new worker.
            </div>
          )}
        </div>
      </div>

      {/* Register Worker Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-900 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Register Agricultural Worker / Patient</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Unique Patient Code *</label>
                  <input
                    type="text"
                    required
                    value={form.patientCode}
                    onChange={(e) => setForm({ ...form, patientCode: e.target.value })}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Worker full name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Age *</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value as PatientRecord['gender'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Occupation *</label>
                  <input
                    type="text"
                    required
                    value={form.occupation}
                    onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Experience (Years)</label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    value={form.experienceYears}
                    onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">District *</label>
                  <input
                    type="text"
                    required
                    value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                    placeholder="e.g., Mandya"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Medical History</label>
                <textarea
                  rows={2}
                  value={form.medicalHistory}
                  onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.consentGiven}
                  onChange={(e) => setForm({ ...form, consentGiven: e.target.checked })}
                  className="mt-0.5 rounded border-slate-300 text-emerald-700"
                />
                <span className="leading-relaxed">
                  Informed consent confirmed: the worker/patient has consented to storing minimal
                  exposure and screening data under role-based protection.
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-emerald-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] rounded-lg cursor-pointer"
                >
                  Save Consented Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
