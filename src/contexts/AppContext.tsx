import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  deleteUser,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { toast } from 'sonner';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  configureAuthPersistence,
  handleFirestoreError,
  OperationType,
  timestampToIso,
  makeSafeDocId,
} from '../lib/firebase';
import { DEMO_ASSESSMENTS, DEMO_PATIENTS } from '../data/knowledgeBase';
import type {
  AssessmentDraft,
  AssessmentRecord,
  AuditLogRecord,
  LanguageCode,
  NavModuleId,
  NotificationItem,
  PatientRecord,
  UserProfile,
  UserRole,
} from '../types/app';

export const EMPTY_ASSESSMENT_DRAFT: AssessmentDraft = {
  patientCode: '',
  patientName: '',
  age: 38,
  gender: 'Male',
  occupation: 'Agricultural Worker / Farmer',
  experienceYears: 8,
  district: '',
  state: 'Karnataka',
  medicalHistory: '',
  priorExposureHistory: '',
  pesticideName: '',
  activeIngredient: '',
  pesticideCategory: 'Organophosphates',
  exposureDurationHours: 3,
  exposureFrequency: 'Occasional',
  hoursSinceExposure: 4,
  exposureRoutes: ['Skin contact'],
  ppeUsed: [],
  exposureEnvironment: 'Open field',
  accidentalSpill: false,
  accidentalDetails: '',
  symptoms: [],
  otherSymptoms: '',
  symptomOnsetHours: 2,
  symptomDurationHours: 3,
  symptomSeverity: 'Mild',
  clinical: {},
};

interface AppContextValue {
  // Auth & Role
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isDemoMode: boolean;
  effectiveRole: UserRole;
  isAdmin: boolean;
  isVerifiedDoctor: boolean;
  isResearcher: boolean;

  // Navigation & View
  viewMode: 'landing' | 'auth' | 'app';
  setViewMode: (v: 'landing' | 'auth' | 'app') => void;
  activeModule: NavModuleId;
  setActiveModule: (m: NavModuleId) => void;
  selectedAssessment: AssessmentRecord | null;
  setSelectedAssessment: (a: AssessmentRecord | null) => void;

  // Draft & Prefill (from Label Scanner or Patient)
  draft: AssessmentDraft;
  setDraft: React.Dispatch<React.SetStateAction<AssessmentDraft>>;
  resetDraft: () => void;

  // Data Collections
  patients: PatientRecord[];
  assessments: AssessmentRecord[];
  notifications: NotificationItem[];
  auditLogs: AuditLogRecord[];
  dataLoading: boolean;
  refreshData: () => Promise<void>;
  refreshProfile: () => Promise<void>;

  // Auth Actions
  loginWithGoogle: (rememberMe?: boolean) => Promise<void>;
  loginWithEmail: (email: string, pass: string, rememberMe: boolean) => Promise<void>;
  registerWithEmail: (params: {
    name: string;
    email: string;
    password: string;
    requestedRole?: UserRole;
    district: string;
    state: string;
    organization?: string;
    licenseNumber?: string;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  enterDemoMode: (role?: UserRole) => void;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<void>;

  // Data Mutations
  savePatient: (patient: Omit<PatientRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<PatientRecord>;
  updatePatient: (id: string, patch: Partial<PatientRecord>) => Promise<void>;
  removePatient: (id: string) => Promise<void>;
  saveAssessment: (record: Omit<AssessmentRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<AssessmentRecord>;
  updateAssessmentNotes: (id: string, doctorNotes: string, status: 'completed' | 'reviewed' | 'archived') => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  logAuditEvent: (action: string, resourceType: string, summary: string, resourceId?: string) => Promise<void>;
  getAuthToken: () => Promise<string | null>;

  // Theme, Language & Accessibility
  darkMode: boolean;
  toggleDarkMode: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  simpleMode: boolean;
  setSimpleMode: (v: boolean) => void;
  isOnline: boolean;
  bookmarkedArticles: string[];
  toggleBookmarkArticle: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DRAFT_STORAGE_KEY = 'agroshield_assessment_draft_v1';
const BOOKMARK_STORAGE_KEY = 'agroshield_bookmarks_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoRole, setDemoRole] = useState<UserRole>('researcher');

  const [viewMode, setViewMode] = useState<'landing' | 'auth' | 'app'>('landing');
  const [activeModule, setActiveModule] = useState<NavModuleId>('overview');
  const [selectedAssessment, setSelectedAssessment] = useState<AssessmentRecord | null>(null);

  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [draft, setDraft] = useState<AssessmentDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) return { ...EMPTY_ASSESSMENT_DRAFT, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return EMPTY_ASSESSMENT_DRAFT;
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('agroshield_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('agroshield_lang') as LanguageCode | null;
      return saved && ['en', 'kn', 'ml', 'hi', 'ta', 'te'].includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });
  const [largeText, setLargeText] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [simpleMode, setSimpleMode] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [bookmarkedArticles, setBookmarkedArticles] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Sync theme & accessibility classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    root.classList.toggle('a11y-large-text', largeText);
    root.classList.toggle('a11y-high-contrast', highContrast);
    try {
      localStorage.setItem('agroshield_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode, largeText, highContrast]);

  // Auto-save assessment draft offline
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } catch {
        // ignore
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draft]);

  // Monitor online/offline state
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      toast.success('Connection restored. Assessment sync is active.');
    };
    const onOffline = () => {
      setIsOnline(false);
      toast.warning('You are offline. Educational guides and local assessment drafts remain available.');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const effectiveRole: UserRole = isDemoMode ? demoRole : profile?.role || 'farmer';
  const isAdmin =
    !isDemoMode &&
    Boolean(
      firebaseUser?.emailVerified &&
        (profile?.role === 'admin' || firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL)
    );
  const isVerifiedDoctor =
    (isDemoMode && demoRole === 'doctor') ||
    (profile?.role === 'doctor' && profile?.verificationStatus === 'verified') ||
    isAdmin;
  const isResearcher =
    (isDemoMode && (demoRole === 'researcher' || demoRole === 'admin')) ||
    (profile?.role === 'researcher' && profile?.verificationStatus === 'verified') ||
    isAdmin;

  const ensureUserProfile = useCallback(async (user: User): Promise<UserProfile> => {
    // Unverified accounts must not create or query a Firestore user profile prematurely.
    // Once email is verified, first sign-in initializes an ordinary farmer profile (Option 1).
    if (!user.emailVerified) {
      return {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Agricultural User').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        role: 'farmer',
        verificationStatus: 'none',
        district: '',
        state: 'Karnataka',
        phone: '',
        preferredLanguage: 'en',
        organization: '',
        licenseNumber: '',
        photoURL: (user.photoURL || '').slice(0, 500),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data();
        return {
          uid: d.uid,
          displayName: d.displayName || user.displayName || 'AgroShield User',
          email: d.email || user.email || '',
          role: d.role as UserRole,
          verificationStatus: d.verificationStatus,
          district: d.district || '',
          state: d.state || '',
          phone: d.phone || '',
          preferredLanguage: (d.preferredLanguage as LanguageCode) || 'en',
          organization: d.organization || '',
          licenseNumber: d.licenseNumber || '',
          photoURL: d.photoURL || user.photoURL || '',
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
      }

      // First-time verified user profile creation (bootstrapped admin email gets admin; all others start as farmer)
      const isBootstrapAdmin = user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL;
      const newProfilePayload = {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Agricultural User').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        role: isBootstrapAdmin ? 'admin' : 'farmer',
        verificationStatus: isBootstrapAdmin ? 'verified' : 'none',
        district: '',
        state: 'Karnataka',
        phone: '',
        preferredLanguage: 'en',
        organization: '',
        licenseNumber: '',
        photoURL: (user.photoURL || '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, newProfilePayload);
      return {
        ...newProfilePayload,
        role: newProfilePayload.role as UserRole,
        verificationStatus: newProfilePayload.verificationStatus as UserProfile['verificationStatus'],
        preferredLanguage: 'en',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isDemoMode) return;
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.emailVerified) return;
    const prof = await ensureUserProfile(currentUser);
    setProfile(prof);
  }, [isDemoMode, ensureUserProfile]);

  const refreshData = useCallback(async () => {
    if (isDemoMode) {
      setPatients(DEMO_PATIENTS);
      setAssessments(DEMO_ASSESSMENTS);
      setNotifications([
        {
          id: 'demo_n1',
          userId: 'demo_user',
          title: 'High-Risk Screening Alert (Demo)',
          category: 'high_risk_alert',
          message: 'Assessment DEMO-2026-0841 was flagged for urgent clinical follow-up.',
          read: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'demo_n2',
          userId: 'demo_user',
          title: 'Educational Demo Mode Active',
          category: 'system',
          message: 'Records shown are clearly labeled demonstration entries. Sign in to store real records in Firestore.',
          read: true,
          createdAt: new Date().toISOString(),
        },
      ]);
      return;
    }

    const currentUser = auth.currentUser;
    const uid = currentUser?.uid;
    if (!uid || !profile || !currentUser.emailVerified) return;

    setDataLoading(true);
    const isAuthorizedAdmin =
      currentUser.emailVerified &&
      (profile.role === 'admin' || currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL);
    const privilegedRead =
      isAuthorizedAdmin ||
      (profile.role === 'doctor' && profile.verificationStatus === 'verified');

    try {
      // Patients query (strictly scoped for farmers; broader for verified doctors & admins)
      const patQ = privilegedRead
        ? query(collection(db, 'patients'), orderBy('createdAt', 'desc'), limit(50))
        : query(collection(db, 'patients'), where('ownerId', '==', uid), limit(50));
      const patSnap = await getDocs(patQ);
      const loadedPatients: PatientRecord[] = patSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          ownerId: x.ownerId,
          patientCode: x.patientCode,
          name: x.name,
          age: x.age,
          gender: x.gender,
          occupation: x.occupation,
          experienceYears: x.experienceYears,
          district: x.district,
          state: x.state,
          medicalHistory: x.medicalHistory,
          priorExposureHistory: x.priorExposureHistory,
          consentGiven: x.consentGiven,
          clinicalNotes: x.clinicalNotes,
          followUpDate: x.followUpDate,
          lastRiskLevel: x.lastRiskLevel || 'None',
          createdAt: timestampToIso(x.createdAt),
          updatedAt: timestampToIso(x.updatedAt),
        };
      });
      loadedPatients.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setPatients(loadedPatients);
    } catch (err) {
      console.error('Failed loading patients:', err);
    }

    try {
      const asQ = privilegedRead
        ? query(collection(db, 'assessments'), orderBy('createdAt', 'desc'), limit(50))
        : query(collection(db, 'assessments'), where('ownerId', '==', uid), limit(50));
      const asSnap = await getDocs(asQ);
      const loadedAssessments: AssessmentRecord[] = asSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          ownerId: x.ownerId,
          patientId: x.patientId,
          patientCode: x.patientCode,
          patientName: x.patientName,
          assessmentRef: x.assessmentRef,
          age: x.age,
          gender: x.gender,
          district: x.district,
          state: x.state,
          pesticideName: x.pesticideName,
          activeIngredient: x.activeIngredient,
          pesticideCategory: x.pesticideCategory,
          exposureDurationHours: x.exposureDurationHours,
          exposureFrequency: x.exposureFrequency,
          exposureRoutes: x.exposureRoutes || [],
          ppeUsed: x.ppeUsed || [],
          symptoms: x.symptoms || [],
          symptomSeverity: x.symptomSeverity,
          predictedRisk: x.predictedRisk,
          highRiskProbability: x.highRiskProbability,
          moderateRiskProbability: x.moderateRiskProbability,
          lowRiskProbability: x.lowRiskProbability,
          modelName: x.modelName,
          modelVersion: x.modelVersion,
          emergencyTriggered: Boolean(x.emergencyTriggered),
          isSyntheticModel: Boolean(x.isSyntheticModel),
          isDemo: Boolean(x.isDemo),
          status: x.status,
          doctorNotes: x.doctorNotes,
          payloadSummary: x.payloadSummary,
          createdAt: timestampToIso(x.createdAt),
          updatedAt: timestampToIso(x.updatedAt),
        };
      });
      loadedAssessments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setAssessments(loadedAssessments);
    } catch (err) {
      console.error('Failed loading assessments:', err);
    }

    try {
      const notifQ = query(
        collection(db, 'notifications'),
        where('userId', '==', uid),
        limit(30)
      );
      const notifSnap = await getDocs(notifQ);
      const loadedNotifs: NotificationItem[] = notifSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          userId: x.userId,
          title: x.title,
          category: x.category,
          message: x.message,
          read: Boolean(x.read),
          createdAt: timestampToIso(x.createdAt),
        };
      });
      loadedNotifs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setNotifications(loadedNotifs);
    } catch (err) {
      console.error('Failed loading notifications:', err);
    }

    if (isAuthorizedAdmin) {
      try {
        const auditQ = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(40));
        const auditSnap = await getDocs(auditQ);
        setAuditLogs(
          auditSnap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              actorId: x.actorId,
              actorEmail: x.actorEmail,
              action: x.action,
              resourceType: x.resourceType,
              resourceId: x.resourceId,
              summary: x.summary,
              createdAt: timestampToIso(x.createdAt),
            };
          })
        );
      } catch (err) {
        console.error('Failed loading audit logs:', err);
      }
    }

    setDataLoading(false);
  }, [isDemoMode, profile]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
        try {
          const prof = await ensureUserProfile(user);
          setProfile((prev) =>
            !user.emailVerified && prev && prev.uid === user.uid ? prev : prof
          );
          if (prof.preferredLanguage) setLanguageState(prof.preferredLanguage);
        } catch (err) {
          console.error('Profile init failed:', err);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureUserProfile]);

  useEffect(() => {
    if (authReady && (profile || isDemoMode)) {
      refreshData();
    }
  }, [authReady, profile, isDemoMode, refreshData]);

  const logAuditEvent = useCallback(
    async (action: string, resourceType: string, summary: string, resourceId?: string) => {
      const user = auth.currentUser;
      if (isDemoMode || !user || !user.emailVerified) return;
      const logId = makeSafeDocId('audit');
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          actorId: user.uid,
          actorEmail: (user.email || 'unknown@agroshield.ai').slice(0, 200),
          action: action.slice(0, 80),
          resourceType: resourceType.slice(0, 60),
          ...(resourceId ? { resourceId: resourceId.slice(0, 128) } : {}),
          summary: summary.slice(0, 400),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit write
      }
    },
    [isDemoMode]
  );

  const loginWithGoogle = async (rememberMe = true) => {
    await configureAuthPersistence(rememberMe);
    const cred = await signInWithPopup(auth, googleProvider);
    const prof = await ensureUserProfile(cred.user);
    setProfile(prof);
    setIsDemoMode(false);
    setViewMode('app');
    toast.success(`Welcome back, ${prof.displayName}`);
  };

  const loginWithEmail = async (email: string, pass: string, rememberMe: boolean) => {
    await configureAuthPersistence(rememberMe);
    const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
    const prof = await ensureUserProfile(cred.user);
    setProfile(prof);
    setIsDemoMode(false);
    setViewMode('app');
    if (!cred.user.emailVerified) {
      toast.warning('Please verify your email address to enable cloud database writes.');
    } else {
      toast.success(`Signed in as ${prof.displayName}`);
    }
  };

  const registerWithEmail = async (params: {
    name: string;
    email: string;
    password: string;
    requestedRole?: UserRole;
    district: string;
    state: string;
    organization?: string;
    licenseNumber?: string;
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    await updateProfile(cred.user, { displayName: params.name.trim() });
    await sendEmailVerification(cred.user);
    // Option 1: New unverified accounts do not write to Firestore or receive elevated roles.
    // After email verification, the account initializes as a farmer and may request Doctor/Researcher verification in Settings.
    setProfile({
      uid: cred.user.uid,
      displayName: params.name.trim(),
      email: params.email.trim(),
      role: 'farmer',
      verificationStatus: 'none',
      district: params.district,
      state: params.state,
      organization: params.organization,
      licenseNumber: params.licenseNumber,
      preferredLanguage: language,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setIsDemoMode(false);
    setViewMode('app');
    toast.success('Account created! Verification email sent — verify your email to activate your profile.');
  };

  const requestPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
    toast.success('Password reset link sent to your email address.');
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    toast.success('Verification email resent. Check your inbox.');
  };

  const logout = async () => {
    if (!isDemoMode) {
      await signOut(auth);
    }
    setIsDemoMode(false);
    setProfile(null);
    setPatients([]);
    setAssessments([]);
    setNotifications([]);
    setViewMode('landing');
    toast.success('Signed out safely.');
  };

  const deleteAccount = async () => {
    if (isDemoMode || !auth.currentUser) return;
    const uid = auth.currentUser.uid;
    try {
      await deleteDoc(doc(db, 'users', uid));
      await deleteUser(auth.currentUser);
      setProfile(null);
      setViewMode('landing');
      toast.success('Your account profile has been permanently deleted.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Re-authentication may be required before account deletion.';
      toast.error(msg);
      throw err;
    }
  };

  const enterDemoMode = (role: UserRole = 'researcher') => {
    setIsDemoMode(true);
    setDemoRole(role);
    setViewMode('app');
    setActiveModule('overview');
    toast.info('Entered Educational Demo Mode (clearly labeled local demonstration records).');
  };

  const updateUserProfile = async (patch: Partial<UserProfile>) => {
    if (isDemoMode) {
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      toast.success('Demo profile preferences updated locally.');
      return;
    }
    const uid = auth.currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) {
      toast.error('Please verify your email before saving profile changes.');
      return;
    }
    const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
    const safeFields: (keyof UserProfile)[] = [
      'displayName',
      'district',
      'state',
      'phone',
      'preferredLanguage',
      'organization',
      'licenseNumber',
      'photoURL',
    ];
    for (const k of safeFields) {
      if (patch[k] !== undefined) allowed[k] = patch[k];
    }
    try {
      await updateDoc(doc(db, 'users', uid), allowed);
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      toast.success('Profile updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const savePatient = async (
    patient: Omit<PatientRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<PatientRecord> => {
    const id = makeSafeDocId('pat');
    const nowIso = new Date().toISOString();

    if (isDemoMode) {
      const localRec: PatientRecord = {
        ...patient,
        id,
        ownerId: 'demo_user',
        createdAt: nowIso,
        updatedAt: nowIso,
        isDemo: true,
      };
      setPatients((prev) => [localRec, ...prev]);
      toast.success('Demo worker record added locally.');
      return localRec;
    }

    const uid = auth.currentUser?.uid;
    if (!uid || !auth.currentUser?.emailVerified) {
      throw new Error('Verified sign-in required to save patient records.');
    }

    const payload = {
      ownerId: uid,
      patientCode: patient.patientCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `PAT-${Date.now().toString().slice(-6)}`,
      name: patient.name.trim().slice(0, 120),
      age: Math.max(1, Math.min(120, Number(patient.age))),
      gender: patient.gender,
      occupation: patient.occupation.trim().slice(0, 100),
      experienceYears: Math.max(0, Math.min(90, Number(patient.experienceYears ?? 0))),
      district: patient.district.trim().slice(0, 100),
      state: patient.state.trim().slice(0, 100),
      medicalHistory: (patient.medicalHistory || '').slice(0, 1000),
      priorExposureHistory: (patient.priorExposureHistory || '').slice(0, 1000),
      consentGiven: Boolean(patient.consentGiven),
      clinicalNotes: (patient.clinicalNotes || '').slice(0, 2000),
      followUpDate: (patient.followUpDate || '').slice(0, 40),
      lastRiskLevel: patient.lastRiskLevel || 'None',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'patients', id), payload);
      const saved: PatientRecord = {
        ...payload,
        id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setPatients((prev) => [saved, ...prev]);
      await logAuditEvent('CREATE_PATIENT', 'patients', `Registered worker ${payload.patientCode}`, id);
      toast.success(`Worker ${payload.patientCode} registered securely.`);
      return saved;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `patients/${id}`);
    }
  };

  const updatePatient = async (id: string, patch: Partial<PatientRecord>) => {
    if (isDemoMode) {
      setPatients((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p))
      );
      toast.success('Demo worker record updated.');
      return;
    }
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    const allowed: (keyof PatientRecord)[] = [
      'name',
      'age',
      'gender',
      'occupation',
      'experienceYears',
      'district',
      'state',
      'medicalHistory',
      'priorExposureHistory',
      'consentGiven',
      'clinicalNotes',
      'followUpDate',
      'lastRiskLevel',
    ];
    for (const key of allowed) {
      if (patch[key] !== undefined) cleanPatch[key] = patch[key];
    }
    try {
      await updateDoc(doc(db, 'patients', id), cleanPatch);
      setPatients((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p))
      );
      await logAuditEvent('UPDATE_PATIENT', 'patients', `Updated patient record ${id}`, id);
      toast.success('Patient record updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `patients/${id}`);
    }
  };

  const removePatient = async (id: string) => {
    if (isDemoMode) {
      setPatients((prev) => prev.filter((p) => p.id !== id));
      toast.success('Demo worker record deleted.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'patients', id));
      setPatients((prev) => prev.filter((p) => p.id !== id));
      await logAuditEvent('DELETE_PATIENT', 'patients', `Deleted patient record ${id}`, id);
      toast.success('Patient record removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `patients/${id}`);
    }
  };

  const saveAssessment = async (
    record: Omit<AssessmentRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<AssessmentRecord> => {
    const id = makeSafeDocId('asmt');
    const nowIso = new Date().toISOString();

    if (isDemoMode || !auth.currentUser || !auth.currentUser.emailVerified) {
      const localRec: AssessmentRecord = {
        ...record,
        id,
        ownerId: auth.currentUser?.uid || 'demo_user',
        createdAt: nowIso,
        updatedAt: nowIso,
        isDemo: isDemoMode,
      };
      setAssessments((prev) => [localRec, ...prev]);
      if (record.predictedRisk === 'High' || record.emergencyTriggered) {
        setNotifications((prev) => [
          {
            id: makeSafeDocId('notif'),
            userId: 'demo_user',
            title: 'High-Risk Assessment Alert',
            category: 'high_risk_alert',
            message: `Screening ${record.assessmentRef} completed with elevated risk. Review recommended guidance.`,
            read: false,
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }
      return localRec;
    }

    const uid = auth.currentUser.uid;
    const payload: Record<string, unknown> = {
      ownerId: uid,
      patientId: (record.patientId || '').slice(0, 128),
      patientCode: (record.patientCode || '').slice(0, 40),
      patientName: (record.patientName || '').slice(0, 120),
      assessmentRef: record.assessmentRef.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
      age: record.age ?? 35,
      gender: (record.gender || 'Prefer not to say').slice(0, 40),
      district: (record.district || '').slice(0, 100),
      state: (record.state || '').slice(0, 100),
      pesticideName: (record.pesticideName || '').slice(0, 120),
      activeIngredient: (record.activeIngredient || '').slice(0, 120),
      pesticideCategory: record.pesticideCategory.slice(0, 60),
      exposureDurationHours: record.exposureDurationHours ?? 0,
      exposureFrequency: (record.exposureFrequency || 'Occasional').slice(0, 40),
      exposureRoutes: (record.exposureRoutes || []).slice(0, 10),
      ppeUsed: (record.ppeUsed || []).slice(0, 10),
      symptoms: (record.symptoms || []).slice(0, 25),
      symptomSeverity: record.symptomSeverity || 'Mild',
      predictedRisk: record.predictedRisk,
      highRiskProbability: record.highRiskProbability ?? 0,
      moderateRiskProbability: record.moderateRiskProbability ?? 0,
      lowRiskProbability: record.lowRiskProbability ?? 0,
      modelName: record.modelName.slice(0, 80),
      modelVersion: record.modelVersion.slice(0, 40),
      emergencyTriggered: Boolean(record.emergencyTriggered),
      isSyntheticModel: Boolean(record.isSyntheticModel),
      isDemo: false,
      status: 'completed',
      doctorNotes: (record.doctorNotes || '').slice(0, 2000),
      payloadSummary: record.payloadSummary || {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'assessments', id), payload);
      const saved: AssessmentRecord = {
        ...record,
        id,
        ownerId: uid,
        status: 'completed',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setAssessments((prev) => [saved, ...prev]);

      // Create privacy-preserving in-app notification (never expose sensitive symptoms/names)
      const notifId = makeSafeDocId('notif');
      await setDoc(doc(db, 'notifications', notifId), {
        userId: uid,
        title:
          record.predictedRisk === 'High' || record.emergencyTriggered
            ? 'Urgent Risk Screening Completed'
            : 'Assessment Saved Successfully',
        category:
          record.predictedRisk === 'High' || record.emergencyTriggered
            ? 'high_risk_alert'
            : 'assessment',
        message: `Reference ${record.assessmentRef} has been recorded. Open Assessment Results for full details.`,
        read: false,
        createdAt: serverTimestamp(),
      });
      setNotifications((prev) => [
        {
          id: notifId,
          userId: uid,
          title:
            record.predictedRisk === 'High' || record.emergencyTriggered
              ? 'Urgent Risk Screening Completed'
              : 'Assessment Saved Successfully',
          category:
            record.predictedRisk === 'High' || record.emergencyTriggered
              ? 'high_risk_alert'
              : 'assessment',
          message: `Reference ${record.assessmentRef} has been recorded. Open Assessment Results for full details.`,
          read: false,
          createdAt: nowIso,
        },
        ...prev,
      ]);

      await logAuditEvent(
        'CREATE_ASSESSMENT',
        'assessments',
        `Completed screening ${record.assessmentRef} (${record.predictedRisk} Risk)`,
        id
      );
      return saved;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `assessments/${id}`);
    }
  };

  const updateAssessmentNotes = async (
    id: string,
    doctorNotes: string,
    status: 'completed' | 'reviewed' | 'archived'
  ) => {
    if (isDemoMode) {
      setAssessments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, doctorNotes, status, updatedAt: new Date().toISOString() } : a))
      );
      setSelectedAssessment((prev) => (prev && prev.id === id ? { ...prev, doctorNotes, status } : prev));
      toast.success('Clinical notes updated locally.');
      return;
    }
    try {
      await updateDoc(doc(db, 'assessments', id), {
        doctorNotes: doctorNotes.slice(0, 2000),
        status,
        updatedAt: serverTimestamp(),
      });
      setAssessments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, doctorNotes, status, updatedAt: new Date().toISOString() } : a))
      );
      setSelectedAssessment((prev) => (prev && prev.id === id ? { ...prev, doctorNotes, status } : prev));
      await logAuditEvent('REVIEW_ASSESSMENT', 'assessments', `Updated assessment ${id} status to ${status}`, id);
      toast.success('Clinical review saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `assessments/${id}`);
    }
  };

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (isDemoMode || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch {
      // non-fatal
    }
  };

  const getAuthToken = async (): Promise<string | null> => {
    if (auth.currentUser) {
      return auth.currentUser.getIdToken();
    }
    return null;
  };

  const resetDraft = () => {
    setDraft(EMPTY_ASSESSMENT_DRAFT);
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('agroshield_lang', lang);
    } catch {
      // ignore
    }
  };

  const toggleBookmarkArticle = (id: string) => {
    setBookmarkedArticles((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        isDemoMode,
        effectiveRole,
        isAdmin,
        isVerifiedDoctor,
        isResearcher,
        viewMode,
        setViewMode,
        activeModule,
        setActiveModule,
        selectedAssessment,
        setSelectedAssessment,
        draft,
        setDraft,
        resetDraft,
        patients,
        assessments,
        notifications,
        auditLogs,
        dataLoading,
        refreshData,
        refreshProfile,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        requestPasswordReset,
        resendVerificationEmail,
        logout,
        deleteAccount,
        enterDemoMode,
        updateUserProfile,
        savePatient,
        updatePatient,
        removePatient,
        saveAssessment,
        updateAssessmentNotes,
        markNotificationRead,
        logAuditEvent,
        getAuthToken,
        darkMode,
        toggleDarkMode: () => setDarkMode((d) => !d),
        language,
        setLanguage,
        largeText,
        setLargeText,
        highContrast,
        setHighContrast,
        simpleMode,
        setSimpleMode,
        isOnline,
        bookmarkedArticles,
        toggleBookmarkArticle,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
