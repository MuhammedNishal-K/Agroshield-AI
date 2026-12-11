import React, { useCallback, useEffect, useState } from 'react';
import {
  Shield,
  Users,
  Activity,
  FilePlus2,
  MessageSquare,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Lock,
  Clock,
  UserCheck,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db, makeSafeDocId, timestampToIso } from '../lib/firebase';
import { useApp } from '../contexts/AppContext';
import type { FeedbackRecord, UserProfile, UserRole } from '../types/app';

interface HealthStatus {
  status: string;
  mlEngine?: string;
  activeModel?: string;
  geminiConfigured?: boolean;
  timestamp?: string;
}

export default function AdminDashboardPage() {
  const { isAdmin, firebaseUser, auditLogs, assessments, patients, logAuditEvent, refreshData } = useApp();
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [processingUid, setProcessingUid] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<{
    applicant: UserProfile;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [pendingRegistryAction, setPendingRegistryAction] = useState<{
    targetUser: UserProfile;
    action: 'verify_legacy_researcher' | 'revoke_to_farmer';
  } | null>(null);

  // New Knowledge Article form
  const [artTitle, setArtTitle] = useState('');
  const [artCategory, setArtCategory] = useState('Safe Handling');
  const [artSummary, setArtSummary] = useState('');
  const [artContent, setArtContent] = useState('');
  const [artSource, setArtSource] = useState('WHO / ICMR Guidelines');
  const [savingArt, setSavingArt] = useState(false);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [uSnap, fbSnap, healthRes] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(100))),
        getDocs(query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(50))),
        fetch('/api/health').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);

      setUsersList(
        uSnap.docs.map((d) => {
          const x = d.data();
          return {
            uid: d.id,
            displayName: x.displayName || 'Unnamed',
            email: x.email || '',
            role: x.role as UserRole,
            verificationStatus: x.verificationStatus || 'none',
            district: x.district || '',
            state: x.state || '',
            organization: x.organization || '',
            licenseNumber: x.licenseNumber || '',
            preferredLanguage: x.preferredLanguage || 'en',
            createdAt: timestampToIso(x.createdAt),
            updatedAt: timestampToIso(x.updatedAt),
          };
        })
      );

      setFeedbackList(
        fbSnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            userId: x.userId,
            name: x.name,
            email: x.email,
            category: x.category,
            message: x.message,
            status: x.status,
            createdAt: timestampToIso(x.createdAt),
          };
        })
      );

      if (healthRes) setHealth(healthRes);
    } catch (err) {
      console.error('Admin load error:', err);
      toast.error('Failed loading some administrative collections.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Administrator Access Required</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          This module is strictly restricted to verified Administrators via Firebase Security Rules. Standard accounts cannot self-assign administrative privileges.
        </p>
      </div>
    );
  }

  const isPendingApplication = (u: UserProfile) =>
    u.role === 'doctor_pending' ||
    u.role === 'researcher_pending' ||
    u.verificationStatus === 'pending';

  const handleRegistryAction = async (
    targetUser: UserProfile,
    action: 'verify_legacy_researcher' | 'revoke_to_farmer'
  ) => {
    if (!isAdmin || !firebaseUser?.emailVerified) {
      toast.error('Verified Administrator authorization is required for role updates.');
      return;
    }
    if (targetUser.uid === firebaseUser.uid) {
      toast.error('Administrators cannot modify their own role or verification status here.');
      setPendingRegistryAction(null);
      return;
    }

    setProcessingUid(targetUser.uid);
    try {
      const latestSnap = await getDoc(doc(db, 'users', targetUser.uid));
      if (!latestSnap.exists()) {
        toast.error('Target user record no longer exists.');
        setPendingRegistryAction(null);
        await loadAdminData();
        return;
      }

      const latestData = latestSnap.data();
      const latestRole = latestData.role as UserRole;
      const latestStatus = (latestData.verificationStatus || 'none') as UserProfile['verificationStatus'];

      if (
        latestRole === 'admin' ||
        latestRole === 'doctor_pending' ||
        latestRole === 'researcher_pending' ||
        latestStatus === 'pending'
      ) {
        toast.error('This account cannot be updated here. Review pending requests in the Applications Queue.');
        setPendingRegistryAction(null);
        await loadAdminData();
        return;
      }

      let nextRole: 'farmer' | 'researcher';
      let nextStatus: 'none' | 'verified';
      let auditSummary: string;
      let successMessage: string;

      if (action === 'verify_legacy_researcher') {
        if (latestRole !== 'researcher' || latestStatus === 'verified') {
          toast.error('Only legacy unverified researcher accounts can be verified here.');
          setPendingRegistryAction(null);
          await loadAdminData();
          return;
        }
        nextRole = 'researcher';
        nextStatus = 'verified';
        auditSummary = `Verified legacy researcher ${targetUser.email}: role=researcher, verification=verified`;
        successMessage = `Verified ${targetUser.displayName} as researcher (verified).`;
      } else {
        if (latestRole !== 'doctor' && latestRole !== 'researcher') {
          toast.error('Only existing Doctor or Researcher accounts can be revoked to Farmer.');
          setPendingRegistryAction(null);
          await loadAdminData();
          return;
        }
        nextRole = 'farmer';
        nextStatus = 'none';
        auditSummary = `Revoked ${latestRole} privileges for ${targetUser.email}: role=farmer, verification=none`;
        successMessage = `Revoked ${targetUser.displayName} to farmer (none).`;
      }

      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: nextRole,
        verificationStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === targetUser.uid ? { ...u, role: nextRole, verificationStatus: nextStatus } : u
        )
      );
      await logAuditEvent('UPDATE_USER_ROLE', 'users', auditSummary, targetUser.uid);
      await refreshData();
      setPendingRegistryAction(null);
      toast.success(successMessage);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Role update failed.');
    } finally {
      setProcessingUid(null);
    }
  };

  const handleApplicationDecision = async (
    applicant: UserProfile,
    decision: 'approve' | 'reject'
  ) => {
    if (!isAdmin || !firebaseUser?.emailVerified) {
      toast.error('Verified Administrator authorization is required to review applications.');
      return;
    }
    if (applicant.uid === firebaseUser.uid) {
      toast.error('Applicants cannot approve or reject their own verification application.');
      return;
    }
    if (!isPendingApplication(applicant)) {
      toast.error('This application is no longer pending.');
      setPendingDecision(null);
      return;
    }

    setProcessingUid(applicant.uid);
    try {
      // Re-fetch current document from Firestore before deciding so already-processed applications cannot be overwritten
      const latestSnap = await getDoc(doc(db, 'users', applicant.uid));
      if (!latestSnap.exists()) {
        toast.error('Applicant user record no longer exists.');
        setPendingDecision(null);
        await loadAdminData();
        return;
      }

      const latestData = latestSnap.data();
      const latestRole = latestData.role as UserRole;
      const latestStatus = (latestData.verificationStatus || 'none') as UserProfile['verificationStatus'];
      const stillPending =
        latestRole === 'doctor_pending' ||
        latestRole === 'researcher_pending' ||
        latestStatus === 'pending';

      if (!stillPending) {
        toast.info('This application has already been processed and is no longer pending.');
        setPendingDecision(null);
        await loadAdminData();
        return;
      }

      let nextRole: 'farmer' | 'doctor' | 'researcher';
      let nextStatus: 'verified' | 'rejected';

      if (decision === 'approve') {
        if (latestRole === 'doctor_pending') {
          nextRole = 'doctor';
          nextStatus = 'verified';
        } else if (latestRole === 'researcher_pending') {
          nextRole = 'researcher';
          nextStatus = 'verified';
        } else {
          toast.error('Cannot approve an application without an explicit doctor_pending or researcher_pending role.');
          setPendingDecision(null);
          return;
        }
      } else {
        nextRole = 'farmer';
        nextStatus = 'rejected';
      }

      await updateDoc(doc(db, 'users', applicant.uid), {
        role: nextRole,
        verificationStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });

      setUsersList((prev) =>
        prev.map((u) =>
          u.uid === applicant.uid ? { ...u, role: nextRole, verificationStatus: nextStatus } : u
        )
      );

      await logAuditEvent(
        'UPDATE_USER_ROLE',
        'users',
        `${decision === 'approve' ? 'Approved' : 'Rejected'} ${latestRole} application for ${applicant.email}: role=${nextRole}, verification=${nextStatus}`,
        applicant.uid
      );
      await refreshData();
      setPendingDecision(null);
      toast.success(
        decision === 'approve'
          ? `Approved ${applicant.displayName} as verified ${nextRole}.`
          : `Rejected application for ${applicant.displayName} (set to farmer · rejected).`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to process verification decision.');
    } finally {
      setProcessingUid(null);
    }
  };

  const handleFeedbackStatus = async (id: string, status: FeedbackRecord['status']) => {
    try {
      await updateDoc(doc(db, 'feedback', id), { status });
      setFeedbackList((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
      toast.success(`Feedback marked ${status}.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed updating feedback.');
    }
  };

  const handlePublishArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (artTitle.trim().length < 3 || artSummary.trim().length < 5 || artContent.trim().length < 10) {
      toast.error('Please complete title, summary, and full educational content.');
      return;
    }
    setSavingArt(true);
    try {
      const id = makeSafeDocId('kb');
      await setDoc(doc(db, 'knowledgeArticles', id), {
        title: artTitle.trim().slice(0, 200),
        category: artCategory.trim().slice(0, 80),
        summary: artSummary.trim().slice(0, 500),
        content: artContent.trim().slice(0, 8000),
        sourceReference: artSource.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent('PUBLISH_ARTICLE', 'knowledgeArticles', `Published safety article: ${artTitle.trim()}`, id);
      setArtTitle('');
      setArtSummary('');
      setArtContent('');
      toast.success('Safety guide published to Knowledge Library.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not publish article.');
    } finally {
      setSavingArt(false);
    }
  };

  const handleBackupExport = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      usersCount: usersList.length,
      patientsCount: patients.length,
      assessmentsCount: assessments.length,
      feedbackCount: feedbackList.length,
      auditLogsCount: auditLogs.length,
      users: usersList,
      assessments,
      feedback: feedbackList,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AgroShield_Admin_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported JSON backup snapshot.');
  };

  const pendingApplications = usersList.filter(isPendingApplication);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Shield className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
            System Administration & Governance
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Verify healthcare professionals, review feedback, publish safety guides, and inspect immutable audit trails.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleBackupExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup JSON
          </button>
        </div>
      </div>

      {/* System Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Registered Accounts</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">{usersList.length}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Pending Verification Applications</div>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
            {pendingApplications.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Open Feedback Items</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
            {feedbackList.filter((f) => f.status === 'open').length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Backend ML & API Status</div>
          <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 flex items-center gap-1.5">
            <Activity className="w-4 h-4" />
            {health?.status === 'ok' ? `Healthy · ${health.activeModel || 'ML Ready'}` : 'Checking...'}
          </div>
        </div>
      </div>

      {/* Professional Verification Applications Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Professional Verification Applications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Review pending Doctor and Researcher verification requests. All decisions are recorded in the immutable audit log.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
            {pendingApplications.length} pending
          </span>
        </div>

        {pendingApplications.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No pending Doctor or Researcher verification applications at this time.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingApplications.map((applicant) => {
              const isSelf = applicant.uid === firebaseUser?.uid;
              const isBusy = processingUid === applicant.uid;
              const canApprove =
                applicant.role === 'doctor_pending' || applicant.role === 'researcher_pending';
              const isConfirming = pendingDecision?.applicant.uid === applicant.uid;
              const requestedRoleLabel =
                applicant.role === 'doctor_pending'
                  ? 'Doctor (doctor_pending)'
                  : applicant.role === 'researcher_pending'
                    ? 'Researcher (researcher_pending)'
                    : `${applicant.role} (pending status)`;

              return (
                <div key={applicant.uid} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {applicant.displayName}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">{applicant.email}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-1 text-slate-600 dark:text-slate-300 pt-0.5">
                        <div>
                          <span className="text-slate-400">Requested Role: </span>
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                            {requestedRoleLabel}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Organization: </span>
                          <span>{applicant.organization || 'Not provided'}</span>
                        </div>
                        {(applicant.role === 'doctor_pending' || applicant.licenseNumber) && (
                          <div>
                            <span className="text-slate-400">License / ID: </span>
                            <span className="font-mono">{applicant.licenseNumber || 'Not provided'}</span>
                          </div>
                        )}
                        <div className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span className="text-slate-400">Status: </span>
                          <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {applicant.verificationStatus}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isSelf ? (
                        <span className="text-[11px] text-slate-500 italic">
                          Cannot review your own application
                        </span>
                      ) : !isConfirming ? (
                        <>
                          {canApprove && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPendingDecision({ applicant, decision: 'approve' })}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {applicant.role === 'researcher_pending'
                                ? 'Approve Researcher'
                                : 'Approve Doctor'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingDecision({ applicant, decision: 'reject' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                            {pendingDecision.decision === 'approve'
                              ? `Confirm approval as verified ${applicant.role === 'researcher_pending' ? 'researcher' : 'doctor'}?`
                              : 'Confirm rejection (sets role to farmer · rejected)?'}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApplicationDecision(applicant, pendingDecision.decision)}
                            className={`px-2.5 py-1 rounded text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                              pendingDecision.decision === 'approve'
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : 'bg-red-700 hover:bg-red-800'
                            }`}
                          >
                            {isBusy
                              ? 'Saving...'
                              : pendingDecision.decision === 'approve'
                                ? 'Confirm Approve'
                                : 'Confirm Reject'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingDecision(null)}
                            className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* User & Role Governance Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">User Role &amp; Verification Registry</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase">
              <tr>
                <th className="py-3 px-4 font-semibold">User</th>
                <th className="py-3 px-4 font-semibold">Credentials / Affiliation</th>
                <th className="py-3 px-4 font-semibold">Current Role</th>
                <th className="py-3 px-4 font-semibold text-right">Governance Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => {
                const isSelf = u.uid === firebaseUser?.uid;
                const isPending = isPendingApplication(u);
                const isUnverifiedLegacyResearcher =
                  u.role === 'researcher' && u.verificationStatus !== 'verified';
                const canRevokeToFarmer = u.role === 'doctor' || u.role === 'researcher';
                const isBusy = processingUid === u.uid;
                const isConfirmingRegistry = pendingRegistryAction?.targetUser.uid === u.uid;

                return (
                  <tr key={u.uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.displayName}</div>
                      <div className="text-slate-500 dark:text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {u.organization || '—'}
                      {u.licenseNumber ? ` · License: ${u.licenseNumber}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{u.role}</span>
                      {u.verificationStatus !== 'none' && (
                        <span className="text-slate-500"> · {u.verificationStatus}</span>
                      )}
                      {isUnverifiedLegacyResearcher && (
                        <span className="text-amber-700 dark:text-amber-400"> · unverified</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isSelf ? (
                        <span className="text-[11px] text-slate-500 italic">
                          Current administrator
                        </span>
                      ) : isPending ? (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          Review in Applications Queue above
                        </span>
                      ) : u.role === 'admin' ? (
                        <span className="text-[11px] text-slate-500">
                          Administrator account
                        </span>
                      ) : u.role === 'farmer' ? (
                        <span className="text-[11px] text-slate-500">
                          Promotion requires pending application via Settings
                        </span>
                      ) : isConfirmingRegistry && pendingRegistryAction ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                            {pendingRegistryAction.action === 'verify_legacy_researcher'
                              ? 'Verify legacy researcher?'
                              : 'Revoke to farmer (status: none)?'}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegistryAction(u, pendingRegistryAction.action)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold text-white disabled:opacity-50 cursor-pointer ${
                              pendingRegistryAction.action === 'verify_legacy_researcher'
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : 'bg-red-700 hover:bg-red-800'
                            }`}
                          >
                            {isBusy
                              ? 'Saving...'
                              : pendingRegistryAction.action === 'verify_legacy_researcher'
                                ? 'Confirm Verify'
                                : 'Confirm Revoke'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingRegistryAction(null)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {isUnverifiedLegacyResearcher && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingRegistryAction({
                                  targetUser: u,
                                  action: 'verify_legacy_researcher',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Verify Researcher
                            </button>
                          )}
                          {canRevokeToFarmer && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingRegistryAction({
                                  targetUser: u,
                                  action: 'revoke_to_farmer',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Revoke to Farmer
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {usersList.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No user documents loaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Publish Knowledge Article + Feedback Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handlePublishArticle}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Publish Knowledge Library Guide</h2>
          </div>
          <input
            type="text"
            value={artTitle}
            onChange={(e) => setArtTitle(e.target.value)}
            placeholder="Article Title"
            required
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={artCategory}
              onChange={(e) => setArtCategory(e.target.value)}
              placeholder="Category (e.g. PPE Guide)"
              required
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={artSource}
              onChange={(e) => setArtSource(e.target.value)}
              placeholder="Reference Source"
              required
              className="px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <input
            type="text"
            value={artSummary}
            onChange={(e) => setArtSummary(e.target.value)}
            placeholder="Short summary (1-2 sentences)"
            required
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <textarea
            rows={4}
            value={artContent}
            onChange={(e) => setArtContent(e.target.value)}
            placeholder="Detailed educational safety guidance..."
            required
            className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={savingArt}
            className="px-4 py-2 rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white text-xs font-semibold disabled:opacity-60"
          >
            {savingArt ? 'Publishing...' : 'Publish Article'}
          </button>
        </form>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">User Feedback & Bug Queue</h2>
          </div>
          {feedbackList.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No feedback submissions yet.</p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {feedbackList.map((fb) => (
                <div
                  key={fb.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {fb.name} · <span className="text-slate-500 font-normal">{fb.category}</span>
                    </span>
                    <select
                      value={fb.status}
                      onChange={(e) => handleFeedbackStatus(fb.id, e.target.value as FeedbackRecord['status'])}
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                    >
                      <option value="open">open</option>
                      <option value="reviewed">reviewed</option>
                      <option value="resolved">resolved</option>
                    </select>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{fb.message}</p>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {fb.email} · {new Date(fb.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Immutable Audit Trail */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Immutable Audit Log Trail</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Append-only records enforced by Firestore rules (no update or delete permitted).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                <th className="py-2.5 px-4 font-semibold">Actor</th>
                <th className="py-2.5 px-4 font-semibold">Action</th>
                <th className="py-2.5 px-4 font-semibold">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{log.actorEmail}</td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {log.action}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{log.summary}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No audit events recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
