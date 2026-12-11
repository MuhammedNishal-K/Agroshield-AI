# AgroShield AI — Intelligent Pesticide Poisoning Risk Assessment & Monitoring System

**Academic Project Title:** Supervised Learning Model for Pesticide Poisoning  
**Tagline:** Predict. Protect. Prevent.

AgroShield AI is a full-stack healthcare and agritech decision-support prototype combining supervised machine learning, Explainable AI (SHAP feature attribution), Firebase Authentication and Cloud Firestore with RBAC security rules, multilingual rural accessibility (English, Kannada, Malayalam, Hindi, Tamil, Telugu), and server-side Gemini educational safety assistance & pesticide label scanning.

---

## Ethical & Medical Disclaimer

AgroShield AI is an **academic final-year Computer Science & Engineering research prototype**. It is **not** a clinically validated medical diagnostic device. Models trained on the included synthetic demonstration cohort illustrate machine learning engineering methodology and **do not prove clinical diagnostic accuracy**. Emergency symptom warnings operate independently of machine learning predictions.

---

## Architecture Overview

- **Frontend (`/src`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons, jsPDF + AutoTable, Zod validation, Light/Dark mode, Accessibility controls (Large Text, High Contrast, Simple Language mode, Voice Input & Text-to-Speech).
- **Full-Stack Server (`/server.ts` & `/server/`)**:
  - **Embedded Supervised ML Engine (`/server/ml/`)**: Real leakage-free supervised learning pipeline running live with 6 trained classifiers (Random Forest, Gradient Boosting, Logistic Regression, Decision Tree, Linear SVM, K-Nearest Neighbours), SMOTE strictly inside training folds, 5-fold stratified CV, ROC/PR curves, permutation feature importance, and marginal SHAP attributions.
  - **Server-Side Gemini Educational Routes (`/server/gemini.ts`)**: Strictly separated from the ML prediction engine — powers the multilingual Pesticide Safety Assistant (`/api/ai/chat`) and Vision Pesticide Label Scanner (`/api/ai/scan-label`).
- **Companion Python FastAPI ML Backend (`/ml-backend/`)**: Full Scikit-learn, Pandas, NumPy, Imbalanced-learn (SMOTE), Joblib, XGBoost, and SHAP FastAPI service ready to run in VS Code. Set `ML_BACKEND_URL=http://localhost:8000` in `.env` to route predictions directly to the Python FastAPI backend.
- **Firebase (`/firebase-blueprint.json`, `/firestore.rules`)**: Firebase Authentication (Google Sign-In + optional Email/Password) and hardened Firestore Security Rules enforcing zero self-assigned Admin/Doctor roles, PII isolation, temporal integrity, and immutable audit logs.

---

## Quick Start (Frontend + Full-Stack Node Server)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Optional: Running the Python FastAPI + Scikit-learn Backend in VS Code

```bash
cd ml-backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python train_pipeline.py
uvicorn main:app --reload --port 8000
```

Interactive Swagger API documentation is available at `http://localhost:8000/docs`.  
Set `ML_BACKEND_URL="http://localhost:8000"` in your root `.env` file to connect the web server directly to FastAPI.

---

## Security & Testing

- **Lint Firestore Security Rules**: `npm run lint:rules`
- **Type Check**: `npm run lint`
- **Production Build**: `npm run build`
- **Security Spec & Adversarial Payloads**: See `security_spec.md` and `firestore.rules.test.ts`.
- **Firebase Console Providers**: Google Sign-In is preconfigured. To enable Email/Password or Mobile Phone OTP authentication, enable those providers in Firebase Console -> Authentication -> Sign-in method.
