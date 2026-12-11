/**
 * AgroShield AI — Executable Firestore Security Rules Test Suite
 *
 * Runs strictly against an isolated local Firestore Emulator (127.0.0.1:8080)
 * using the synthetic offline project ID `demo-agroshield-rules-test`.
 * Never connects to production Firebase or reads firebase-applet-config.json.
 *
 * Run with Java 21+ installed:
 *   bun run test:rules
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

const TEST_PROJECT_ID = 'demo-agroshield-rules-test';
const EMULATOR_HOST = '127.0.0.1';
const EMULATOR_PORT = 8080;

// Exact bootstrap admin claim defined in firestore.rules (never printed in test titles/output).
const BOOTSTRAP_ADMIN_EMAIL = 'nishalm12f@gmail.com';

const ACTORS = {
  unverified: { uid: 'user_unverified', email: 'unverified@example.test', email_verified: false },
  bootstrapUnverified: {
    uid: 'user_bootstrap_unverified',
    email: BOOTSTRAP_ADMIN_EMAIL,
    email_verified: false,
  },
  bootstrapAdmin: {
    uid: 'user_bootstrap_admin',
    email: BOOTSTRAP_ADMIN_EMAIL,
    email_verified: true,
  },
  admin: { uid: 'user_admin_1', email: 'admin1@example.test', email_verified: true },
  adminTwo: { uid: 'user_admin_2', email: 'admin2@example.test', email_verified: true },
  forgedAdmin: { uid: 'user_forged_admin', email: 'forgedadmin@example.test', email_verified: true },
  farmerOne: { uid: 'user_farmer_1', email: 'farmer1@example.test', email_verified: true },
  farmerTwo: { uid: 'user_farmer_2', email: 'farmer2@example.test', email_verified: true },
  farmerRejected: {
    uid: 'user_farmer_rejected',
    email: 'farmerrejected@example.test',
    email_verified: true,
  },
  newUser: { uid: 'user_new_1', email: 'newuser@example.test', email_verified: true },
  doctorPending: { uid: 'user_doc_pending', email: 'docpending@example.test', email_verified: true },
  doctorVerified: {
    uid: 'user_doc_verified',
    email: 'docverified@example.test',
    email_verified: true,
  },
  researcherPending: {
    uid: 'user_res_pending',
    email: 'respending@example.test',
    email_verified: true,
  },
  researcherLegacy: {
    uid: 'user_res_legacy',
    email: 'reslegacy@example.test',
    email_verified: true,
  },
  researcherVerified: {
    uid: 'user_res_verified',
    email: 'resverified@example.test',
    email_verified: true,
  },
} as const;

interface ActorSpec {
  readonly uid: string;
  readonly email: string;
  readonly email_verified: boolean;
}

let testEnv: RulesTestEnvironment;

function dbOf(ctx: RulesTestContext): Firestore {
  return ctx.firestore() as unknown as Firestore;
}

function authedDb(actor: ActorSpec): Firestore {
  return dbOf(
    testEnv.authenticatedContext(actor.uid, {
      email: actor.email,
      email_verified: actor.email_verified,
    })
  );
}

function unauthedDb(): Firestore {
  return dbOf(testEnv.unauthenticatedContext());
}

function makeSeedTimestamp() {
  return Timestamp.fromMillis(1_735_689_600_000);
}

function makeUserProfileData(
  actor: ActorSpec,
  role: 'farmer' | 'researcher_pending' | 'researcher' | 'doctor_pending' | 'doctor' | 'admin',
  verificationStatus: 'none' | 'pending' | 'verified' | 'rejected',
  useServerTime = false
) {
  const ts = useServerTime ? serverTimestamp() : makeSeedTimestamp();
  return {
    uid: actor.uid,
    displayName: `Test ${actor.uid}`,
    email: actor.email,
    role,
    verificationStatus,
    preferredLanguage: 'en',
    district: 'Mandya',
    state: 'Karnataka',
    createdAt: ts,
    updatedAt: ts,
  };
}

function makePatientData(ownerId: string, patientCode: string, useServerTime = false) {
  const ts = useServerTime ? serverTimestamp() : makeSeedTimestamp();
  return {
    ownerId,
    patientCode,
    name: `Worker ${patientCode}`,
    age: 38,
    gender: 'Male',
    occupation: 'Agricultural Worker',
    district: 'Mandya',
    state: 'Karnataka',
    consentGiven: true,
    createdAt: ts,
    updatedAt: ts,
  };
}

function makeAssessmentData(
  ownerId: string,
  assessmentRef: string,
  status: 'completed' | 'reviewed' | 'archived' = 'completed',
  useServerTime = false
) {
  const ts = useServerTime ? serverTimestamp() : makeSeedTimestamp();
  return {
    ownerId,
    patientCode: 'PAT-001',
    patientName: 'Synthetic Worker',
    assessmentRef,
    pesticideCategory: 'Organophosphates',
    predictedRisk: 'Moderate',
    modelName: 'Random Forest Classifier',
    modelVersion: 'v1.0.0',
    emergencyTriggered: false,
    status,
    createdAt: ts,
    updatedAt: ts,
  };
}

function makeDatasetData(ownerId: string, useServerTime = false) {
  return {
    ownerId,
    name: 'De-identified Cohort A',
    rowCount: 1200,
    featureCount: 18,
    isSynthetic: true,
    version: '1.0.0',
    notes: 'Synthetic test dataset',
    createdAt: useServerTime ? serverTimestamp() : makeSeedTimestamp(),
  };
}

function makeModelVersionData(ownerId: string, useServerTime = false) {
  return {
    ownerId,
    modelName: 'RF-Toxicology',
    algorithm: 'RandomForest',
    version: '1.0.0',
    accuracy: 0.91,
    highRiskSensitivity: 0.94,
    f1Macro: 0.9,
    isActive: false,
    isSynthetic: true,
    createdAt: useServerTime ? serverTimestamp() : makeSeedTimestamp(),
  };
}

function makeAuditLogData(
  actorId: string,
  actorEmail: string,
  action: string,
  resourceType = 'patients',
  useServerTime = true
) {
  return {
    actorId,
    actorEmail,
    action,
    resourceType,
    resourceId: 'res_001',
    summary: `Synthetic audit event: ${action}`,
    createdAt: useServerTime ? serverTimestamp() : makeSeedTimestamp(),
  };
}

async function seedBaselineFixtures() {
  const seedTs = makeSeedTimestamp();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = dbOf(ctx);

    // Admin registry records (source of truth for non-bootstrap admins)
    await setDoc(doc(db, 'admins', ACTORS.admin.uid), {
      uid: ACTORS.admin.uid,
      email: ACTORS.admin.email,
      grantedBy: 'system_seed',
      createdAt: seedTs,
    });
    await setDoc(doc(db, 'admins', ACTORS.adminTwo.uid), {
      uid: ACTORS.adminTwo.uid,
      email: ACTORS.adminTwo.email,
      grantedBy: 'system_seed',
      createdAt: seedTs,
    });

    // User profiles covering every role and verification state
    await setDoc(doc(db, 'users', ACTORS.unverified.uid), makeUserProfileData(ACTORS.unverified, 'farmer', 'none'));
    await setDoc(doc(db, 'users', ACTORS.admin.uid), makeUserProfileData(ACTORS.admin, 'admin', 'verified'));
    await setDoc(doc(db, 'users', ACTORS.adminTwo.uid), makeUserProfileData(ACTORS.adminTwo, 'admin', 'verified'));
    // User whose profile claims role='admin' WITHOUT an /admins/{uid} record
    await setDoc(doc(db, 'users', ACTORS.forgedAdmin.uid), makeUserProfileData(ACTORS.forgedAdmin, 'admin', 'verified'));
    await setDoc(doc(db, 'users', ACTORS.farmerOne.uid), makeUserProfileData(ACTORS.farmerOne, 'farmer', 'none'));
    await setDoc(doc(db, 'users', ACTORS.farmerTwo.uid), makeUserProfileData(ACTORS.farmerTwo, 'farmer', 'none'));
    await setDoc(
      doc(db, 'users', ACTORS.farmerRejected.uid),
      makeUserProfileData(ACTORS.farmerRejected, 'farmer', 'rejected')
    );
    await setDoc(
      doc(db, 'users', ACTORS.doctorPending.uid),
      makeUserProfileData(ACTORS.doctorPending, 'doctor_pending', 'pending')
    );
    await setDoc(
      doc(db, 'users', ACTORS.doctorVerified.uid),
      makeUserProfileData(ACTORS.doctorVerified, 'doctor', 'verified')
    );
    await setDoc(
      doc(db, 'users', ACTORS.researcherPending.uid),
      makeUserProfileData(ACTORS.researcherPending, 'researcher_pending', 'pending')
    );
    await setDoc(
      doc(db, 'users', ACTORS.researcherLegacy.uid),
      makeUserProfileData(ACTORS.researcherLegacy, 'researcher', 'none')
    );
    await setDoc(
      doc(db, 'users', ACTORS.researcherVerified.uid),
      makeUserProfileData(ACTORS.researcherVerified, 'researcher', 'verified')
    );

    // Patients
    await setDoc(doc(db, 'patients', 'pat_farmer1'), makePatientData(ACTORS.farmerOne.uid, 'PAT-F1'));
    await setDoc(doc(db, 'patients', 'pat_farmer2'), makePatientData(ACTORS.farmerTwo.uid, 'PAT-F2'));
    await setDoc(doc(db, 'patients', 'pat_unverified'), makePatientData(ACTORS.unverified.uid, 'PAT-UNV'));

    // Assessments
    await setDoc(
      doc(db, 'assessments', 'asmt_farmer1'),
      makeAssessmentData(ACTORS.farmerOne.uid, 'AGS-F1-001', 'completed')
    );
    await setDoc(
      doc(db, 'assessments', 'asmt_farmer1_archived'),
      makeAssessmentData(ACTORS.farmerOne.uid, 'AGS-F1-002', 'archived')
    );
    await setDoc(
      doc(db, 'assessments', 'asmt_farmer2'),
      makeAssessmentData(ACTORS.farmerTwo.uid, 'AGS-F2-001', 'completed')
    );
    await setDoc(
      doc(db, 'assessments', 'asmt_res1'),
      makeAssessmentData(ACTORS.researcherVerified.uid, 'AGS-R1-001', 'completed')
    );
    await setDoc(
      doc(db, 'assessments', 'asmt_unverified'),
      makeAssessmentData(ACTORS.unverified.uid, 'AGS-UNV-001', 'completed')
    );

    // Notifications
    await setDoc(doc(db, 'notifications', 'notif_farmer1'), {
      userId: ACTORS.farmerOne.uid,
      title: 'Screening Saved',
      category: 'assessment',
      message: 'Reference AGS-F1-001 recorded.',
      read: false,
      createdAt: seedTs,
    });
    await setDoc(doc(db, 'notifications', 'notif_unverified'), {
      userId: ACTORS.unverified.uid,
      title: 'Unverified Notice',
      category: 'system',
      message: 'Synthetic unverified notification.',
      read: false,
      createdAt: seedTs,
    });

    // Feedback
    await setDoc(doc(db, 'feedback', 'fb_farmer1'), {
      userId: ACTORS.farmerOne.uid,
      name: 'Farmer One',
      email: ACTORS.farmerOne.email,
      category: 'general',
      message: 'Synthetic feedback submission for testing.',
      status: 'open',
      createdAt: seedTs,
    });
    await setDoc(doc(db, 'feedback', 'fb_unverified'), {
      userId: ACTORS.unverified.uid,
      name: 'Unverified User',
      email: ACTORS.unverified.email,
      category: 'general',
      message: 'Synthetic unverified feedback entry.',
      status: 'open',
      createdAt: seedTs,
    });

    // Datasets & Model Versions
    await setDoc(doc(db, 'datasets', 'ds_res1'), makeDatasetData(ACTORS.researcherVerified.uid));
    await setDoc(doc(db, 'datasets', 'ds_unverified'), makeDatasetData(ACTORS.unverified.uid));
    await setDoc(doc(db, 'modelVersions', 'mv_res1'), makeModelVersionData(ACTORS.researcherVerified.uid));
    await setDoc(doc(db, 'modelVersions', 'mv_unverified'), makeModelVersionData(ACTORS.unverified.uid));

    // Audit Logs
    await setDoc(
      doc(db, 'auditLogs', 'audit_existing'),
      makeAuditLogData(ACTORS.admin.uid, ACTORS.admin.email, 'UPDATE_USER_ROLE', 'users', false)
    );

    // Public documents
    await setDoc(doc(db, 'knowledgeArticles', 'kb_ppe_01'), {
      title: 'Safe PPE Handling Guide',
      category: 'Safe Handling',
      summary: 'Essential protective equipment checklist for spraying.',
      content: 'Always wear chemical-resistant gloves, eye protection, and a respirator mask.',
      sourceReference: 'WHO Safety Manual',
      updatedAt: seedTs,
    });
    await setDoc(doc(db, 'test', 'connection'), { ok: true });
  });
}

beforeAll(async () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: {
      host: EMULATOR_HOST,
      port: EMULATOR_PORT,
      rules,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seedBaselineFixtures();
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

// ==================== CATEGORY A: UNVERIFIED & UNAUTHENTICATED ACCESS ====================
describe('A. Unverified and unauthenticated access restrictions', () => {
  it('denies unverified user from reading or creating their own users/{uid} profile', async () => {
    const db = authedDb(ACTORS.unverified);
    await assertFails(getDoc(doc(db, 'users', ACTORS.unverified.uid)));

    const unverifiedNewActor: ActorSpec = {
      uid: 'user_unv_new',
      email: 'unvnew@example.test',
      email_verified: false,
    };
    const unverifiedNew = authedDb(unverifiedNewActor);
    await assertFails(
      setDoc(
        doc(unverifiedNew, 'users', unverifiedNewActor.uid),
        makeUserProfileData(unverifiedNewActor, 'farmer', 'none', true)
      )
    );
  });

  it('denies unverified user from reading own documents or listing private collections', async () => {
    const db = authedDb(ACTORS.unverified);
    const uid = ACTORS.unverified.uid;

    await assertFails(getDoc(doc(db, 'patients', 'pat_unverified')));
    await assertFails(getDocs(query(collection(db, 'patients'), where('ownerId', '==', uid))));

    await assertFails(getDoc(doc(db, 'assessments', 'asmt_unverified')));
    await assertFails(getDocs(query(collection(db, 'assessments'), where('ownerId', '==', uid))));

    await assertFails(getDoc(doc(db, 'notifications', 'notif_unverified')));
    await assertFails(getDocs(query(collection(db, 'notifications'), where('userId', '==', uid))));

    await assertFails(getDoc(doc(db, 'feedback', 'fb_unverified')));
    await assertFails(getDocs(query(collection(db, 'feedback'), where('userId', '==', uid))));

    await assertFails(getDoc(doc(db, 'datasets', 'ds_unverified')));
    await assertFails(getDocs(query(collection(db, 'datasets'), where('ownerId', '==', uid))));

    await assertFails(getDoc(doc(db, 'modelVersions', 'mv_unverified')));
    await assertFails(getDocs(query(collection(db, 'modelVersions'), where('ownerId', '==', uid))));
  });

  it('denies unauthenticated users from reading or listing private collections', async () => {
    const db = unauthedDb();
    await assertFails(getDoc(doc(db, 'users', ACTORS.farmerOne.uid)));
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDoc(doc(db, 'patients', 'pat_farmer1')));
    await assertFails(getDoc(doc(db, 'assessments', 'asmt_farmer1')));
    await assertFails(getDocs(collection(db, 'assessments')));
    await assertFails(getDocs(collection(db, 'auditLogs')));
  });

  it('denies an unverified token carrying the bootstrap admin email from performing admin reads or updates', async () => {
    const db = authedDb(ACTORS.bootstrapUnverified);
    await assertFails(getDocs(collection(db, 'users')));
    await assertFails(getDocs(collection(db, 'auditLogs')));
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.researcherPending.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });
});

// ==================== CATEGORY B: PROFILE CREATION & DELETE/RECREATE ====================
describe('B. User profile creation, prohibited self-assigned roles, and delete/recreate escalation', () => {
  it('allows a verified user to create their own standard farmer (none) profile', async () => {
    const db = authedDb(ACTORS.newUser);
    await assertSucceeds(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'farmer', 'none', true))
    );
  });

  it('allows the verified bootstrap administrator to create their own verified admin profile', async () => {
    const db = authedDb(ACTORS.bootstrapAdmin);
    await assertSucceeds(
      setDoc(
        doc(db, 'users', ACTORS.bootstrapAdmin.uid),
        makeUserProfileData(ACTORS.bootstrapAdmin, 'admin', 'verified', true)
      )
    );
  });

  it('denies self-creation of researcher, researcher_pending, doctor, doctor_pending, or admin profiles', async () => {
    const db = authedDb(ACTORS.newUser);

    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'researcher', 'none', true))
    );
    await assertFails(
      setDoc(
        doc(db, 'users', ACTORS.newUser.uid),
        makeUserProfileData(ACTORS.newUser, 'researcher', 'verified', true)
      )
    );
    await assertFails(
      setDoc(
        doc(db, 'users', ACTORS.newUser.uid),
        makeUserProfileData(ACTORS.newUser, 'researcher_pending', 'pending', true)
      )
    );
    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'doctor', 'verified', true))
    );
    await assertFails(
      setDoc(
        doc(db, 'users', ACTORS.newUser.uid),
        makeUserProfileData(ACTORS.newUser, 'doctor_pending', 'pending', true)
      )
    );
    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'admin', 'verified', true))
    );
  });

  it('denies profile creation with mismatched email, client-forged timestamp, or verified farmer status', async () => {
    const db = authedDb(ACTORS.newUser);

    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), {
        ...makeUserProfileData(ACTORS.newUser, 'farmer', 'none', true),
        email: 'spoofed@example.test',
      })
    );
    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'farmer', 'verified', true))
    );
    await assertFails(
      setDoc(doc(db, 'users', ACTORS.newUser.uid), makeUserProfileData(ACTORS.newUser, 'farmer', 'none', false))
    );
  });

  it('prevents delete-and-recreate privilege escalation to researcher, doctor, or admin', async () => {
    const db = authedDb(ACTORS.farmerOne);
    const ownRef = doc(db, 'users', ACTORS.farmerOne.uid);

    await assertSucceeds(deleteDoc(ownRef));

    await assertFails(setDoc(ownRef, makeUserProfileData(ACTORS.farmerOne, 'researcher', 'none', true)));
    await assertFails(setDoc(ownRef, makeUserProfileData(ACTORS.farmerOne, 'researcher', 'verified', true)));
    await assertFails(setDoc(ownRef, makeUserProfileData(ACTORS.farmerOne, 'doctor', 'verified', true)));
    await assertFails(setDoc(ownRef, makeUserProfileData(ACTORS.farmerOne, 'admin', 'verified', true)));
  });

  it('allows a farmer who deleted their own profile to recreate only a standard farmer (none) profile', async () => {
    const db = authedDb(ACTORS.farmerOne);
    const ownRef = doc(db, 'users', ACTORS.farmerOne.uid);

    await assertSucceeds(deleteDoc(ownRef));
    await assertSucceeds(setDoc(ownRef, makeUserProfileData(ACTORS.farmerOne, 'farmer', 'none', true)));
  });
});

// ==================== CATEGORY C: VERIFICATION APPLICATIONS & FIELD INJECTION ====================
describe('C. Verification applications, pending-state restrictions, and profile field injection', () => {
  it('allows a verified farmer (none) to apply for doctor_pending with organization and licenseNumber', async () => {
    const db = authedDb(ACTORS.farmerOne);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.farmerOne.uid), {
        role: 'doctor_pending',
        verificationStatus: 'pending',
        organization: 'Mandya District Hospital',
        licenseNumber: 'KMC-90812',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows a verified farmer (none or rejected) to apply for researcher_pending with organization', async () => {
    const dbNone = authedDb(ACTORS.farmerOne);
    await assertSucceeds(
      updateDoc(doc(dbNone, 'users', ACTORS.farmerOne.uid), {
        role: 'researcher_pending',
        verificationStatus: 'pending',
        organization: 'Agricultural Toxicology Lab',
        updatedAt: serverTimestamp(),
      })
    );

    const dbRejected = authedDb(ACTORS.farmerRejected);
    await assertSucceeds(
      updateDoc(doc(dbRejected, 'users', ACTORS.farmerRejected.uid), {
        role: 'researcher_pending',
        verificationStatus: 'pending',
        organization: 'Updated Research Institute',
        licenseNumber: 'ORCID-0000-0001',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies pending applicants from resubmitting or switching their pending role/status', async () => {
    const dbResPending = authedDb(ACTORS.researcherPending);
    await assertFails(
      updateDoc(doc(dbResPending, 'users', ACTORS.researcherPending.uid), {
        role: 'doctor_pending',
        verificationStatus: 'pending',
        organization: 'Switched Org',
        updatedAt: serverTimestamp(),
      })
    );

    const dbDocPending = authedDb(ACTORS.doctorPending);
    await assertFails(
      updateDoc(doc(dbDocPending, 'users', ACTORS.doctorPending.uid), {
        role: 'researcher_pending',
        verificationStatus: 'pending',
        organization: 'Switched Lab',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies farmers and pending applicants from self-approving or setting verificationStatus to verified', async () => {
    const dbFarmer = authedDb(ACTORS.farmerOne);
    await assertFails(
      updateDoc(doc(dbFarmer, 'users', ACTORS.farmerOne.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(dbFarmer, 'users', ACTORS.farmerOne.uid), {
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );

    const dbResPending = authedDb(ACTORS.researcherPending);
    await assertFails(
      updateDoc(doc(dbResPending, 'users', ACTORS.researcherPending.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );

    const dbDocPending = authedDb(ACTORS.doctorPending);
    await assertFails(
      updateDoc(doc(dbDocPending, 'users', ACTORS.doctorPending.uid), {
        role: 'doctor',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows verified users to update permitted profile fields without touching role or status', async () => {
    const db = authedDb(ACTORS.farmerOne);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.farmerOne.uid), {
        displayName: 'Updated Farmer Name',
        district: 'Hassan',
        phone: '+919000000001',
        preferredLanguage: 'kn',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies shadow field injection and immutable field tampering on profile updates', async () => {
    const db = authedDb(ACTORS.farmerOne);
    const ref = doc(db, 'users', ACTORS.farmerOne.uid);

    await assertFails(
      updateDoc(ref, {
        displayName: 'Shadow Attempt',
        isVerifiedDoctor: true,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(ref, {
        email: 'changed@example.test',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(ref, {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });
});

// ==================== CATEGORY D: ADMIN GOVERNANCE & ROLE TRANSITIONS ====================
describe('D. Administrator governance, self-modification restrictions, and Admin-role isolation', () => {
  it('allows an authorized Admin to approve doctor_pending -> doctor/verified', async () => {
    const db = authedDb(ACTORS.admin);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.doctorPending.uid), {
        role: 'doctor',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows an authorized Admin to approve researcher_pending -> researcher/verified', async () => {
    const db = authedDb(ACTORS.admin);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.researcherPending.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows an authorized Admin to verify a legacy unverified researcher -> researcher/verified', async () => {
    const db = authedDb(ACTORS.admin);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.researcherLegacy.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows an authorized Admin to reject doctor_pending and researcher_pending -> farmer/rejected', async () => {
    const db = authedDb(ACTORS.admin);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.doctorPending.uid), {
        role: 'farmer',
        verificationStatus: 'rejected',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.researcherPending.uid), {
        role: 'farmer',
        verificationStatus: 'rejected',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows an authorized Admin to revoke verified doctor and researcher accounts -> farmer/none', async () => {
    const db = authedDb(ACTORS.admin);
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.doctorVerified.uid), {
        role: 'farmer',
        verificationStatus: 'none',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(db, 'users', ACTORS.researcherVerified.uid), {
        role: 'farmer',
        verificationStatus: 'none',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies an Admin from directly promoting a farmer to doctor or researcher without a pending application', async () => {
    const db = authedDb(ACTORS.admin);
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.farmerOne.uid), {
        role: 'doctor',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.farmerOne.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies an Admin from assigning admin role through users/{uid} or altering another admin profile role', async () => {
    const db = authedDb(ACTORS.admin);
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.farmerOne.uid), {
        role: 'admin',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.adminTwo.uid), {
        role: 'farmer',
        verificationStatus: 'none',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies an Admin from modifying their own role or verificationStatus', async () => {
    const db = authedDb(ACTORS.admin);
    await assertFails(
      updateDoc(doc(db, 'users', ACTORS.admin.uid), {
        role: 'farmer',
        verificationStatus: 'none',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies a non-admin (including a forged users/{uid}.role=admin without /admins/{uid}) from admin actions', async () => {
    const dbForged = authedDb(ACTORS.forgedAdmin);
    await assertFails(getDocs(collection(dbForged, 'users')));
    await assertFails(
      updateDoc(doc(dbForged, 'users', ACTORS.researcherPending.uid), {
        role: 'researcher',
        verificationStatus: 'verified',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(dbForged, 'admins', ACTORS.forgedAdmin.uid), {
        uid: ACTORS.forgedAdmin.uid,
        email: ACTORS.forgedAdmin.email,
        grantedBy: ACTORS.forgedAdmin.uid,
        createdAt: serverTimestamp(),
      })
    );
  });
});

// ==================== CATEGORY E: VERIFIED RESEARCHER & ASSESSMENT PRIVACY ====================
describe('E. Verified Researcher permissions and assessment privacy', () => {
  it('allows a verified Researcher to read, list, create datasets/modelVersions, and toggle model isActive', async () => {
    const db = authedDb(ACTORS.researcherVerified);

    await assertSucceeds(getDoc(doc(db, 'datasets', 'ds_res1')));
    await assertSucceeds(getDocs(collection(db, 'datasets')));
    await assertSucceeds(setDoc(doc(db, 'datasets', 'ds_new_1'), makeDatasetData(ACTORS.researcherVerified.uid, true)));

    await assertSucceeds(getDoc(doc(db, 'modelVersions', 'mv_res1')));
    await assertSucceeds(getDocs(collection(db, 'modelVersions')));
    await assertSucceeds(
      setDoc(doc(db, 'modelVersions', 'mv_new_1'), makeModelVersionData(ACTORS.researcherVerified.uid, true))
    );
    await assertSucceeds(updateDoc(doc(db, 'modelVersions', 'mv_res1'), { isActive: true }));
  });

  it('enforces researcher write boundaries on datasets and modelVersions', async () => {
    const db = authedDb(ACTORS.researcherVerified);

    // Verified researcher can delete own dataset, but cannot update dataset metadata or delete modelVersions (admin-only).
    await assertFails(updateDoc(doc(db, 'datasets', 'ds_res1'), { notes: 'Unauthorized edit' }));
    await assertFails(deleteDoc(doc(db, 'modelVersions', 'mv_res1')));
    await assertSucceeds(deleteDoc(doc(db, 'datasets', 'ds_res1')));
  });

  it('denies researcher_pending and legacy unverified researchers from accessing or creating research data', async () => {
    for (const actor of [ACTORS.researcherPending, ACTORS.researcherLegacy]) {
      const db = authedDb(actor);
      await assertFails(getDoc(doc(db, 'datasets', 'ds_res1')));
      await assertFails(getDocs(collection(db, 'datasets')));
      await assertFails(setDoc(doc(db, 'datasets', `ds_denied_${actor.uid}`), makeDatasetData(actor.uid, true)));

      await assertFails(getDoc(doc(db, 'modelVersions', 'mv_res1')));
      await assertFails(getDocs(collection(db, 'modelVersions')));
      await assertFails(
        setDoc(doc(db, 'modelVersions', `mv_denied_${actor.uid}`), makeModelVersionData(actor.uid, true))
      );
      await assertFails(updateDoc(doc(db, 'modelVersions', 'mv_res1'), { isActive: true }));
    }
  });

  it('allows a verified Researcher to read and list only their own assessments', async () => {
    const db = authedDb(ACTORS.researcherVerified);
    await assertSucceeds(getDoc(doc(db, 'assessments', 'asmt_res1')));
    await assertSucceeds(
      getDocs(query(collection(db, 'assessments'), where('ownerId', '==', ACTORS.researcherVerified.uid)))
    );
  });

  it('denies a verified Researcher from reading another user assessment or running unfiltered assessment list', async () => {
    const db = authedDb(ACTORS.researcherVerified);
    await assertFails(getDoc(doc(db, 'assessments', 'asmt_farmer1')));
    await assertFails(getDocs(collection(db, 'assessments')));
    await assertFails(getDocs(query(collection(db, 'assessments'), where('ownerId', '==', ACTORS.farmerOne.uid))));
  });
});

// ==================== CATEGORY F: VERIFIED DOCTOR & FARMER ACCESS ====================
describe('F. Verified Doctor clinical access and Farmer owner-only assessment access', () => {
  it('allows a verified Doctor to read/list patients and assessments, read modelVersions, and review assessments', async () => {
    const db = authedDb(ACTORS.doctorVerified);

    await assertSucceeds(getDoc(doc(db, 'patients', 'pat_farmer1')));
    await assertSucceeds(getDocs(collection(db, 'patients')));
    await assertSucceeds(
      updateDoc(doc(db, 'patients', 'pat_farmer1'), {
        clinicalNotes: 'Reviewed exposure history',
        lastRiskLevel: 'Moderate',
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(getDoc(doc(db, 'assessments', 'asmt_farmer1')));
    await assertSucceeds(getDocs(collection(db, 'assessments')));
    await assertSucceeds(
      updateDoc(doc(db, 'assessments', 'asmt_farmer1'), {
        doctorNotes: 'Recommend atropine protocol readiness if symptoms progress.',
        status: 'reviewed',
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(getDoc(doc(db, 'modelVersions', 'mv_res1')));
    await assertSucceeds(getDocs(collection(db, 'modelVersions')));
  });

  it('enforces Doctor clinical boundaries (no archived edits, no cross-user deletes, no research writes)', async () => {
    const db = authedDb(ACTORS.doctorVerified);

    await assertFails(
      updateDoc(doc(db, 'assessments', 'asmt_farmer1_archived'), {
        doctorNotes: 'Post-archive edit',
        status: 'reviewed',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(db, 'patients', 'pat_farmer1')));
    await assertFails(deleteDoc(doc(db, 'assessments', 'asmt_farmer1')));
    await assertFails(getDoc(doc(db, 'datasets', 'ds_res1')));
    await assertFails(
      setDoc(doc(db, 'modelVersions', 'mv_doc_denied'), makeModelVersionData(ACTORS.doctorVerified.uid, true))
    );
  });

  it('allows a verified Farmer to create, read, owner-list, and archive their own assessments', async () => {
    const db = authedDb(ACTORS.farmerOne);

    await assertSucceeds(
      setDoc(
        doc(db, 'assessments', 'asmt_farmer1_new'),
        makeAssessmentData(ACTORS.farmerOne.uid, 'AGS-F1-NEW', 'completed', true)
      )
    );
    await assertSucceeds(getDoc(doc(db, 'assessments', 'asmt_farmer1')));
    await assertSucceeds(
      getDocs(query(collection(db, 'assessments'), where('ownerId', '==', ACTORS.farmerOne.uid)))
    );
    await assertSucceeds(
      updateDoc(doc(db, 'assessments', 'asmt_farmer1'), {
        status: 'archived',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('denies a verified Farmer from reading other users assessments, unfiltered lists, or clinical note edits', async () => {
    const db = authedDb(ACTORS.farmerOne);

    await assertFails(getDoc(doc(db, 'assessments', 'asmt_farmer2')));
    await assertFails(getDocs(collection(db, 'assessments')));
    await assertFails(
      updateDoc(doc(db, 'assessments', 'asmt_farmer1'), {
        doctorNotes: 'Self-entered clinical note',
        status: 'reviewed',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'assessments', 'asmt_farmer1_archived'), {
        status: 'archived',
        updatedAt: serverTimestamp(),
      })
    );
  });
});

// ==================== CATEGORY G: PRIVATE COLLECTION ISOLATION ====================
describe('G. Private collection access restrictions', () => {
  it('isolates patients so Farmers and verified Researchers cannot read other users patients or list all patients', async () => {
    const dbFarmer1 = authedDb(ACTORS.farmerOne);
    await assertSucceeds(getDoc(doc(dbFarmer1, 'patients', 'pat_farmer1')));
    await assertSucceeds(getDocs(query(collection(dbFarmer1, 'patients'), where('ownerId', '==', ACTORS.farmerOne.uid))));
    await assertFails(getDoc(doc(dbFarmer1, 'patients', 'pat_farmer2')));
    await assertFails(getDocs(collection(dbFarmer1, 'patients')));

    const dbResearcher = authedDb(ACTORS.researcherVerified);
    await assertFails(getDoc(doc(dbResearcher, 'patients', 'pat_farmer1')));
    await assertFails(getDocs(collection(dbResearcher, 'patients')));
  });

  it('isolates notifications to the owner and admins', async () => {
    const dbOwner = authedDb(ACTORS.farmerOne);
    await assertSucceeds(getDoc(doc(dbOwner, 'notifications', 'notif_farmer1')));
    await assertSucceeds(
      getDocs(query(collection(dbOwner, 'notifications'), where('userId', '==', ACTORS.farmerOne.uid)))
    );
    await assertSucceeds(updateDoc(doc(dbOwner, 'notifications', 'notif_farmer1'), { read: true }));

    for (const actor of [ACTORS.farmerTwo, ACTORS.doctorVerified, ACTORS.researcherVerified]) {
      const db = authedDb(actor);
      await assertFails(getDoc(doc(db, 'notifications', 'notif_farmer1')));
      await assertFails(getDocs(collection(db, 'notifications')));
      await assertFails(updateDoc(doc(db, 'notifications', 'notif_farmer1'), { read: true }));
    }
  });

  it('isolates feedback reads to owner/admin and restricts status triage updates to admin', async () => {
    const dbOwner = authedDb(ACTORS.farmerOne);
    await assertSucceeds(getDoc(doc(dbOwner, 'feedback', 'fb_farmer1')));
    await assertSucceeds(getDocs(query(collection(dbOwner, 'feedback'), where('userId', '==', ACTORS.farmerOne.uid))));
    await assertFails(updateDoc(doc(dbOwner, 'feedback', 'fb_farmer1'), { status: 'resolved' }));

    const dbOther = authedDb(ACTORS.farmerTwo);
    await assertFails(getDoc(doc(dbOther, 'feedback', 'fb_farmer1')));
    await assertFails(getDocs(collection(dbOther, 'feedback')));

    const dbAdmin = authedDb(ACTORS.admin);
    await assertSucceeds(getDocs(collection(dbAdmin, 'feedback')));
    await assertSucceeds(updateDoc(doc(dbAdmin, 'feedback', 'fb_farmer1'), { status: 'reviewed' }));
  });

  it('isolates datasets and modelVersions from unauthorized Farmer access', async () => {
    const dbFarmer = authedDb(ACTORS.farmerOne);
    await assertFails(getDoc(doc(dbFarmer, 'datasets', 'ds_res1')));
    await assertFails(getDocs(collection(dbFarmer, 'datasets')));
    await assertFails(setDoc(doc(dbFarmer, 'datasets', 'ds_farmer_denied'), makeDatasetData(ACTORS.farmerOne.uid, true)));

    await assertFails(getDoc(doc(dbFarmer, 'modelVersions', 'mv_res1')));
    await assertFails(getDocs(collection(dbFarmer, 'modelVersions')));
    await assertFails(
      setDoc(doc(dbFarmer, 'modelVersions', 'mv_farmer_denied'), makeModelVersionData(ACTORS.farmerOne.uid, true))
    );
  });

  it('isolates users/{uid} reads to the verified owner and Admins', async () => {
    const dbFarmer1 = authedDb(ACTORS.farmerOne);
    await assertSucceeds(getDoc(doc(dbFarmer1, 'users', ACTORS.farmerOne.uid)));
    await assertFails(getDoc(doc(dbFarmer1, 'users', ACTORS.farmerTwo.uid)));
    await assertFails(getDocs(collection(dbFarmer1, 'users')));

    const dbDoctor = authedDb(ACTORS.doctorVerified);
    await assertFails(getDoc(doc(dbDoctor, 'users', ACTORS.farmerOne.uid)));
    await assertFails(getDocs(collection(dbDoctor, 'users')));

    const dbAdmin = authedDb(ACTORS.admin);
    await assertSucceeds(getDoc(doc(dbAdmin, 'users', ACTORS.farmerOne.uid)));
    await assertSucceeds(getDocs(collection(dbAdmin, 'users')));
  });
});

// ==================== CATEGORY H: AUDIT LOGS ====================
describe('H. Audit log actor validation, action authorization, and immutability', () => {
  it('allows verified Farmers to create permitted own patient/assessment audit events', async () => {
    const db = authedDb(ACTORS.farmerOne);
    await assertSucceeds(
      setDoc(
        doc(db, 'auditLogs', 'audit_f1_pat'),
        makeAuditLogData(ACTORS.farmerOne.uid, ACTORS.farmerOne.email, 'CREATE_PATIENT', 'patients')
      )
    );
    await assertSucceeds(
      setDoc(
        doc(db, 'auditLogs', 'audit_f1_asmt'),
        makeAuditLogData(ACTORS.farmerOne.uid, ACTORS.farmerOne.email, 'CREATE_ASSESSMENT', 'assessments')
      )
    );
  });

  it('denies spoofed actorId, spoofed actorEmail, or client-forged timestamp on auditLogs', async () => {
    const db = authedDb(ACTORS.farmerOne);

    await assertFails(
      setDoc(
        doc(db, 'auditLogs', 'audit_spoof_id'),
        makeAuditLogData(ACTORS.farmerTwo.uid, ACTORS.farmerOne.email, 'CREATE_PATIENT', 'patients')
      )
    );
    await assertFails(
      setDoc(
        doc(db, 'auditLogs', 'audit_spoof_email'),
        makeAuditLogData(ACTORS.farmerOne.uid, ACTORS.admin.email, 'CREATE_PATIENT', 'patients')
      )
    );
    await assertFails(
      setDoc(
        doc(db, 'auditLogs', 'audit_spoof_time'),
        makeAuditLogData(ACTORS.farmerOne.uid, ACTORS.farmerOne.email, 'CREATE_PATIENT', 'patients', false)
      )
    );
  });

  it('denies Farmers from logging privileged clinical, research, admin, or arbitrary audit actions', async () => {
    const db = authedDb(ACTORS.farmerOne);
    const forbiddenActions = [
      'UPDATE_USER_ROLE',
      'PUBLISH_ARTICLE',
      'REVIEW_ASSESSMENT',
      'TRAIN_MODELS',
      'ACTIVATE_MODEL',
      'UPLOAD_DATASET',
      'ARBITRARY_CUSTOM_ACTION',
    ];

    for (const action of forbiddenActions) {
      await assertFails(
        setDoc(
          doc(db, 'auditLogs', `audit_denied_${action}`),
          makeAuditLogData(ACTORS.farmerOne.uid, ACTORS.farmerOne.email, action, 'users')
        )
      );
    }
  });

  it('allows verified Doctors and Researchers to log only their role-authorized audit actions', async () => {
    const dbDoctor = authedDb(ACTORS.doctorVerified);
    await assertSucceeds(
      setDoc(
        doc(dbDoctor, 'auditLogs', 'audit_doc_review'),
        makeAuditLogData(ACTORS.doctorVerified.uid, ACTORS.doctorVerified.email, 'REVIEW_ASSESSMENT', 'assessments')
      )
    );
    await assertFails(
      setDoc(
        doc(dbDoctor, 'auditLogs', 'audit_doc_admin_denied'),
        makeAuditLogData(ACTORS.doctorVerified.uid, ACTORS.doctorVerified.email, 'UPDATE_USER_ROLE', 'users')
      )
    );

    const dbResearcher = authedDb(ACTORS.researcherVerified);
    await assertSucceeds(
      setDoc(
        doc(dbResearcher, 'auditLogs', 'audit_res_train'),
        makeAuditLogData(ACTORS.researcherVerified.uid, ACTORS.researcherVerified.email, 'TRAIN_MODELS', 'modelVersions')
      )
    );
    await assertSucceeds(
      setDoc(
        doc(dbResearcher, 'auditLogs', 'audit_res_activate'),
        makeAuditLogData(
          ACTORS.researcherVerified.uid,
          ACTORS.researcherVerified.email,
          'ACTIVATE_MODEL',
          'modelVersions'
        )
      )
    );
    await assertSucceeds(
      setDoc(
        doc(dbResearcher, 'auditLogs', 'audit_res_upload'),
        makeAuditLogData(ACTORS.researcherVerified.uid, ACTORS.researcherVerified.email, 'UPLOAD_DATASET', 'datasets')
      )
    );
    await assertFails(
      setDoc(
        doc(dbResearcher, 'auditLogs', 'audit_res_admin_denied'),
        makeAuditLogData(ACTORS.researcherVerified.uid, ACTORS.researcherVerified.email, 'PUBLISH_ARTICLE', 'knowledgeArticles')
      )
    );
  });

  it('allows Admins to log UPDATE_USER_ROLE and PUBLISH_ARTICLE and read auditLogs, while denying non-admin reads', async () => {
    const dbAdmin = authedDb(ACTORS.admin);
    await assertSucceeds(
      setDoc(
        doc(dbAdmin, 'auditLogs', 'audit_admin_role'),
        makeAuditLogData(ACTORS.admin.uid, ACTORS.admin.email, 'UPDATE_USER_ROLE', 'users')
      )
    );
    await assertSucceeds(
      setDoc(
        doc(dbAdmin, 'auditLogs', 'audit_admin_article'),
        makeAuditLogData(ACTORS.admin.uid, ACTORS.admin.email, 'PUBLISH_ARTICLE', 'knowledgeArticles')
      )
    );
    await assertSucceeds(getDoc(doc(dbAdmin, 'auditLogs', 'audit_existing')));
    await assertSucceeds(getDocs(collection(dbAdmin, 'auditLogs')));

    for (const actor of [ACTORS.farmerOne, ACTORS.doctorVerified, ACTORS.researcherVerified]) {
      const db = authedDb(actor);
      await assertFails(getDoc(doc(db, 'auditLogs', 'audit_existing')));
      await assertFails(getDocs(collection(db, 'auditLogs')));
    }
  });

  it('enforces audit log immutability by denying update and delete even for Admins', async () => {
    const dbAdmin = authedDb(ACTORS.admin);
    await assertFails(updateDoc(doc(dbAdmin, 'auditLogs', 'audit_existing'), { summary: 'Tampered summary' }));
    await assertFails(deleteDoc(doc(dbAdmin, 'auditLogs', 'audit_existing')));
  });
});

// ==================== CATEGORY I: PUBLIC READS ====================
describe('I. Public knowledgeArticles reads and test/connection access', () => {
  it('allows unauthenticated get on test/connection while denying writes', async () => {
    const db = unauthedDb();
    await assertSucceeds(getDoc(doc(db, 'test', 'connection')));
    await assertFails(setDoc(doc(db, 'test', 'connection'), { ok: false }));
  });

  it('allows unauthenticated get and list on knowledgeArticles', async () => {
    const db = unauthedDb();
    await assertSucceeds(getDoc(doc(db, 'knowledgeArticles', 'kb_ppe_01')));
    await assertSucceeds(getDocs(collection(db, 'knowledgeArticles')));
  });

  it('allows only Admins to write knowledgeArticles and denies non-admin writes', async () => {
    const articlePayload = {
      title: 'Organophosphate First Aid',
      category: 'Emergency',
      summary: 'Immediate decontamination and medical referral guidance.',
      content: 'Remove contaminated clothing immediately and wash skin thoroughly with soap and water.',
      sourceReference: 'ICMR Clinical Protocol',
      updatedAt: serverTimestamp(),
    };

    const dbFarmer = authedDb(ACTORS.farmerOne);
    await assertFails(setDoc(doc(dbFarmer, 'knowledgeArticles', 'kb_farmer_denied'), articlePayload));
    await assertFails(deleteDoc(doc(dbFarmer, 'knowledgeArticles', 'kb_ppe_01')));

    const dbAdmin = authedDb(ACTORS.admin);
    await assertSucceeds(setDoc(doc(dbAdmin, 'knowledgeArticles', 'kb_admin_new'), articlePayload));
    await assertSucceeds(
      updateDoc(doc(dbAdmin, 'knowledgeArticles', 'kb_ppe_01'), {
        title: 'Updated Safe PPE Handling Guide',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(dbAdmin, 'knowledgeArticles', 'kb_ppe_01')));
  });
});
