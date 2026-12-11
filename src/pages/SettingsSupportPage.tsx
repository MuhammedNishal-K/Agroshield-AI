import React, { useState } from 'react';
import {
  User,
  Globe,
  Eye,
  Moon,
  Sun,
  ShieldCheck,
  Trash2,
  HelpCircle,
  Send,
  CheckCircle2,
  Stethoscope,
  FlaskConical,
  Clock,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, makeSafeDocId } from '../lib/firebase';
import { LANGUAGES } from '../lib/i18n';
import { LANDING_FAQS } from '../data/knowledgeBase';
import { useApp } from '../contexts/AppContext';
import type { LanguageCode } from '../types/app';

interface Props {
  mode: 'settings' | 'help_support';
}

export default function SettingsSupportPage({ mode }: Props) {
  const {
    profile,
    firebaseUser,
    isDemoMode,
    effectiveRole,
    updateUserProfile,
    resendVerificationEmail,
    deleteAccount,
    refreshData,
    refreshProfile,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    largeText,
    setLargeText,
    highContrast,
    setHighContrast,
    simpleMode,
    setSimpleMode,
    setActiveModule,
  } = useApp();

  // Profile state
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [district, setDistrict] = useState(profile?.district || '');
  const [stateName, setStateName] = useState(profile?.state || 'Karnataka');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [organization, setOrganization] = useState(profile?.organization || '');
  const [licenseNumber, setLicenseNumber] = useState(profile?.licenseNumber || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [requestedTrack, setRequestedTrack] = useState<'doctor_pending' | 'researcher_pending'>('doctor_pending');
  const [requestingVerification, setRequestingVerification] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Support / Feedback state
  const [fbName, setFbName] = useState(profile?.displayName || '');
  const [fbEmail, setFbEmail] = useState(profile?.email || '');
  const [fbCategory, setFbCategory] = useState<'general' | 'bug' | 'clinical_feedback' | 'research_inquiry'>('general');
  const [fbMessage, setFbMessage] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);
  const [fbSubmitted, setFbSubmitted] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error('Display name cannot be empty.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim().slice(0, 120),
        district: district.trim().slice(0, 100),
        state: stateName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 30),
        preferredLanguage: language,
        organization: organization.trim().slice(0, 150),
        licenseNumber: licenseNumber.trim().slice(0, 80),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const isPendingVerification =
    profile?.role === 'doctor_pending' ||
    profile?.role === 'researcher_pending' ||
    profile?.verificationStatus === 'pending';

  const isApprovedProfessional =
    (profile?.role === 'doctor' || profile?.role === 'researcher') &&
    profile?.verificationStatus === 'verified';

  const isUnverifiedResearcher =
    profile?.role === 'researcher' && profile?.verificationStatus !== 'verified';

  const handleRequestVerification = async () => {
    if (isDemoMode || !firebaseUser?.emailVerified) {
      toast.error('Please sign in with an email-verified account to submit a professional verification request.');
      return;
    }
    if (isPendingVerification) {
      toast.info('A verification request is already pending Administrator review.');
      return;
    }
    if (profile?.role !== 'farmer') {
      toast.error('Only standard Farmer accounts can submit a new role verification request.');
      return;
    }

    const trimmedOrg = organization.trim().slice(0, 150);
    const trimmedLicense = licenseNumber.trim().slice(0, 80);

    if (requestedTrack === 'doctor_pending') {
      if (!trimmedOrg || !trimmedLicense) {
        toast.error('Please provide both your Hospital/Clinic Name and Medical Registration / License Number.');
        return;
      }
    } else if (!trimmedOrg) {
      toast.error('Please provide your University, Research Institute, or Toxicology Lab affiliation.');
      return;
    }

    setRequestingVerification(true);
    try {
      const payload: {
        role: 'doctor_pending' | 'researcher_pending';
        verificationStatus: 'pending';
        organization: string;
        licenseNumber?: string;
        updatedAt: ReturnType<typeof serverTimestamp>;
      } = {
        role: requestedTrack,
        verificationStatus: 'pending',
        organization: trimmedOrg,
        updatedAt: serverTimestamp(),
      };
      if (trimmedLicense) {
        payload.licenseNumber = trimmedLicense;
      }

      await updateDoc(doc(db, 'users', firebaseUser.uid), payload);
      await refreshProfile();
      await refreshData();
      toast.success(
        requestedTrack === 'doctor_pending'
          ? 'Doctor verification request submitted. An Administrator will review your credentials.'
          : 'Researcher verification request submitted. An Administrator will review your affiliation.'
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to submit verification request.';
      toast.error(message);
    } finally {
      setRequestingVerification(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fbMessage.trim().length < 5) {
      toast.error('Please enter a message of at least 5 characters.');
      return;
    }
    setSubmittingFb(true);
    try {
      if (isDemoMode || !firebaseUser?.emailVerified) {
        setFbSubmitted(true);
        toast.success('Feedback recorded in demo preview. Sign in with a verified account to store in Firestore.');
        setFbMessage('');
        return;
      }
      const id = makeSafeDocId('fb');
      await setDoc(doc(db, 'feedback', id), {
        userId: firebaseUser.uid,
        name: (fbName.trim() || profile?.displayName || 'AgroShield User').slice(0, 120),
        email: (fbEmail.trim() || firebaseUser.email || 'user@agroshield.ai').slice(0, 200),
        category: fbCategory,
        message: fbMessage.trim().slice(0, 2000),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      setFbSubmitted(true);
      setFbMessage('');
      toast.success('Thank you! Your feedback has been submitted securely.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not submit feedback right now.');
    } finally {
      setSubmittingFb(false);
    }
  };

  if (mode === 'help_support') {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Help, Walkthrough & Support</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Quick guidance for farmers, healthcare professionals, and researchers using AgroShield AI.
          </p>
        </div>

        {/* Interactive Feature Walkthrough */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            Quick Platform Guide
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
            {[
              {
                title: '1. Run a 5-Step Risk Assessment',
                desc: 'Enter demographics, pesticide exposure details, PPE used, symptoms, and optional clinical vitals to get real supervised ML probabilities + SHAP factors.',
                action: () => setActiveModule('new_assessment'),
                cta: 'Open Assessment Wizard',
              },
              {
                title: '2. Scan a Pesticide Bottle Label',
                desc: 'Upload a bottle photo to extract product name, active ingredient, and hazard word via Gemini Vision, then verify and auto-fill the wizard.',
                action: () => setActiveModule('pesticide_scanner'),
                cta: 'Open Label Scanner',
              },
              {
                title: '3. Compare & Retrain ML Classifiers',
                desc: 'Inspect ROC/PR curves, confusion matrices, and upload de-identified CSV cohorts in the Research Laboratory.',
                action: () => setActiveModule('ml_performance'),
                cta: 'View ML Performance',
              },
              {
                title: '4. Immediate Emergency Access',
                desc: 'Reach 108/112, AIIMS Poisons Centre, and verified 5-step first aid at any time without waiting for predictions.',
                action: () => setActiveModule('emergency'),
                cta: 'Open Emergency Page',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">{item.title}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={item.action}
                  className="self-start text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {item.cta} →
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Frequently Asked Questions</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {LANDING_FAQS.map((f) => (
              <div key={f.q} className="py-3.5 space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{f.q}</div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Contact & Bug Report Form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Submit Feedback or Bug Report</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reports are stored securely in Firestore for review by the AgroShield AI project team.
            </p>
          </div>
          {fbSubmitted && (
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3.5 py-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Your message has been received. You may submit another inquiry below if needed.
            </div>
          )}
          <form onSubmit={handleSubmitFeedback} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  value={fbName}
                  onChange={(e) => setFbName(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={fbEmail}
                  onChange={(e) => setFbEmail(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                <select
                  value={fbCategory}
                  onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="general">General Feedback</option>
                  <option value="bug">Bug / Technical Issue</option>
                  <option value="clinical_feedback">Clinical Usability Feedback</option>
                  <option value="research_inquiry">Academic / Research Inquiry</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Message</label>
              <textarea
                rows={4}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                required
                minLength={5}
                maxLength={2000}
                placeholder="Describe your question, clinical suggestion, or issue (do not include personal health identifiers)..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={submittingFb}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {submittingFb ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // SETTINGS MODE
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Account & Accessibility Settings</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage your profile, role verification status, language preferences, and visual accessibility options.
        </p>
      </div>

      {/* Email Verification Notice if unverified */}
      {!isDemoMode && firebaseUser && !firebaseUser.emailVerified && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Your email address is not yet verified. Verify your inbox to unlock Firestore cloud persistence.</span>
          </div>
          <button
            type="button"
            onClick={resendVerificationEmail}
            className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800"
          >
            Resend Verification Email
          </button>
        </div>
      )}

      {/* Profile Management */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Profile Information</h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Role: <strong className="text-emerald-700 dark:text-emerald-400 uppercase">{effectiveRole}</strong>
            {profile?.verificationStatus && profile.verificationStatus !== 'none' ? ` · ${profile.verificationStatus}` : ''}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
            <input
              type="email"
              value={profile?.email || (isDemoMode ? 'demo@agroshield.local' : '')}
              disabled
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">District</label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="e.g. Mandya, Wayanad, Guntur"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">State</label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 9XXXXXXXXX"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Institution / PHC / Farm Organization
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Optional"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="px-5 py-2.5 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold disabled:opacity-60"
        >
          {savingProfile ? 'Saving Changes...' : 'Save Profile Settings'}
        </button>
      </form>

      {/* Professional Role Verification Section (signed-in non-demo accounts) */}
      {!isDemoMode && profile && profile.role !== 'admin' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Professional Role Verification
            </h2>
          </div>

          {isPendingVerification && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
              <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  {profile.role === 'researcher_pending'
                    ? 'Researcher Verification Pending Administrator Review'
                    : 'Doctor Verification Pending Administrator Review'}
                </div>
                <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                  Your application has been submitted and is awaiting Administrator approval. You cannot submit a duplicate request while this application is under review.
                </p>
                {(profile.organization || profile.licenseNumber) && (
                  <p className="text-amber-800/90 dark:text-amber-300/90 font-mono text-[11px] pt-1">
                    Submitted: {profile.organization || '—'}
                    {profile.licenseNumber ? ` · ID: ${profile.licenseNumber}` : ''}
                  </p>
                )}
              </div>
            </div>
          )}

          {isApprovedProfessional && (
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {profile.role === 'doctor'
                    ? 'Approved — Verified Healthcare Professional'
                    : 'Approved — Verified ML Researcher'}
                </div>
                <p className="text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  {profile.role === 'doctor'
                    ? 'Your healthcare credentials have been verified by an Administrator. Clinical screening and review features are active.'
                    : 'Your researcher affiliation has been verified by an Administrator. Research Laboratory and dataset workflows are active.'}
                </p>
              </div>
            </div>
          )}

          {isUnverifiedResearcher && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Researcher Account Awaiting Administrator Verification
                </div>
                <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                  Researcher privileges require explicit Administrator verification. Please contact your Administrator to verify this account.
                </p>
              </div>
            </div>
          )}

          {profile.role === 'farmer' && !isPendingVerification && (
            <div className="space-y-4">
              {profile.verificationStatus === 'rejected' && (
                <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 flex items-start gap-2.5 text-xs">
                  <XCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-red-900 dark:text-red-200">
                      Previous Verification Request Not Approved
                    </div>
                    <p className="text-red-800 dark:text-red-300 leading-relaxed">
                      Your earlier request was rejected by an Administrator. You may update your institutional details below and submit a new application for review.
                    </p>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                For clinical safety and data privacy, accounts start as standard Farmer profiles and cannot self-assign Doctor, Researcher, or Administrator privileges. Choose the role you wish to apply for below; an Administrator will review your details.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRequestedTrack('doctor_pending')}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    requestedTrack === 'doctor_pending'
                      ? 'border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Stethoscope className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Doctor Verification</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    For licensed clinicians reviewing pesticide exposure assessments.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRequestedTrack('researcher_pending')}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    requestedTrack === 'researcher_pending'
                      ? 'border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <FlaskConical className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Researcher Verification</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    For toxicology &amp; ML researchers working with de-identified datasets.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {requestedTrack === 'doctor_pending'
                      ? 'Hospital / Primary Health Centre Name'
                      : 'University / Research Institution'}
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={
                      requestedTrack === 'doctor_pending'
                        ? 'e.g. Mandya District Hospital / PHC'
                        : 'e.g. Agricultural Toxicology Research Lab'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {requestedTrack === 'doctor_pending'
                      ? 'Medical Registration / License No. (Required)'
                      : 'Researcher / Institutional ID (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder={
                      requestedTrack === 'doctor_pending'
                        ? 'NMC / State Medical Council Registration No.'
                        : 'ORCID / Faculty / Lab ID (Optional)'
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleRequestVerification}
                disabled={requestingVerification || !firebaseUser?.emailVerified}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {requestingVerification
                  ? 'Submitting Request...'
                  : requestedTrack === 'doctor_pending'
                    ? 'Submit Doctor Verification Request'
                    : 'Submit Researcher Verification Request'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Language, Theme & Accessibility */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Language, Theme & Rural Accessibility</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              Interface & TTS Voice Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.native})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Color Theme</label>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="w-full inline-flex items-center justify-between px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>{darkMode ? 'Dark Mode Active' : 'Light Mode Active'}</span>
              {darkMode ? <Moon className="w-4 h-4 text-emerald-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {[
            { label: 'Large Text Mode', desc: 'Increases font scale for easier field reading', value: largeText, set: setLargeText },
            { label: 'High Contrast Mode', desc: 'Boosts visual contrast in outdoor sunlight', value: highContrast, set: setHighContrast },
            { label: 'Simple Language Mode', desc: 'Streamlines labels and safety explanations', value: simpleMode, set: setSimpleMode },
          ].map((opt) => (
            <label
              key={opt.label}
              className="flex items-start justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={opt.value}
                onChange={(e) => opt.set(e.target.checked)}
                className="mt-0.5 accent-emerald-700 w-4 h-4"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Account Deletion Zone */}
      {!isDemoMode && firebaseUser && (
        <div className="bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/60 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-red-800 dark:text-red-300">
            <Trash2 className="w-4 h-4" />
            Danger Zone: Delete Account
          </div>
          <p className="text-xs text-red-900/80 dark:text-red-200/80">
            Permanently deletes your AgroShield AI profile and Firebase authentication credentials. This action cannot be undone.
          </p>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 py-2 rounded-lg border border-red-400 dark:border-red-700 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100/60 dark:hover:bg-red-950/60"
            >
              Delete My Account
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteAccount();
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Confirm Permanent Deletion'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
