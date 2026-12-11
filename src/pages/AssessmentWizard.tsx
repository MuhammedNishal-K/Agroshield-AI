import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  RotateCcw,
  ScanLine,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../contexts/AppContext';
import { SYMPTOM_CATALOG } from '../data/knowledgeBase';
import { LANGUAGES } from '../lib/i18n';
import type { PredictionOutput } from '../types/app';

const STEPS = [
  { num: 1, title: 'Personal Info', desc: 'Demographics & history' },
  { num: 2, title: 'Exposure Details', desc: 'Chemical, routes & PPE' },
  { num: 3, title: 'Symptoms', desc: 'Triage & severity' },
  { num: 4, title: 'Clinical Context', desc: 'Optional vitals & labs' },
  { num: 5, title: 'Review & Predict', desc: 'Verify & run ML model' },
];

const EXPOSURE_ROUTES = ['Skin contact', 'Inhalation', 'Ingestion', 'Eye contact'];
const PPE_ITEMS = ['Gloves', 'Mask', 'Protective clothing', 'Safety goggles'];
const PESTICIDE_CATEGORIES = [
  'Organophosphates',
  'Carbamates',
  'Pyrethroids',
  'Herbicides',
  'Fungicides',
  'Other / Unknown',
] as const;

export function AssessmentWizard() {
  const {
    draft,
    setDraft,
    resetDraft,
    patients,
    isVerifiedDoctor,
    isAdmin,
    saveAssessment,
    setSelectedAssessment,
    setActiveModule,
    language,
    simpleMode,
  } = useApp();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Independent real-time emergency warning logic (strictly decoupled from ML backend!)
  const emergencyTriggers = useMemo(() => {
    const reasons: string[] = [];
    for (const s of draft.symptoms) {
      const found = SYMPTOM_CATALOG.find((c) => c.name === s);
      if (found?.severe) reasons.push(`Severe symptom: ${s}`);
    }
    if (draft.exposureRoutes.includes('Ingestion')) {
      reasons.push('Direct oral ingestion exposure');
    }
    if (draft.symptomSeverity === 'Severe') {
      reasons.push('Severe symptom intensity selected');
    }
    return reasons;
  }, [draft.symptoms, draft.exposureRoutes, draft.symptomSeverity]);

  const toggleArrayValue = (field: 'exposureRoutes' | 'ppeUsed' | 'symptoms', value: string) => {
    setDraft((prev) => {
      const list = prev[field];
      const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
      return { ...prev, [field]: next };
    });
  };

  const handleLinkPatient = (patientId: string) => {
    const pat = patients.find((p) => p.id === patientId);
    if (!pat) {
      setDraft((prev) => ({ ...prev, patientId: undefined }));
      return;
    }
    setDraft((prev) => ({
      ...prev,
      patientId: pat.id,
      patientCode: pat.patientCode,
      patientName: pat.name,
      age: pat.age,
      gender: pat.gender,
      occupation: pat.occupation,
      experienceYears: pat.experienceYears ?? prev.experienceYears,
      district: pat.district,
      state: pat.state,
      medicalHistory: pat.medicalHistory || '',
      priorExposureHistory: pat.priorExposureHistory || '',
    }));
    toast.success(`Linked worker profile ${pat.patientCode}`);
  };

  const handleVoiceSymptomCapture = () => {
    interface BrowserSpeechRec {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRec;
      webkitSpeechRecognition?: new () => BrowserSpeechRec;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      toast.error('Voice recognition is not supported in this browser. Select symptoms manually below.');
      return;
    }

    const rec = new SpeechRec();
    const langMeta = LANGUAGES.find((l) => l.code === language);
    rec.lang = langMeta?.speechLocale || 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    setListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      const lower = transcript.toLowerCase();
      const matched: string[] = [];
      for (const item of SYMPTOM_CATALOG) {
        if (lower.includes(item.name.toLowerCase().split(' ')[0])) {
          matched.push(item.name);
        }
      }
      if (matched.length > 0) {
        setDraft((prev) => ({
          ...prev,
          symptoms: Array.from(new Set([...prev.symptoms, ...matched])),
        }));
        toast.success(`Matched symptoms from voice: ${matched.join(', ')}`);
      } else {
        setDraft((prev) => ({
          ...prev,
          otherSymptoms: prev.otherSymptoms ? `${prev.otherSymptoms}; ${transcript}` : transcript,
        }));
        toast.info(`Recorded voice note: "${transcript}"`);
      }
      setListening(false);
    };
    rec.onerror = () => {
      setListening(false);
      toast.error('Could not capture voice audio. Check microphone permissions.');
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const validateStep = (targetStep: number): boolean => {
    if (step === 1 && targetStep > 1) {
      if (!draft.age || draft.age < 1 || draft.age > 120) {
        toast.error('Please enter a valid worker age between 1 and 120.');
        return false;
      }
    }
    if (step === 2 && targetStep > 2) {
      if (draft.exposureRoutes.length === 0) {
        toast.error('Select at least one exposure route (e.g., Skin contact or Inhalation).');
        return false;
      }
    }
    return true;
  };

  const handleRunPrediction = async () => {
    setSubmitting(true);
    setSubmitError('');

    // Send ONLY features supported by the trained ML model to /api/ml/predict
    const modelPayload = {
      age: Number(draft.age),
      experienceYears: Number(draft.experienceYears || 0),
      pesticideCategory: draft.pesticideCategory,
      exposureDurationHours: Number(draft.exposureDurationHours || 0),
      exposureFrequency: draft.exposureFrequency,
      hoursSinceExposure: Number(draft.hoursSinceExposure || 0),
      routes: draft.exposureRoutes,
      ppeUsed: draft.ppeUsed,
      enclosedEnvironment:
        draft.exposureEnvironment === 'Greenhouse / Enclosed' ||
        draft.exposureEnvironment === 'Storage room',
      accidentalSpill: draft.accidentalSpill,
      symptoms: draft.symptoms,
      symptomSeverity: draft.symptomSeverity,
    };

    try {
      const res = await fetch('/api/ml/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modelPayload),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(
          errData.error || 'Supervised ML backend is currently unavailable. No simulated result was generated.'
        );
      }

      const prediction = (await res.json()) as PredictionOutput;
      const refCode = `AGS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const saved = await saveAssessment({
        patientId: draft.patientId,
        patientCode: draft.patientCode || undefined,
        patientName: draft.patientName || undefined,
        assessmentRef: refCode,
        age: draft.age,
        gender: draft.gender,
        district: draft.district,
        state: draft.state,
        pesticideName: draft.pesticideName,
        activeIngredient: draft.activeIngredient,
        pesticideCategory: draft.pesticideCategory,
        exposureDurationHours: draft.exposureDurationHours,
        exposureFrequency: draft.exposureFrequency,
        exposureRoutes: draft.exposureRoutes,
        ppeUsed: draft.ppeUsed,
        symptoms: draft.symptoms,
        symptomSeverity: draft.symptomSeverity,
        predictedRisk: prediction.predictedRisk,
        highRiskProbability: prediction.probabilities.High,
        moderateRiskProbability: prediction.probabilities.Moderate,
        lowRiskProbability: prediction.probabilities.Low,
        modelName: prediction.modelName,
        modelVersion: prediction.modelVersion,
        emergencyTriggered: prediction.emergencyWarning.triggered,
        isSyntheticModel: prediction.isSyntheticModel,
        status: 'completed',
        payloadSummary: {
          prediction,
          clinical: draft.clinical,
          occupation: draft.occupation,
          experienceYears: draft.experienceYears,
          exposureEnvironment: draft.exposureEnvironment,
          accidentalSpill: draft.accidentalSpill,
          hoursSinceExposure: draft.hoursSinceExposure,
          symptomOnsetHours: draft.symptomOnsetHours,
        },
      });

      setSelectedAssessment(saved);
      resetDraft();
      toast.success(`Supervised ML classification complete (${saved.assessmentRef})`);
      setActiveModule('assessment_results');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Prediction service could not be reached. Please verify backend connectivity.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Pesticide Poisoning Risk Assessment</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {simpleMode
              ? 'Fill in 5 simple screens. Your answers are saved automatically on this device.'
              : 'Structured 5-step clinical screening wizard · Draft auto-saved locally'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModule('pesticide_scanner')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17] hover:border-emerald-600 cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Scan Bottle Label</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetDraft();
              setStep(1);
              toast.info('Assessment draft cleared.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Independent Real-Time Emergency Warning Banner */}
      {emergencyTriggers.length > 0 && (
        <div className="p-5 rounded-xl border-2 border-red-600 bg-red-50 dark:bg-red-950/50 text-red-950 dark:text-red-100 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <h3 className="text-sm sm:text-base font-bold">
                URGENT MEDICAL WARNING — Do Not Wait for Machine Learning Results
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed">
                You reported critical warning indicators ({emergencyTriggers.join(' · ')}). Seek
                immediate emergency medical care right now. Call <strong>108</strong> or{' '}
                <strong>112</strong> and bring the pesticide container to the hospital.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pl-9">
            <button
              type="button"
              onClick={() => setActiveModule('emergency')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Open Emergency Contacts & First Aid Now</span>
            </button>
          </div>
        </div>
      )}

      {/* Progress Stepper */}
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = s.num === step;
          const done = s.num < step;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num <= step || validateStep(s.num)) setStep(s.num);
              }}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-800 dark:border-emerald-600'
                  : done
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                    : 'bg-white dark:bg-[#0F1E17] border-slate-200 dark:border-emerald-950 text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span>Step 0{s.num}</span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              </div>
              <div className="text-xs font-semibold mt-1 truncate">{s.title}</div>
            </button>
          );
        })}
      </div>

      {/* Main Step Card */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-950 space-y-6">
        {/* STEP 1: Personal Information */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-bold">Step 1: Personal & Worker Information</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Link an existing registered worker or enter minimal screening demographics.
              </p>
            </div>

            {patients.length > 0 && (
              <div className="p-4 rounded-xl bg-[#F8FAF9] dark:bg-[#0B1712] border border-slate-200 dark:border-emerald-950">
                <label className="block text-xs font-semibold mb-1.5">
                  Link Existing Registered Worker (Optional)
                </label>
                <select
                  value={draft.patientId || ''}
                  onChange={(e) => handleLinkPatient(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                >
                  <option value="">— Enter details manually / Anonymous screening —</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.patientCode} · {p.name} ({p.age}y, {p.district})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Worker / Patient ID (Optional)</label>
                <input
                  type="text"
                  value={draft.patientCode}
                  onChange={(e) => setDraft({ ...draft, patientCode: e.target.value })}
                  placeholder="e.g., WK-2026-042"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Full Name (Optional for Anonymous)</label>
                <input
                  type="text"
                  value={draft.patientName}
                  onChange={(e) => setDraft({ ...draft, patientName: e.target.value })}
                  placeholder="Enter name if authorised"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Age (Years) *</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={draft.age}
                  onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Gender</label>
                <select
                  value={draft.gender}
                  onChange={(e) => setDraft({ ...draft, gender: e.target.value as typeof draft.gender })}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Occupation</label>
                <input
                  type="text"
                  value={draft.occupation}
                  onChange={(e) => setDraft({ ...draft, occupation: e.target.value })}
                  placeholder="e.g., Knapsack Sprayer, Plantation Farmer"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Agricultural Experience (Years)</label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={draft.experienceYears}
                  onChange={(e) => setDraft({ ...draft, experienceYears: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">District</label>
                <input
                  type="text"
                  value={draft.district}
                  onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                  placeholder="e.g., Mandya, Wayanad, Guntur"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">State</label>
                <input
                  type="text"
                  value={draft.state}
                  onChange={(e) => setDraft({ ...draft, state: e.target.value })}
                  placeholder="Karnataka"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Relevant Medical History</label>
                <textarea
                  rows={2}
                  value={draft.medicalHistory}
                  onChange={(e) => setDraft({ ...draft, medicalHistory: e.target.value })}
                  placeholder="Asthma, respiratory allergies, skin conditions, chronic medications..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Previous Pesticide Exposure History</label>
                <textarea
                  rows={2}
                  value={draft.priorExposureHistory}
                  onChange={(e) => setDraft({ ...draft, priorExposureHistory: e.target.value })}
                  placeholder="Any prior acute poisoning episodes or recent multi-day spraying..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Pesticide Exposure Information */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-bold">Step 2: Pesticide Exposure Information</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Chemical class, exposure duration, route of entry, and protective equipment heavily inform the ML risk estimate.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Pesticide Product Name</label>
                <input
                  type="text"
                  value={draft.pesticideName}
                  onChange={(e) => setDraft({ ...draft, pesticideName: e.target.value })}
                  placeholder="e.g., Chlorpyrifos 20% EC"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Active Ingredient</label>
                <input
                  type="text"
                  value={draft.activeIngredient}
                  onChange={(e) => setDraft({ ...draft, activeIngredient: e.target.value })}
                  placeholder="e.g., Chlorpyrifos, Methomyl, Glyphosate"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-2">Pesticide Chemical Category *</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {PESTICIDE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDraft({ ...draft, pesticideCategory: cat })}
                      className={`px-3 py-2.5 text-xs font-semibold rounded-lg border text-left transition-colors cursor-pointer ${
                        draft.pesticideCategory === cat
                          ? 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-700 dark:border-emerald-500'
                          : 'border-slate-200 dark:border-emerald-900 hover:border-emerald-600'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Exposure Duration (Hours)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={168}
                  value={draft.exposureDurationHours}
                  onChange={(e) => setDraft({ ...draft, exposureDurationHours: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Frequency of Exposure</label>
                <select
                  value={draft.exposureFrequency}
                  onChange={(e) =>
                    setDraft({ ...draft, exposureFrequency: e.target.value as typeof draft.exposureFrequency })
                  }
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                >
                  <option value="First time">First time</option>
                  <option value="Occasional">Occasional (Monthly)</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Daily">Daily (Peak season)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Time Since Exposure (Hours Ago)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={336}
                  value={draft.hoursSinceExposure}
                  onChange={(e) => setDraft({ ...draft, hoursSinceExposure: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Exposure Environment</label>
                <select
                  value={draft.exposureEnvironment}
                  onChange={(e) =>
                    setDraft({ ...draft, exposureEnvironment: e.target.value as typeof draft.exposureEnvironment })
                  }
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                >
                  <option value="Open field">Open field</option>
                  <option value="Greenhouse / Enclosed">Greenhouse / Enclosed space</option>
                  <option value="Storage room">Storage room</option>
                  <option value="Mixing / Loading area">Mixing / Loading area</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-2">Exposure Routes * (Select all that apply)</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {EXPOSURE_ROUTES.map((route) => {
                    const selected = draft.exposureRoutes.includes(route);
                    return (
                      <button
                        key={route}
                        type="button"
                        onClick={() => toggleArrayValue('exposureRoutes', route)}
                        className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? route === 'Ingestion'
                              ? 'bg-red-700 text-white border-red-700'
                              : 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-slate-200 dark:border-emerald-900 hover:border-emerald-600'
                        }`}
                      >
                        {route}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-2">Protective Equipment (PPE) Worn</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PPE_ITEMS.map((item) => {
                    const selected = draft.ppeUsed.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleArrayValue('ppeUsed', item)}
                        className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-slate-200 dark:border-emerald-900 hover:border-emerald-600'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2 pt-2 space-y-2">
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.accidentalSpill}
                    onChange={(e) => setDraft({ ...draft, accidentalSpill: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Accidental concentrate spill, leaking knapsack tank, or nozzle blowback occurred</span>
                </label>
                {draft.accidentalSpill && (
                  <textarea
                    rows={2}
                    value={draft.accidentalDetails}
                    onChange={(e) => setDraft({ ...draft, accidentalDetails: e.target.value })}
                    placeholder="Briefly describe the spill or contamination details..."
                    className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Symptom Assessment */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Step 3: Symptom Assessment</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tap all symptoms experienced after exposure, or use voice input.
                </p>
              </div>
              <button
                type="button"
                onClick={handleVoiceSymptomCapture}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  listening
                    ? 'bg-red-600 text-white border-red-600'
                    : 'border-slate-300 dark:border-emerald-900 hover:border-emerald-600'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listening ? 'Listening...' : 'Voice Symptom Input'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {SYMPTOM_CATALOG.map((sym) => {
                const selected = draft.symptoms.includes(sym.name);
                return (
                  <button
                    key={sym.name}
                    type="button"
                    onClick={() => toggleArrayValue('symptoms', sym.name)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? sym.severe
                          ? 'bg-red-700 text-white border-red-700'
                          : 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-700 dark:border-emerald-500'
                        : 'border-slate-200 dark:border-emerald-900 hover:border-emerald-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{sym.name}</span>
                      {sym.severe && (
                        <span
                          className={`text-[10px] font-semibold ${
                            selected ? 'text-red-100' : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          Urgent
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] mt-1 ${
                        selected ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {sym.hint}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium mb-1">Symptom Onset (Hours after exposure)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={240}
                  value={draft.symptomOnsetHours}
                  onChange={(e) => setDraft({ ...draft, symptomOnsetHours: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Symptom Duration (Hours)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={240}
                  value={draft.symptomDurationHours}
                  onChange={(e) => setDraft({ ...draft, symptomDurationHours: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Overall Symptom Severity</label>
                <select
                  value={draft.symptomSeverity}
                  onChange={(e) =>
                    setDraft({ ...draft, symptomSeverity: e.target.value as typeof draft.symptomSeverity })
                  }
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0F1E17]"
                >
                  <option value="Mild">Mild</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Severe">Severe (Urgent)</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium mb-1">Other Symptoms (Optional)</label>
                <input
                  type="text"
                  value={draft.otherSymptoms}
                  onChange={(e) => setDraft({ ...draft, otherSymptoms: e.target.value })}
                  placeholder="Describe any additional symptoms not listed above..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Clinical Information (Optional) */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-bold">Step 4: Clinical Measurements & Lab Context (Optional)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Leave any unmeasured field blank—never invent medical readings. Clinical vitals and
                cholinesterase lab values are stored strictly as clinical context for physicians;
                only trained model features are sent to the supervised ML API.
              </p>
            </div>

            {!isVerifiedDoctor && !isAdmin && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1712] border border-slate-200 dark:border-emerald-900 text-xs text-slate-600 dark:text-slate-300">
                You may skip this step or record readings copied from a health-centre slip. Verified
                healthcare professionals can also add clinical observations after submission.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Heart Rate (bpm)</label>
                <input
                  type="number"
                  min={30}
                  max={220}
                  value={draft.clinical.heartRateBpm ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, heartRateBpm: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="Unknown / blank"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Systolic BP (mmHg)</label>
                <input
                  type="number"
                  min={50}
                  max={250}
                  value={draft.clinical.systolicBp ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, systolicBp: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="e.g., 120"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Diastolic BP (mmHg)</label>
                <input
                  type="number"
                  min={30}
                  max={160}
                  value={draft.clinical.diastolicBp ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, diastolicBp: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="e.g., 80"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Respiratory Rate (breaths/min)</label>
                <input
                  type="number"
                  min={6}
                  max={60}
                  value={draft.clinical.respiratoryRate ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: {
                        ...draft.clinical,
                        respiratoryRate: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  placeholder="Unknown / blank"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Body Temperature (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  min={33}
                  max={43}
                  value={draft.clinical.temperatureC ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, temperatureC: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                  placeholder="e.g., 37.0"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Oxygen Saturation SpO₂ (%)</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={draft.clinical.oxygenSaturationPct ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: {
                        ...draft.clinical,
                        oxygenSaturationPct: e.target.value ? Number(e.target.value) : null,
                      },
                    })
                  }
                  placeholder="e.g., 98"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium mb-1">Cholinesterase Test Results (Plasma / RBC)</label>
                <input
                  type="text"
                  value={draft.clinical.cholinesteraseLevel || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, cholinesteraseLevel: e.target.value },
                    })
                  }
                  placeholder="Unknown / Not tested (or record U/L reading if available)"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium mb-1">Clinical Observations / Lab Findings</label>
                <textarea
                  rows={2}
                  value={draft.clinical.clinicalObservations || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      clinical: { ...draft.clinical, clinicalObservations: e.target.value },
                    })
                  }
                  placeholder="Pupil reactivity, lung auscultation, skin erythema, prior triage notes..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-transparent"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: Review & Submit */}
        {step === 5 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-bold">Step 5: Review Summary & Run Supervised ML Model</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verify entered values before submitting to the trained supervised learning classifier.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 space-y-1.5">
                <div className="flex justify-between items-center pb-1 border-b border-slate-100 dark:border-emerald-950">
                  <span className="font-semibold">Personal & Worker Context</span>
                  <button type="button" onClick={() => setStep(1)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">Edit</button>
                </div>
                <div>Worker: {draft.patientName || 'Anonymous'} ({draft.patientCode || 'Unassigned'})</div>
                <div>Age / Gender: {draft.age} yrs · {draft.gender}</div>
                <div>Experience: {draft.experienceYears} yrs · {draft.occupation}</div>
                <div>Location: {draft.district || 'Unspecified'}, {draft.state}</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 space-y-1.5">
                <div className="flex justify-between items-center pb-1 border-b border-slate-100 dark:border-emerald-950">
                  <span className="font-semibold">Exposure Profile</span>
                  <button type="button" onClick={() => setStep(2)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">Edit</button>
                </div>
                <div>Category: <strong>{draft.pesticideCategory}</strong> ({draft.pesticideName || 'Unspecified product'})</div>
                <div>Duration / Freq: {draft.exposureDurationHours} hrs · {draft.exposureFrequency}</div>
                <div>Routes: {draft.exposureRoutes.join(', ') || 'None'}</div>
                <div>PPE Worn: {draft.ppeUsed.length > 0 ? draft.ppeUsed.join(', ') : 'None worn'}</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 space-y-1.5">
                <div className="flex justify-between items-center pb-1 border-b border-slate-100 dark:border-emerald-950">
                  <span className="font-semibold">Symptoms ({draft.symptoms.length})</span>
                  <button type="button" onClick={() => setStep(3)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">Edit</button>
                </div>
                <div>Reported: {draft.symptoms.length > 0 ? draft.symptoms.join(', ') : 'None reported'}</div>
                <div>Severity: <strong>{draft.symptomSeverity}</strong> · Onset: {draft.symptomOnsetHours}h after exposure</div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 space-y-1.5">
                <div className="flex justify-between items-center pb-1 border-b border-slate-100 dark:border-emerald-950">
                  <span className="font-semibold">Clinical Context (Stored for Physician)</span>
                  <button type="button" onClick={() => setStep(4)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">Edit</button>
                </div>
                <div>HR: {draft.clinical.heartRateBpm ?? 'N/A'} bpm · SpO₂: {draft.clinical.oxygenSaturationPct ?? 'N/A'}%</div>
                <div>BP: {draft.clinical.systolicBp && draft.clinical.diastolicBp ? `${draft.clinical.systolicBp}/${draft.clinical.diastolicBp} mmHg` : 'N/A'}</div>
                <div>Cholinesterase: {draft.clinical.cholinesteraseLevel || 'Not recorded'}</div>
              </div>
            </div>

            {submitError && (
              <div className="p-4 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 text-xs text-red-800 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200">
              Submitting sends strictly the 17 structured exposure & symptom features to the trained
              supervised ML backend and computes SHAP attributions. This prototype does not produce a
              clinical diagnosis.
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="pt-4 border-t border-slate-200 dark:border-emerald-950 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={step === 1 || submitting}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-emerald-900 disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => {
                if (validateStep(step + 1)) setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleRunPrediction}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Running Supervised Model...' : 'Submit & Predict Risk'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
