import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  PhoneCall,
  ShieldAlert,
  Stethoscope,
  Sprout,
  Cpu,
  FileText,
  BookOpen,
  Globe,
  Moon,
  Sun,
  CheckCircle2,
  Menu,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../contexts/AppContext';
import { LANGUAGES, translate } from '../lib/i18n';
import { LANDING_FAQS, SYMPTOM_CATALOG } from '../data/knowledgeBase';

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Structured Intake & Label Scan',
    summary:
      'Capture worker exposure history, chemical category, PPE usage, symptoms, and optional clinical vitals—or scan pesticide labels via Gemini Vision.',
    detail:
      'Severe red-flag symptoms (unconsciousness, breathing difficulty, tremors, oral ingestion) immediately trigger independent emergency hospital guidance before any ML inference runs.',
  },
  {
    num: '02',
    title: 'Leakage-Free Preprocessing & SMOTE',
    summary:
      'Missing values are imputed with training medians, duplicates are removed, categorical features are encoded, and class imbalance is balanced strictly inside training folds.',
    detail:
      'Separating training scalers and SMOTE oversampling from the held-out stratified 20% test split prevents artificial inflation of evaluation scores.',
  },
  {
    num: '03',
    title: 'Supervised ML Classification',
    summary:
      'Six supervised classifiers (Random Forest, Gradient Boosting, Logistic Regression, Decision Tree, SVM, KNN) are benchmarked with High-Risk Sensitivity prioritized.',
    detail:
      'Predictions come exclusively from the active trained supervised model—never from Gemini or hardcoded rule guesses—returning calibrated Low, Moderate, and High risk probabilities.',
  },
  {
    num: '04',
    title: 'Explainable AI (SHAP Attribution)',
    summary:
      'Every individual prediction displays signed positive and negative feature contributions explaining why the model shifted from its baseline risk estimate.',
    detail:
      'Plain-language summaries clearly separate statistical model associations from clinically confirmed medical causes.',
  },
  {
    num: '05',
    title: 'Clinical Monitoring & PDF Reports',
    summary:
      'Generate printable PDF clinical summaries, track longitudinal patient risk timelines in Firestore with RBAC, and educate workers in 6 Indian languages.',
    detail:
      'Verified healthcare professionals can record clinical observations and follow-up schedules while strict security rules isolate PII.',
  },
];

export function LandingPage() {
  const {
    setViewMode,
    setActiveModule,
    enterDemoMode,
    firebaseUser,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
  } = useApp();

  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const openAssessment = () => {
    if (firebaseUser) {
      setActiveModule('new_assessment');
      setViewMode('app');
    } else {
      setViewMode('auth');
    }
  };

  const openEmergencyDirectly = () => {
    enterDemoMode('farmer');
    setActiveModule('emergency');
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.includes('@') || contactMessage.trim().length < 10) {
      toast.error('Please enter your name, a valid email address, and a message of at least 10 characters.');
      return;
    }
    setContactSubmitted(true);
    toast.success('Thank you! Your inquiry has been recorded for the AgroShield AI project team.');
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#09120E] text-slate-900 dark:text-slate-100">
      {/* Strictly 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F8FAF9]/95 dark:bg-[#09120E]/95 backdrop-blur border-b border-slate-200/80 dark:border-emerald-950/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand lockup */}
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <BrandLogo size={28} />
            <span>AgroShield AI</span>
          </a>

          {/* Zone 2: 5 concise single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#about" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              About
            </a>
            <a href="#workflow" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#safety" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Safety Guide
            </a>
            <a href="#research" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Methodology
            </a>
            <button
              type="button"
              onClick={openEmergencyDirectly}
              className="text-red-700 dark:text-red-400 hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Emergency
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => (firebaseUser ? setViewMode('app') : setViewMode('auth'))}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {firebaseUser ? 'Open Workspace' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-emerald-950"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-emerald-950 px-6 py-4 bg-white dark:bg-[#0D1A14] flex flex-col gap-3 text-sm font-medium">
            <a href="#about" onClick={() => setMobileMenuOpen(false)} className="py-1.5">About</a>
            <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">How It Works</a>
            <a href="#safety" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Safety Guide</a>
            <a href="#research" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Methodology</a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                openEmergencyDirectly();
              }}
              className="py-1.5 text-left text-red-700 dark:text-red-400 font-semibold"
            >
              Emergency Assistance (No Login)
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section id="top" className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
        {/* Urgent public emergency quick line */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-emerald-950">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>{translate(language, 'emergencyBanner')}</span>
            <button
              type="button"
              onClick={openEmergencyDirectly}
              className="font-semibold text-red-700 dark:text-red-400 underline underline-offset-4 hover:text-red-800 whitespace-nowrap cursor-pointer"
            >
              Open Emergency Protocol
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <label className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as typeof language)}
                aria-label="Select display language"
                className="bg-transparent font-medium focus:outline-none cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="text-slate-900">
                    {l.native}
                  </option>
                ))}
              </select>
            </label>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">|</span>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="flex items-center gap-1.5 font-medium hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-emerald-800 dark:text-emerald-400 tracking-wide">
              Supervised Learning Model for Pesticide Poisoning · Predict. Protect. Prevent.
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.12]">
              Intelligent pesticide poisoning risk screening for rural healthcare.
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              AgroShield AI combines leakage-free supervised machine learning, SHAP prediction
              explainability, and multilingual agricultural safety workflows to support early risk
              identification for farmers, field workers, clinicians, and researchers.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={openAssessment}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
              >
                <span>{translate(language, 'startAssessment')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => enterDemoMode('researcher')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-[#11211A] border border-slate-300 dark:border-emerald-900 hover:border-emerald-700 rounded-lg transition-colors cursor-pointer"
              >
                <span>{translate(language, 'exploreDashboard')} (Demo)</span>
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              Academic CSE final-year research prototype · Not a clinically validated medical
              diagnostic device.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-emerald-950 bg-emerald-950">
              <img
                src="/src/assets/images/hero_agri_healthcare_1796467050579.jpg"
                alt="Rural healthcare worker reviewing pesticide safety assessment with an agricultural worker wearing protective gear in green terraced farmland"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 text-white">
                <p className="text-sm font-semibold">Field-to-Clinic Decision Support</p>
                <p className="text-xs text-slate-200 mt-1">
                  Structured symptom screening, PPE gap tracking, and rapid emergency referral for agricultural communities.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column quantitative proof strip below hero split */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 dark:bg-emerald-950 border border-slate-200 dark:border-emerald-950 rounded-xl overflow-hidden">
          {[
            { metric: '6 Classifiers', label: 'RF, GBoost, LogReg, DT, SVM, KNN benchmarked live' },
            { metric: '17 Features', label: 'Exposure, PPE, route & cholinergic symptom vectors' },
            { metric: '6 Languages', label: 'English, Kannada, Malayalam, Hindi, Tamil & Telugu' },
            { metric: 'Zero Delay', label: 'Independent red-flag triage & 108/112 emergency access' },
          ].map((item) => (
            <div
              key={item.metric}
              className="bg-white dark:bg-[#0F1D17] p-5 flex flex-col justify-between"
            >
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0D3B2A] dark:text-emerald-400">
                {item.metric}
              </div>
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* About & Dual Audience Benefits */}
      <section id="about" className="border-t border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0C1712] py-20">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              01. Project Scope & Clinical Rationale
            </p>
            <h2 className="text-3xl font-bold tracking-tight">
              Bridging agricultural exposure awareness and data-driven rural screening.
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Occupational pesticide exposure among small-scale farmers often goes unrecognized until
              cholinergic or respiratory symptoms become severe. AgroShield AI structures field
              exposure history into validated machine learning inputs while enforcing transparent
              clinical safety boundaries.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-xl border border-slate-200 dark:border-emerald-950 bg-[#F8FAF9] dark:bg-[#0F1E17] space-y-3">
              <Sprout className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-lg font-semibold">For Farmers & Field Workers</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Step-by-step multilingual intake, voice symptom entry, pesticide bottle label scanning,
                offline draft saving, and instant access to verified first-aid steps and poison helplines.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 dark:border-emerald-950 bg-[#F8FAF9] dark:bg-[#0F1E17] space-y-3">
              <Stethoscope className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-lg font-semibold">For Doctors & Rural Clinics</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Structured exposure summaries, clinical vitals & cholinesterase context recording,
                SHAP factor attribution, longitudinal patient risk timelines, and printable PDF referral reports.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 dark:border-emerald-950 bg-[#F8FAF9] dark:bg-[#0F1E17] space-y-3">
              <Cpu className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-lg font-semibold">For Researchers & Evaluators</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Live supervised model benchmarking, SMOTE imbalance experiments, confusion matrices,
                ROC/PR curves, CSV dataset laboratory, and companion Python FastAPI + Scikit-learn code.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive System Workflow */}
      <section id="workflow" className="py-20 max-w-7xl mx-auto px-6">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            02. End-to-End Architecture
          </p>
          <h2 className="text-3xl font-bold tracking-tight">How AgroShield AI processes an assessment</h2>
          <p className="text-slate-600 dark:text-slate-300">
            Select each stage below to inspect the separation between independent emergency triage,
            supervised machine learning inference, and educational Gemini assistance.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-2">
            {WORKFLOW_STEPS.map((step, idx) => {
              const active = idx === activeStepIdx;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveStepIdx(idx)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0D3B2A] text-white border-[#0D3B2A] dark:bg-emerald-900/60 dark:border-emerald-700'
                      : 'bg-white dark:bg-[#0F1D17] border-slate-200 dark:border-emerald-950 hover:border-emerald-700/50'
                  }`}
                >
                  <div className="flex items-baseline gap-3">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        active ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {step.num}
                    </span>
                    <span className="font-semibold text-sm">{step.title}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#0F1D17] border border-slate-200 dark:border-emerald-950 rounded-2xl p-8 space-y-5">
            <div className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              Stage {WORKFLOW_STEPS[activeStepIdx].num} of 05
            </div>
            <h3 className="text-2xl font-bold">{WORKFLOW_STEPS[activeStepIdx].title}</h3>
            <p className="text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              {WORKFLOW_STEPS[activeStepIdx].summary}
            </p>
            <div className="pt-4 border-t border-slate-200 dark:border-emerald-950 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {WORKFLOW_STEPS[activeStepIdx].detail}
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={openAssessment}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
              >
                Try the 5-Step Assessment Wizard
              </button>
              <button
                type="button"
                onClick={() => {
                  enterDemoMode('researcher');
                  setActiveModule('ml_performance');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-emerald-900 rounded-lg hover:bg-slate-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
              >
                Inspect Live Model Metrics
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Pesticide Safety, Symptoms & PPE Awareness */}
      <section id="safety" className="border-t border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0C1712] py-20">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-emerald-950 bg-slate-100 dark:bg-[#0F1E17]">
              <img
                src="/src/assets/images/safety_ppe_guide_1796467050163.jpg"
                alt="Essential agricultural personal protective equipment including nitrile gloves, cartridge respirator, safety goggles, and protective apron"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                03. Pesticide Poisoning Awareness & Prevention
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                Recognizing early warning symptoms and closing PPE gaps
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Dermal absorption and spray-drift inhalation during mixing and spraying are leading
                drivers of acute agricultural poisoning. Consistent protective gear and early
                recognition of cholinergic red flags save lives.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {SYMPTOM_CATALOG.slice(0, 8).map((s) => (
                <div
                  key={s.name}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-emerald-950 bg-[#F8FAF9] dark:bg-[#0F1E17]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{s.name}</span>
                    <span
                      className={`text-xs font-medium ${
                        s.severe
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {s.severe ? 'Urgent Flag' : s.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{s.hint}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  enterDemoMode('farmer');
                  setActiveModule('knowledge_library');
                }}
                className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Read Complete Pesticide Knowledge Library</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Research & Team Details */}
      <section id="research" className="py-20 max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              04. Academic Project Foundation & Methodology
            </p>
            <h2 className="text-3xl font-bold tracking-tight">
              Supervised Machine Learning evaluated on High-Risk Sensitivity
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              In healthcare risk screening, raw classification accuracy can hide dangerous false
              negatives in minority high-risk cohorts. AgroShield AI applies stratified splitting,
              fold-isolated SMOTE oversampling, 5-fold cross-validation, ROC/PR analysis, and SHAP
              attributions—prioritizing high-risk sensitivity alongside Macro F1.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0F1D17]">
                <div className="font-semibold">Academic Project Details</div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Final-Year B.E. / B.Tech Computer Science & Engineering Capstone · Department of
                  Computer Science & Engineering · Supervised Learning & Applied Health Informatics.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0F1D17]">
                <div className="font-semibold">Full-Stack & Python Companion</div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  React + TypeScript + Tailwind + Firebase Auth/Firestore + Live Node Supervised ML
                  Engine + companion Python FastAPI, Scikit-learn, Joblib & SHAP repository in{' '}
                  <code className="font-mono text-emerald-700 dark:text-emerald-400">/ml-backend</code>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                enterDemoMode('researcher');
                setActiveModule('academic_methodology');
              }}
              className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>View Full Research Methodology & Viva Documentation</span>
            </button>
          </div>

          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-emerald-950">
              <img
                src="/src/assets/images/clinical_ml_lab_1796467052429.jpg"
                alt="Agricultural toxicology and machine learning research laboratory workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ & Contact */}
      <section className="border-t border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0C1712] py-20">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              05. Frequently Asked Questions
            </p>
            <h2 className="text-2xl font-bold tracking-tight">Transparency, ML Integrity & Safety</h2>
            <div className="divide-y divide-slate-200 dark:divide-emerald-950 border-t border-b border-slate-200 dark:border-emerald-950 mt-4">
              {LANDING_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left font-semibold text-sm sm:text-base cursor-pointer"
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 shrink-0 text-emerald-700" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-emerald-950 bg-[#F8FAF9] dark:bg-[#0F1E17]">
              <h3 className="text-lg font-bold">Contact & Research Feedback</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Questions from academic reviewers, rural health workers, or collaborators.
              </p>

              {contactSubmitted ? (
                <div className="mt-6 p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-900 dark:text-emerald-200 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Feedback received</p>
                    <p className="text-xs mt-1">
                      Thank you for contacting the AgroShield AI project team. Sign in to track support tickets inside the workspace.
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      required
                      maxLength={100}
                      placeholder="Dr. Ananya Rao / Reviewer Name"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#09120E] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      required
                      maxLength={150}
                      placeholder="name@institution.edu"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#09120E] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={3}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      required
                      minLength={10}
                      maxLength={1000}
                      placeholder="Share feedback, clinical dataset collaboration notes, or project inquiries..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#09120E] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#0D3B2A] hover:bg-[#14533C] dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
                  >
                    Send Message
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer & Medical Disclaimer */}
      <footer className="border-t border-slate-200 dark:border-emerald-950 bg-[#0B2E22] text-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-6 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5 text-white font-bold text-lg">
                <BrandLogo size={26} inverted />
                <span>AgroShield AI</span>
              </div>
              <p className="text-xs text-emerald-100/80 leading-relaxed max-w-md">
                Intelligent Pesticide Poisoning Risk Assessment and Monitoring System. Predict.
                Protect. Prevent. Final-Year Computer Science & Engineering Project.
              </p>
            </div>
            <div className="md:col-span-4 space-y-2 text-xs">
              <div className="font-semibold text-white">Emergency Access</div>
              <p className="text-emerald-100/80">
                India Ambulance: <strong className="font-mono">108</strong> · National Emergency:{' '}
                <strong className="font-mono">112</strong>
              </p>
              <p className="text-emerald-100/80">
                AIIMS Poison Information Centre: <strong className="font-mono">1800-116-117</strong>
              </p>
              <button
                type="button"
                onClick={openEmergencyDirectly}
                className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-white font-medium pt-1 cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Open Full Emergency Assistance</span>
              </button>
            </div>
            <div className="md:col-span-3 space-y-2 text-xs">
              <div className="font-semibold text-white">Governance</div>
              <div className="flex flex-col gap-1.5 items-start">
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="text-emerald-100/80 hover:text-white cursor-pointer"
                >
                  Privacy & Data Protection Policy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="text-emerald-100/80 hover:text-white cursor-pointer"
                >
                  Terms of Use & Academic Notice
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-emerald-900/80 text-xs text-emerald-100/75 leading-relaxed">
            <strong className="text-amber-300">Medical Disclaimer:</strong>{' '}
            {translate(language, 'medicalDisclaimer')} Built-in synthetic demonstration data models
            do not establish clinical diagnostic accuracy. Always consult a qualified physician for
            suspected pesticide exposure.
          </div>

          <div className="flex flex-wrap justify-between gap-4 text-xs text-emerald-200/60">
            <span>© {new Date().getFullYear()} AgroShield AI · CSE Academic Project</span>
            <span>Predict. Protect. Prevent.</span>
          </div>
        </div>
      </footer>

      {/* Privacy & Terms Modal */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F1E17] border border-slate-200 dark:border-emerald-900 rounded-2xl max-w-xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {legalModal === 'privacy'
                  ? 'Privacy Policy & Data Protection'
                  : 'Terms of Use & Ethical Limitations'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300 space-y-3 leading-relaxed max-h-[60vh] overflow-y-auto">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    AgroShield AI practices strict data minimisation. Patient records and personal
                    identifiers are isolated in Cloud Firestore using role-based security rules—never
                    publicly readable.
                  </p>
                  <p>
                    Identifiable patient names, phone numbers, or contact records are never sent to
                    the Gemini Educational Assistant. Research analytics operate on de-identified,
                    aggregated distributions.
                  </p>
                  <p>
                    Before any real-world deployment in India, compliance with the Digital Personal
                    Data Protection (DPDP) Act and institutional medical ethics approval is mandatory.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    AgroShield AI is an academic final-year engineering prototype designed for
                    pesticide safety awareness, screening education, and supervised ML research.
                  </p>
                  <p>
                    It does not diagnose pesticide poisoning, prescribe medications, or replace
                    licensed emergency clinicians. A Low-risk classification never proves toxicity is
                    absent.
                  </p>
                </>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
