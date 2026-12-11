import React from 'react';
import {
  GraduationCap,
  Cpu,
  Database,
  ShieldCheck,
  AlertCircle,
  Layers,
  CheckCircle2,
  BookOpen,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export default function AcademicMethodologyPage() {
  const { setActiveModule } = useApp();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-[#0D3B2A] text-white rounded-xl p-6 sm:p-8 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-200">
          <GraduationCap className="w-4 h-4" />
          <span>Final-Year Computer Science & Engineering Project Documentation</span>
          <span>·</span>
          <span>Viva & Architecture Reference</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Supervised Learning Model for Pesticide Poisoning (AgroShield AI)
        </h1>
        <p className="text-sm text-emerald-100/90 max-w-3xl leading-relaxed">
          An explainable supervised machine learning decision-support architecture for early agricultural pesticide poisoning risk stratification, exposure surveillance, and multilingual rural safety education.
        </p>
      </div>

      {/* Problem Statement & Objectives */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">1. Problem Statement</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Acute and sub-acute occupational pesticide poisoning remains a major preventable health hazard across rural agricultural communities. Farmers frequently handle organophosphates, carbamates, and herbicides without chemical-resistant PPE, while primary health centres lack rapid structured triage tools that combine exposure parameters, PPE compliance, symptoms, and vital signs into interpretable risk estimates.
          </p>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">2. Core Project Objectives</h2>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Benchmark 6 supervised classification algorithms under stratified 80/20 split and 5-fold cross-validation.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Address severe-case class imbalance via strictly fold-isolated SMOTE oversampling (zero test leakage).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Provide instance-level Explainable AI (SHAP marginal attributions) and prioritize High-Risk Sensitivity (Recall).</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Decouple safety education & label OCR (Gemini) cleanly from core supervised ML risk inference.</span>
            </li>
          </ul>
        </section>
      </div>

      {/* Existing vs Proposed System Comparison */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            3. Existing vs. Proposed System Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Dimension</th>
                <th className="py-3 px-4 font-semibold">Conventional Manual Screening</th>
                <th className="py-3 px-4 font-semibold">Proposed AgroShield AI System</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Risk Triage Speed</td>
                <td className="py-3 px-4">Delayed until hospital visit; inconsistent paper forms</td>
                <td className="py-3 px-4">Structured 5-step intake with independent severe-symptom emergency alert</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Analytical Transparency</td>
                <td className="py-3 px-4">Opaque checklists or black-box neural networks</td>
                <td className="py-3 px-4">6 benchmarked supervised classifiers + per-patient SHAP feature attributions</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Imbalanced Severe Cases</td>
                <td className="py-3 px-4">High false-negative rate on rare acute intoxications</td>
                <td className="py-3 px-4">Fold-isolated SMOTE balancing + explicit High-Risk Recall monitoring</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Language & Field Accessibility</td>
                <td className="py-3 px-4">English-only toxicology sheets difficult for rural workers</td>
                <td className="py-3 px-4">6 Indian languages, TTS read-aloud, offline drafts, and label vision scanner</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Data Governance</td>
                <td className="py-3 px-4">Unencrypted registers without access control</td>
                <td className="py-3 px-4">Firebase Auth + 4-role Firestore RBAC + immutable audit log trail</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* System Architecture & Data Flow Diagram (Clean SVG) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            4. End-to-End System Architecture & ML Data Flow
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">Strict separation of Supervised ML vs. Gemini AI</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-stretch">
          {[
            {
              step: 'Layer 1 · Intake & Auth',
              icon: ShieldCheck,
              items: [
                'React 19 + TypeScript SPA',
                'Firebase Auth (Google / Email)',
                '5-Step Exposure & Symptom Wizard',
                'Independent Rule-Free Emergency Triage',
              ],
            },
            {
              step: 'Layer 2 · Feature Pipeline',
              icon: Database,
              items: [
                '17 Clinical & Exposure Features',
                'Median Imputation & Z-Scaling',
                'Stratified 80/20 Split + 5-Fold CV',
                'Fold-Isolated SMOTE Oversampling',
              ],
            },
            {
              step: 'Layer 3 · Supervised ML Engine',
              icon: Cpu,
              items: [
                'RF, Gradient Boosting, LogReg',
                'Decision Tree, Linear SVM, KNN',
                'Calibrated Class Probabilities',
                'Marginal SHAP & Permutation Importance',
              ],
            },
            {
              step: 'Layer 4 · Clinical & Edu Outputs',
              icon: BookOpen,
              items: [
                'Firestore RBAC Persistence + Audit Logs',
                'PDF Clinical & ML Evaluation Reports',
                'Gemini Label OCR (User-Verified)',
                'Gemini Multilingual Safety Educator',
              ],
            },
          ].map((box, idx) => {
            const Icon = box.icon;
            return (
              <div
                key={box.step}
                className="relative p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{box.step}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {box.items.map((it) => (
                      <li key={it} className="leading-snug">
                        • {it}
                      </li>
                    ))}
                  </ul>
                </div>
                {idx < 3 && (
                  <div className="hidden lg:flex justify-end text-emerald-700/60 dark:text-emerald-400/50">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Preprocessing, Algorithms, Limitations & Future Scope */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            5. Feature Engineering & Algorithm Rationale
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Each assessment encodes 17 structured predictors: patient age, experience years, chemical toxicity tier (organophosphate/carbamate vs pyrethroid/fungicide), exposure duration, frequency index, hours since exposure, enclosed environment flag, accidental spill flag, ingestion/inhalation route indicators, PPE protection ratio, total symptom count, cholinergic/neurological red-flag count, severity score, heart rate, respiratory rate, and SpO₂.
          </p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Tree ensembles (Random Forest and Gradient Boosting) capture nonlinear interactions such as organophosphate exposure combined with zero PPE and prolonged duration, while Logistic Regression and Linear SVM provide interpretable linear baselines. A companion Python FastAPI + Scikit-learn + XGBoost + SHAP service is bundled in <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">/ml-backend</code> for offline experiments.
          </p>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600" />
            6. Ethical Safeguards, Limitations & Future Scope
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>
              <strong className="text-slate-900 dark:text-white">Synthetic Cohort Transparency:</strong> The bundled 660-row baseline dataset is explicitly labeled synthetic demonstration data. Metrics prove sound leakage-free ML engineering and do not substitute for institutional clinical trials.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Clinical Calibration Boundary:</strong> Predicted probabilities are statistical class scores, never diagnostic certainty. Emergency triage operates independently of ML inference so critical patients are warned immediately.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Future Scope:</strong> Prospective validation on ethics-approved district hospital toxicology registries, integration of plasma/RBC acetylcholinesterase biomarker labs, and wearable heat/spray-drift IoT telemetry.
            </li>
          </ul>
        </section>
      </div>

      {/* Academic References & Live Exploration CTA */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">7. Key Academic & Clinical References</h2>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <li>World Health Organization (WHO). <em>The WHO Recommended Classification of Pesticides by Hazard and Guidelines to Classification</em>.</li>
          <li>Eddleston, M., Buckley, N. A., Eyer, P., & Dawson, A. H. <em>Management of acute organophosphorus pesticide poisoning</em>, The Lancet.</li>
          <li>Chawla, N. V., Bowyer, K. W., Hall, L. O., & Kegelmeyer, W. P. <em>SMOTE: Synthetic Minority Over-sampling Technique</em>, JAIR.</li>
          <li>Lundberg, S. M., & Lee, S. I. <em>A Unified Approach to Interpreting Model Predictions (SHAP)</em>, NeurIPS.</li>
          <li>Breiman, L. <em>Random Forests</em>, Machine Learning, 45(1), 5–32.</li>
        </ol>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setActiveModule('ml_performance')}
            className="px-4 py-2 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold"
          >
            Inspect Live ML Performance Metrics
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('research_lab')}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            Open Interactive Research Laboratory
          </button>
        </div>
      </section>
    </div>
  );
}
