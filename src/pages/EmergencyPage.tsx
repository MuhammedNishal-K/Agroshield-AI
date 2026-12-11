import React, { useState } from 'react';
import {
  PhoneCall,
  AlertTriangle,
  MapPin,
  Copy,
  Check,
  ShieldAlert,
  Volume2,
  ExternalLink,
  HeartPulse,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { EMERGENCY_CONTACTS, VERIFIED_FIRST_AID_STEPS } from '../data/knowledgeBase';
import { speakText } from '../lib/i18n';
import { useApp } from '../contexts/AppContext';

export default function EmergencyPage() {
  const { language, firebaseUser, isDemoMode, setViewMode, setActiveModule } = useApp();
  const [copiedNum, setCopiedNum] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number } | null>(null);

  const handleCopy = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedNum(num);
      toast.success(`Copied ${num} to clipboard.`);
      window.setTimeout(() => setCopiedNum(null), 2000);
    } catch {
      toast.info(`Emergency number: ${num}`);
    }
  };

  const handleLocateHospital = () => {
    if (!('geolocation' in navigator)) {
      toast.info('Opening general nearby emergency hospital search.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
        toast.success('Coordinates captured. Use the verified map link below to locate the nearest emergency room.');
      },
      () => {
        setLocating(false);
        toast.warning('Location permission declined. You can still open the hospital directory search below.');
      },
      { timeout: 8000 }
    );
  };

  const hospitalSearchUrl = geoCoords
    ? `https://www.google.com/maps/search/emergency+hospital+poison+center/@${geoCoords.lat.toFixed(5)},${geoCoords.lng.toFixed(5)},13z`
    : 'https://www.google.com/maps/search/emergency+hospital+near+me';

  const readFirstAidAloud = () => {
    const script =
      'Urgent pesticide exposure first aid. Call 108 or 112 immediately for severe symptoms. ' +
      VERIFIED_FIRST_AID_STEPS.map((s) => `Step ${s.step}: ${s.title}. ${s.detail}`).join(' ');
    speakText(script, language);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {!firebaseUser && !isDemoMode && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setViewMode('landing')}
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to AgroShield AI Home
          </button>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Public Emergency Access · No Sign-In Required
          </span>
        </div>
      )}

      {/* Critical Triage Banner */}
      <div className="bg-red-700 text-white rounded-xl p-6 sm:p-7 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-7 h-7 shrink-0 mt-0.5 text-red-100" />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Immediate Pesticide Poisoning Emergency Assistance
              </h1>
              <p className="text-sm text-red-100 mt-1 max-w-2xl">
                If an exposed person has breathing difficulty, loss of consciousness, seizures, severe tremors, confusion, or uncontrolled salivation, call emergency medical services immediately. Do not wait for a machine learning risk score.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
            <a
              href="tel:108"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white text-red-800 font-bold text-sm hover:bg-red-50 transition-colors"
            >
              <PhoneCall className="w-4 h-4" />
              Call 108 Ambulance
            </a>
            <a
              href="tel:112"
              className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-red-900/70 border border-red-400/50 text-white font-semibold text-xs hover:bg-red-900 transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Call 112 National Emergency
            </a>
          </div>
        </div>
      </div>

      {/* Emergency Helplines + Hospital Finder */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Verified Toxicology & Emergency Helplines (India)
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Tap to dial or copy</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {EMERGENCY_CONTACTS.map((c) => (
              <div key={c.number} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{c.region}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {c.availability} · {c.notes}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:${c.number.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold tabular-nums"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    {c.number}
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(c.number)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    title="Copy number"
                  >
                    {copiedNum === c.number ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Nearby Hospital Locator */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <MapPin className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Locate Nearest Emergency Hospital
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Use GPS coordinates on your device to locate the closest district hospital, primary health centre (PHC), or emergency toxicology ward.
            </p>
            {geoCoords && (
              <div className="text-xs font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-lg tabular-nums">
                GPS: {geoCoords.lat.toFixed(4)}, {geoCoords.lng.toFixed(4)}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleLocateHospital}
              disabled={locating}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              {locating ? 'Detecting GPS Location...' : 'Detect My Current Coordinates'}
            </button>
            <a
              href={hospitalSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Open Nearest Emergency Hospitals
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Verified 5-Step Field First Aid Protocol */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Verified 5-Step Immediate First Aid Before Medical Arrival
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Safe, non-prescriptive stabilization steps aligned with WHO & ICMR acute poisoning guidance.
            </p>
          </div>
          <button
            type="button"
            onClick={readFirstAidAloud}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Read Steps Aloud
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {VERIFIED_FIRST_AID_STEPS.map((item) => (
            <div
              key={item.step}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2"
            >
              <div className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                STEP {item.step}
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{item.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* What to Tell the Doctor Checklist + Safety Notice */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60 rounded-xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
            <ShieldAlert className="w-4 h-4" />
            Critical Warning: Avoid Unverified Home Remedies
          </div>
          <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
            Never administer atropine, pralidoxime, salt water, milk, cooking oil, or herbal mixtures outside medical supervision. Induced vomiting after solvent-based pesticides increases risk of chemical pneumonitis.
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Bring the Pesticide Label or Scan Details
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Sharing the chemical class (e.g., Organophosphate vs Pyrethroid vs Herbicide), approximate exposure duration, and time of onset helps emergency physicians initiate appropriate hospital protocol immediately.
            </p>
          </div>
          {(firebaseUser || isDemoMode) && (
            <button
              type="button"
              onClick={() => setActiveModule('new_assessment')}
              className="self-start text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Document exposure details in Risk Assessment Wizard →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
