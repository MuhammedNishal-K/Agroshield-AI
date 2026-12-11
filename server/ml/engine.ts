import {
  computeDatasetEDA,
  computeMedian,
  deduplicateRows,
  encodeInputToVector,
  encodeRowToVector,
  exportDatasetToCsv,
  FEATURE_SPECS,
  generateSyntheticDemoDataset,
  RISK_LABELS,
  SEVERE_EMERGENCY_SYMPTOMS,
} from './dataset.ts';
import type {
  AlgorithmId,
  CurvePoint,
  DatasetEDA,
  MLFeatureInput,
  ModelEvaluationMetrics,
  PerClassMetrics,
  PredictionResponse,
  RawDatasetRow,
  RiskLabel,
  ShapContribution,
  TrainingConfig,
} from './types.ts';

// ==================== LINEAR ALGEBRA & PREPROCESSING ====================

interface Scaler {
  means: number[];
  stds: number[];
}

function fitScaler(X: number[][]): Scaler {
  const n = X.length;
  const d = X[0].length;
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(1);
  for (let j = 0; j < d; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += X[i][j];
    means[j] = sum / Math.max(1, n);
    let sq = 0;
    for (let i = 0; i < n; i++) sq += (X[i][j] - means[j]) ** 2;
    const s = Math.sqrt(sq / Math.max(1, n));
    stds[j] = s < 1e-8 ? 1 : s;
  }
  return { means, stds };
}

function transformScaler(X: number[][], scaler: Scaler): number[][] {
  return X.map((row) => row.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]));
}

function transformSingle(x: number[], scaler: Scaler): number[] {
  return x.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]);
}

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function softmax(logits: number[]): number[] {
  const maxL = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(Math.max(-30, Math.min(30, v - maxL))));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / (sum || 1));
}

function argmax(arr: number[]): number {
  let best = 0;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > arr[best]) best = i;
  }
  return best;
}

// Stratified train/test split (zero leakage)
function stratifiedSplit(
  X: number[][],
  y: number[],
  testRatio: number,
  seed = 42
): { XTrain: number[][]; yTrain: number[]; XTest: number[][]; yTest: number[] } {
  const rng = seededRng(seed);
  const byClass: number[][] = [[], [], []];
  y.forEach((cls, i) => byClass[cls].push(i));

  const trainIdx: number[] = [];
  const testIdx: number[] = [];

  for (const indices of byClass) {
    const shuffled = [...indices];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const testCount = Math.max(1, Math.round(shuffled.length * testRatio));
    testIdx.push(...shuffled.slice(0, testCount));
    trainIdx.push(...shuffled.slice(testCount));
  }

  return {
    XTrain: trainIdx.map((i) => X[i]),
    yTrain: trainIdx.map((i) => y[i]),
    XTest: testIdx.map((i) => X[i]),
    yTest: testIdx.map((i) => y[i]),
  };
}

// Stratified K-Fold indices
function stratifiedKFolds(y: number[], k = 5, seed = 101): number[][] {
  const rng = seededRng(seed);
  const folds: number[][] = Array.from({ length: k }, () => []);
  const byClass: number[][] = [[], [], []];
  y.forEach((cls, i) => byClass[cls].push(i));

  for (const indices of byClass) {
    const shuffled = [...indices];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    shuffled.forEach((idx, pos) => folds[pos % k].push(idx));
  }
  return folds;
}

// SMOTE-style synthetic minority oversampling strictly inside training folds
function applySmote(
  X: number[][],
  y: number[],
  seed = 777
): { X: number[][]; y: number[] } {
  const rng = seededRng(seed);
  const counts = [0, 0, 0];
  y.forEach((c) => counts[c]++);
  const maxCount = Math.max(...counts);

  const outX = X.map((r) => [...r]);
  const outY = [...y];

  for (let cls = 0; cls < 3; cls++) {
    const clsIndices = y.map((c, i) => (c === cls ? i : -1)).filter((i) => i >= 0);
    if (clsIndices.length < 2 || clsIndices.length >= maxCount) continue;
    const needed = Math.min(maxCount - clsIndices.length, Math.round(clsIndices.length * 1.5));

    for (let s = 0; s < needed; s++) {
      const baseIdx = clsIndices[Math.floor(rng() * clsIndices.length)];
      const base = X[baseIdx];
      // Find 3 nearest neighbors within same class
      const dists = clsIndices
        .filter((i) => i !== baseIdx)
        .map((i) => {
          let d = 0;
          for (let j = 0; j < base.length; j++) {
            const diff = base[j] - X[i][j];
            d += diff * diff;
          }
          return { i, d };
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);

      const neighbor = X[dists[Math.floor(rng() * dists.length)].i];
      const alpha = rng();
      const synth = base.map((v, j) => v + alpha * (neighbor[j] - v));
      outX.push(synth);
      outY.push(cls);
    }
  }
  return { X: outX, y: outY };
}

// ==================== CLASSIFIER IMPLEMENTATIONS ====================

interface TrainedClassifier {
  algorithmId: AlgorithmId;
  modelName: string;
  predictProba(xRaw: number[]): number[];
}

// 1. CART Decision Tree (Gini Impurity)
interface TreeNode {
  isLeaf: boolean;
  probs: number[];
  featureIdx?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function giniFromCounts(counts: number[], total: number): number {
  if (total === 0) return 0;
  let sumSq = 0;
  for (let c = 0; c < counts.length; c++) {
    const p = counts[c] / total;
    sumSq += p * p;
  }
  return 1 - sumSq;
}

function buildCartTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesSplit: number,
  featureSubsample: number | null,
  rng: () => number
): TreeNode {
  const counts = [0, 0, 0];
  for (const idx of indices) counts[y[idx]]++;
  const total = indices.length;
  const probs = counts.map((c) => (c + 0.05) / (total + 0.15)); // Laplace smoothing

  const parentGini = giniFromCounts(counts, total);
  if (depth >= maxDepth || total < minSamplesSplit || parentGini < 1e-6) {
    return { isLeaf: true, probs };
  }

  const numFeatures = X[0].length;
  let candidateFeatures: number[] = [];
  if (featureSubsample && featureSubsample < numFeatures) {
    const pool = Array.from({ length: numFeatures }, (_, i) => i);
    for (let k = 0; k < featureSubsample; k++) {
      const pick = k + Math.floor(rng() * (pool.length - k));
      [pool[k], pool[pick]] = [pool[pick], pool[k]];
      candidateFeatures.push(pool[k]);
    }
  } else {
    candidateFeatures = Array.from({ length: numFeatures }, (_, i) => i);
  }

  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (const f of candidateFeatures) {
    const vals = indices.map((i) => X[i][f]);
    const uniq = Array.from(new Set(vals)).sort((a, b) => a - b);
    if (uniq.length <= 1) continue;

    // Evaluate up to 10 quantile thresholds for speed
    const step = Math.max(1, Math.floor(uniq.length / 10));
    for (let u = 0; u < uniq.length - 1; u += step) {
      const thresh = (uniq[u] + uniq[u + 1]) / 2;
      const leftCounts = [0, 0, 0];
      const rightCounts = [0, 0, 0];
      let lTotal = 0;
      let rTotal = 0;
      for (const idx of indices) {
        if (X[idx][f] <= thresh) {
          leftCounts[y[idx]]++;
          lTotal++;
        } else {
          rightCounts[y[idx]]++;
          rTotal++;
        }
      }
      if (lTotal < 2 || rTotal < 2) continue;
      const weightedGini =
        (lTotal / total) * giniFromCounts(leftCounts, lTotal) +
        (rTotal / total) * giniFromCounts(rightCounts, rTotal);
      const gain = parentGini - weightedGini;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = thresh;
      }
    }
  }

  if (bestFeature === -1 || bestGain < 1e-5) {
    return { isLeaf: true, probs };
  }

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (const idx of indices) {
    if (X[idx][bestFeature] <= bestThreshold) leftIdx.push(idx);
    else rightIdx.push(idx);
  }

  return {
    isLeaf: false,
    probs,
    featureIdx: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(X, y, leftIdx, depth + 1, maxDepth, minSamplesSplit, featureSubsample, rng),
    right: buildCartTree(X, y, rightIdx, depth + 1, maxDepth, minSamplesSplit, featureSubsample, rng),
  };
}

function predictTree(node: TreeNode, x: number[]): number[] {
  let cur = node;
  while (!cur.isLeaf && cur.featureIdx !== undefined && cur.threshold !== undefined) {
    cur = x[cur.featureIdx] <= cur.threshold ? cur.left! : cur.right!;
  }
  return cur.probs;
}

function trainDecisionTree(X: number[][], y: number[], maxDepth = 6): TrainedClassifier {
  const rng = seededRng(11);
  const allIdx = Array.from({ length: X.length }, (_, i) => i);
  const root = buildCartTree(X, y, allIdx, 0, maxDepth, 6, null, rng);
  return {
    algorithmId: 'decision_tree',
    modelName: 'Decision Tree Classifier',
    predictProba: (x) => predictTree(root, x),
  };
}

function trainRandomForest(
  X: number[][],
  y: number[],
  nEstimators = 35,
  maxDepth = 7
): TrainedClassifier {
  const rng = seededRng(2026);
  const n = X.length;
  const subFeatures = Math.max(3, Math.round(Math.sqrt(X[0].length)));
  const trees: TreeNode[] = [];

  for (let t = 0; t < nEstimators; t++) {
    const bootIdx: number[] = [];
    for (let i = 0; i < n; i++) {
      bootIdx.push(Math.floor(rng() * n));
    }
    trees.push(buildCartTree(X, y, bootIdx, 0, maxDepth, 5, subFeatures, rng));
  }

  return {
    algorithmId: 'random_forest',
    modelName: 'Random Forest Classifier',
    predictProba: (x) => {
      const avg = [0, 0, 0];
      for (const tree of trees) {
        const p = predictTree(tree, x);
        avg[0] += p[0];
        avg[1] += p[1];
        avg[2] += p[2];
      }
      const sum = avg[0] + avg[1] + avg[2] || 1;
      return [avg[0] / sum, avg[1] / sum, avg[2] / sum];
    },
  };
}

// 2. Multinomial Softmax Logistic Regression (L2 regularized GD)
function trainLogisticRegression(
  X: number[][],
  y: number[],
  lr = 0.18,
  epochs = 260,
  l2 = 0.015
): TrainedClassifier {
  const scaler = fitScaler(X);
  const Xs = transformScaler(X, scaler);
  const n = Xs.length;
  const d = Xs[0].length;
  const W = Array.from({ length: 3 }, () => new Array(d).fill(0));
  const b = [0, 0, 0];

  // Upweight High risk slightly for sensitivity
  const classWeights = [1.0, 1.1, 1.35];

  for (let ep = 0; ep < epochs; ep++) {
    const gradW = Array.from({ length: 3 }, () => new Array(d).fill(0));
    const gradB = [0, 0, 0];

    for (let i = 0; i < n; i++) {
      const logits = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        let s = b[c];
        for (let j = 0; j < d; j++) s += W[c][j] * Xs[i][j];
        logits[c] = s;
      }
      const probs = softmax(logits);
      const w = classWeights[y[i]];
      for (let c = 0; c < 3; c++) {
        const err = (probs[c] - (y[i] === c ? 1 : 0)) * w;
        gradB[c] += err;
        for (let j = 0; j < d; j++) {
          gradW[c][j] += err * Xs[i][j];
        }
      }
    }

    for (let c = 0; c < 3; c++) {
      b[c] -= (lr * gradB[c]) / n;
      for (let j = 0; j < d; j++) {
        W[c][j] -= lr * (gradW[c][j] / n + l2 * W[c][j]);
      }
    }
  }

  return {
    algorithmId: 'logistic_regression',
    modelName: 'Logistic Regression (Multinomial)',
    predictProba: (xRaw) => {
      const xs = transformSingle(xRaw, scaler);
      const logits = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        let s = b[c];
        for (let j = 0; j < d; j++) s += W[c][j] * xs[j];
        logits[c] = s;
      }
      return softmax(logits);
    },
  };
}

// 3. Linear Support Vector Machine (One-vs-Rest Hinge Loss + Platt Softmax)
function trainLinearSVM(X: number[][], y: number[], lr = 0.08, epochs = 220, reg = 0.02): TrainedClassifier {
  const scaler = fitScaler(X);
  const Xs = transformScaler(X, scaler);
  const n = Xs.length;
  const d = Xs[0].length;
  const W = Array.from({ length: 3 }, () => new Array(d).fill(0));
  const b = [0, 0, 0];

  for (let ep = 0; ep < epochs; ep++) {
    const stepLr = lr / (1 + ep * 0.01);
    for (let c = 0; c < 3; c++) {
      const gradW = new Array(d).fill(0);
      let gradB = 0;
      for (let i = 0; i < n; i++) {
        const yi = y[i] === c ? 1 : -1;
        let score = b[c];
        for (let j = 0; j < d; j++) score += W[c][j] * Xs[i][j];
        if (yi * score < 1) {
          const weight = c === 2 && yi === 1 ? 1.3 : 1.0;
          gradB -= yi * weight;
          for (let j = 0; j < d; j++) gradW[j] -= yi * Xs[i][j] * weight;
        }
      }
      b[c] -= (stepLr * gradB) / n;
      for (let j = 0; j < d; j++) {
        W[c][j] -= stepLr * (gradW[j] / n + reg * W[c][j]);
      }
    }
  }

  return {
    algorithmId: 'svm',
    modelName: 'Support Vector Machine (Linear OvR)',
    predictProba: (xRaw) => {
      const xs = transformSingle(xRaw, scaler);
      const margins = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        let s = b[c];
        for (let j = 0; j < d; j++) s += W[c][j] * xs[j];
        margins[c] = s * 1.6; // temperature scaling for calibrated probabilities
      }
      return softmax(margins);
    },
  };
}

// 4. K-Nearest Neighbours (Distance-weighted Euclidean on standardized features)
function trainKNN(X: number[][], y: number[], k = 7): TrainedClassifier {
  const scaler = fitScaler(X);
  const Xs = transformScaler(X, scaler);
  const yCopy = [...y];

  return {
    algorithmId: 'knn',
    modelName: `K-Nearest Neighbours (k=${k})`,
    predictProba: (xRaw) => {
      const xs = transformSingle(xRaw, scaler);
      const dists = Xs.map((row, idx) => {
        let d = 0;
        for (let j = 0; j < xs.length; j++) {
          const diff = xs[j] - row[j];
          d += diff * diff;
        }
        return { d: Math.sqrt(d), cls: yCopy[idx] };
      });
      dists.sort((a, b) => a.d - b.d);
      const top = dists.slice(0, Math.min(k, dists.length));
      const votes = [0.02, 0.02, 0.02];
      for (const item of top) {
        votes[item.cls] += 1 / (item.d + 0.15);
      }
      const sum = votes[0] + votes[1] + votes[2];
      return [votes[0] / sum, votes[1] / sum, votes[2] / sum];
    },
  };
}

// 5. Gradient Boosting Classifier (Multi-class additive regression stumps on softmax residuals)
interface BoostStump {
  featureIdx: number;
  threshold: number;
  leftVal: number;
  rightVal: number;
}

function fitRegressionStump(X: number[][], residuals: number[]): BoostStump {
  const n = X.length;
  const d = X[0].length;
  let bestLoss = Infinity;
  let bestStump: BoostStump = { featureIdx: 0, threshold: 0, leftVal: 0, rightVal: 0 };

  for (let f = 0; f < d; f++) {
    const vals = X.map((r) => r[f]);
    const uniq = Array.from(new Set(vals)).sort((a, b) => a - b);
    if (uniq.length <= 1) continue;
    const step = Math.max(1, Math.floor(uniq.length / 8));
    for (let u = 0; u < uniq.length - 1; u += step) {
      const thresh = (uniq[u] + uniq[u + 1]) / 2;
      let lSum = 0;
      let lCnt = 0;
      let rSum = 0;
      let rCnt = 0;
      for (let i = 0; i < n; i++) {
        if (X[i][f] <= thresh) {
          lSum += residuals[i];
          lCnt++;
        } else {
          rSum += residuals[i];
          rCnt++;
        }
      }
      if (lCnt === 0 || rCnt === 0) continue;
      const lMean = lSum / lCnt;
      const rMean = rSum / rCnt;
      let loss = 0;
      for (let i = 0; i < n; i++) {
        const pred = X[i][f] <= thresh ? lMean : rMean;
        const diff = residuals[i] - pred;
        loss += diff * diff;
      }
      if (loss < bestLoss) {
        bestLoss = loss;
        bestStump = { featureIdx: f, threshold: thresh, leftVal: lMean, rightVal: rMean };
      }
    }
  }
  return bestStump;
}

function trainGradientBoosting(
  X: number[][],
  y: number[],
  nEstimators = 40,
  learningRate = 0.22
): TrainedClassifier {
  const n = X.length;
  const counts = [0, 0, 0];
  y.forEach((c) => counts[c]++);
  const initLogits = counts.map((c) => Math.log(Math.max(1, c) / n));
  const F = Array.from({ length: n }, () => [...initLogits]);
  const stages: BoostStump[][] = [];

  for (let m = 0; m < nEstimators; m++) {
    const probs = F.map((row) => softmax(row));
    const stageStumps: BoostStump[] = [];
    for (let c = 0; c < 3; c++) {
      const residuals = new Array(n);
      for (let i = 0; i < n; i++) {
        residuals[i] = (y[i] === c ? 1 : 0) - probs[i][c];
      }
      const stump = fitRegressionStump(X, residuals);
      stageStumps.push(stump);
      for (let i = 0; i < n; i++) {
        const val = X[i][stump.featureIdx] <= stump.threshold ? stump.leftVal : stump.rightVal;
        F[i][c] += learningRate * val;
      }
    }
    stages.push(stageStumps);
  }

  return {
    algorithmId: 'gradient_boosting',
    modelName: 'Gradient Boosting Classifier',
    predictProba: (xRaw) => {
      const logits = [...initLogits];
      for (const stage of stages) {
        for (let c = 0; c < 3; c++) {
          const s = stage[c];
          logits[c] += learningRate * (xRaw[s.featureIdx] <= s.threshold ? s.leftVal : s.rightVal);
        }
      }
      return softmax(logits);
    },
  };
}

// ==================== METRICS, ROC/PR, PERMUTATION IMPORTANCE ====================

function computeBinaryCurves(
  yTrueBinary: number[],
  yScores: number[]
): { rocAuc: number; prAuc: number; rocCurve: CurvePoint[]; prCurve: CurvePoint[] } {
  const thresholds = Array.from({ length: 21 }, (_, i) => Number((i / 20).toFixed(2)));
  const rocCurve: CurvePoint[] = [];
  const prCurve: CurvePoint[] = [];

  const totalPos = yTrueBinary.filter((v) => v === 1).length;
  const totalNeg = yTrueBinary.length - totalPos;

  for (const t of thresholds) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;
    for (let i = 0; i < yTrueBinary.length; i++) {
      const pred = yScores[i] >= t ? 1 : 0;
      if (pred === 1 && yTrueBinary[i] === 1) tp++;
      else if (pred === 1 && yTrueBinary[i] === 0) fp++;
      else if (pred === 0 && yTrueBinary[i] === 1) fn++;
      else tn++;
    }
    const tpr = totalPos > 0 ? tp / totalPos : 0;
    const fpr = totalNeg > 0 ? fp / totalNeg : 0;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
    rocCurve.push({ x: Number(fpr.toFixed(3)), y: Number(tpr.toFixed(3)), threshold: t });
    prCurve.push({ x: Number(tpr.toFixed(3)), y: Number(precision.toFixed(3)), threshold: t });
  }

  // Sort by x ascending for trapezoidal AUC
  const rocSorted = [...rocCurve].sort((a, b) => a.x - b.x || a.y - b.y);
  let rocAuc = 0;
  for (let i = 1; i < rocSorted.length; i++) {
    rocAuc += ((rocSorted[i].x - rocSorted[i - 1].x) * (rocSorted[i].y + rocSorted[i - 1].y)) / 2;
  }

  const prSorted = [...prCurve].sort((a, b) => a.x - b.x);
  let prAuc = 0;
  for (let i = 1; i < prSorted.length; i++) {
    prAuc += ((prSorted[i].x - prSorted[i - 1].x) * (prSorted[i].y + prSorted[i - 1].y)) / 2;
  }

  return {
    rocAuc: Number(Math.max(0, Math.min(1, rocAuc)).toFixed(4)),
    prAuc: Number(Math.max(0, Math.min(1, prAuc)).toFixed(4)),
    rocCurve: rocSorted,
    prCurve: prSorted,
  };
}

function evaluatePredictions(
  yTrue: number[],
  probas: number[][]
): {
  accuracy: number;
  macroPrecision: number;
  macroRecall: number;
  macroF1: number;
  highRiskSensitivity: number;
  highRiskSpecificity: number;
  confusionMatrix: number[][];
  classificationReport: PerClassMetrics[];
  rocAucHighRisk: number;
  prAucHighRisk: number;
  rocCurve: CurvePoint[];
  prCurve: CurvePoint[];
} {
  const cm = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let correct = 0;
  for (let i = 0; i < yTrue.length; i++) {
    const pred = argmax(probas[i]);
    cm[yTrue[i]][pred]++;
    if (pred === yTrue[i]) correct++;
  }
  const accuracy = yTrue.length > 0 ? correct / yTrue.length : 0;

  const report: PerClassMetrics[] = [0, 1, 2].map((c) => {
    const tp = cm[c][c];
    const fp = cm[0][c] + cm[1][c] + cm[2][c] - tp;
    const fn = cm[c][0] + cm[c][1] + cm[c][2] - tp;
    const tn = yTrue.length - tp - fp - fn;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return {
      label: RISK_LABELS[c],
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      specificity: Number(specificity.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      support: tp + fn,
    };
  });

  const macroPrecision = report.reduce((s, r) => s + r.precision, 0) / 3;
  const macroRecall = report.reduce((s, r) => s + r.recall, 0) / 3;
  const macroF1 = report.reduce((s, r) => s + r.f1, 0) / 3;

  const yHigh = yTrue.map((c) => (c === 2 ? 1 : 0));
  const scoresHigh = probas.map((p) => p[2]);
  const curves = computeBinaryCurves(yHigh, scoresHigh);

  return {
    accuracy: Number(accuracy.toFixed(4)),
    macroPrecision: Number(macroPrecision.toFixed(4)),
    macroRecall: Number(macroRecall.toFixed(4)),
    macroF1: Number(macroF1.toFixed(4)),
    highRiskSensitivity: report[2].recall,
    highRiskSpecificity: report[2].specificity,
    confusionMatrix: cm,
    classificationReport: report,
    rocAucHighRisk: curves.rocAuc,
    prAucHighRisk: curves.prAuc,
    rocCurve: curves.rocCurve,
    prCurve: curves.prCurve,
  };
}

function computePermutationImportance(
  clf: TrainedClassifier,
  XTest: number[][],
  yTest: number[]
): { featureKey: string; featureLabel: string; importance: number }[] {
  const rng = seededRng(999);
  const baseProbs = XTest.map((x) => clf.predictProba(x));
  const baseEval = evaluatePredictions(yTest, baseProbs);
  const baseScore = baseEval.macroF1;

  const rawImp = FEATURE_SPECS.map((spec, colIdx) => {
    const permuted = XTest.map((r) => [...r]);
    const colVals = permuted.map((r) => r[colIdx]);
    for (let i = colVals.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [colVals[i], colVals[j]] = [colVals[j], colVals[i]];
    }
    permuted.forEach((r, i) => {
      r[colIdx] = colVals[i];
    });
    const permProbs = permuted.map((x) => clf.predictProba(x));
    const permEval = evaluatePredictions(yTest, permProbs);
    const drop = Math.max(0, baseScore - permEval.macroF1);
    return { featureKey: spec.key, featureLabel: spec.label, importance: drop };
  });

  const totalDrop = rawImp.reduce((s, item) => s + item.importance, 0);
  return rawImp
    .map((item) => ({
      ...item,
      importance:
        totalDrop > 1e-6 ? Number((item.importance / totalDrop).toFixed(4)) : Number((1 / FEATURE_SPECS.length).toFixed(4)),
    }))
    .sort((a, b) => b.importance - a.importance);
}

// ==================== ENGINE SINGLETON & REGISTRY ====================

interface ModelRecord {
  versionId: string;
  classifier: TrainedClassifier;
  metrics: ModelEvaluationMetrics;
  backgroundSamples: number[][];
}

export type EngineInitState = 'uninitialized' | 'initializing' | 'ready' | 'failed';

class AgroShieldMLEngine {
  private datasetRows: RawDatasetRow[] = [];
  private datasetMeta = {
    datasetId: 'ds_synthetic_demo_v1',
    name: 'AgroShield Synthetic Toxicology Demonstration Cohort',
    version: '1.0.0-synthetic',
    isSynthetic: true,
  };
  private datasetEDA!: DatasetEDA;
  private modelVersions: ModelRecord[] = [];
  private activeVersionId = '';
  private runCounter = 1;
  private initState: EngineInitState = 'uninitialized';
  private initError: string | null = null;

  constructor() {
    this.datasetRows = generateSyntheticDemoDataset(660, 202604);
    this.datasetEDA = computeDatasetEDA(this.datasetRows, this.datasetMeta);
  }

  public getInitStatus(): { state: EngineInitState; error: string | null } {
    return { state: this.initState, error: this.initError };
  }

  public isReady(): boolean {
    return this.initState === 'ready' && this.modelVersions.length > 0;
  }

  public ensureInitialized(): void {
    if (this.initState === 'ready' && this.modelVersions.length > 0) return;
    if (this.initState === 'initializing') {
      throw new Error('ML engine initialization is already in progress.');
    }
    if (this.initState === 'failed') {
      throw new Error('ML engine initialization previously failed.');
    }
    this.initState = 'initializing';
    this.initError = null;
    try {
      this.trainBenchmarkSuite({
        algorithms: [
          'random_forest',
          'gradient_boosting',
          'logistic_regression',
          'decision_tree',
          'svm',
          'knn',
        ],
        testSplitRatio: 0.2,
        useSmote: true,
        nEstimators: 35,
        maxDepth: 7,
        learningRate: 0.22,
        kNeighbors: 7,
      });
      if (this.modelVersions.length === 0) {
        throw new Error('Initial benchmark training produced no models.');
      }
      this.initState = 'ready';
      this.initError = null;
    } catch (err: unknown) {
      this.initState = 'failed';
      this.initError = err instanceof Error ? err.message : 'ML initialization failed.';
      throw err;
    }
  }

  private buildClassifier(
    algo: AlgorithmId,
    X: number[][],
    y: number[],
    config: TrainingConfig
  ): TrainedClassifier {
    switch (algo) {
      case 'random_forest':
        return trainRandomForest(X, y, config.nEstimators ?? 35, config.maxDepth ?? 7);
      case 'gradient_boosting':
        return trainGradientBoosting(X, y, config.nEstimators ?? 35, config.learningRate ?? 0.22);
      case 'logistic_regression':
        return trainLogisticRegression(X, y);
      case 'decision_tree':
        return trainDecisionTree(X, y, config.maxDepth ?? 6);
      case 'svm':
        return trainLinearSVM(X, y);
      case 'knn':
        return trainKNN(X, y, config.kNeighbors ?? 7);
    }
  }

  public getDatasetEDA(): DatasetEDA {
    return this.datasetEDA;
  }

  public exportCleanedCsv(): string {
    const { cleaned } = deduplicateRows(this.datasetRows);
    return exportDatasetToCsv(cleaned);
  }

  public loadCustomDataset(
    rows: RawDatasetRow[],
    name: string,
    isSynthetic = false
  ): DatasetEDA {
    // Preserve baseline synthetic cohort training before staging a custom dataset on an uninitialized engine.
    if (this.initState === 'uninitialized') {
      this.ensureInitialized();
    }
    this.datasetRows = rows;
    this.datasetMeta = {
      datasetId: `ds_custom_${Date.now()}`,
      name,
      version: `1.${this.runCounter}.0`,
      isSynthetic,
    };
    this.datasetEDA = computeDatasetEDA(rows, this.datasetMeta);
    return this.datasetEDA;
  }

  public resetToSyntheticDemo(): DatasetEDA {
    if (this.initState === 'uninitialized') {
      this.ensureInitialized();
    }
    this.datasetRows = generateSyntheticDemoDataset(660, 202604);
    this.datasetMeta = {
      datasetId: 'ds_synthetic_demo_v1',
      name: 'AgroShield Synthetic Toxicology Demonstration Cohort',
      version: '1.0.0-synthetic',
      isSynthetic: true,
    };
    this.datasetEDA = computeDatasetEDA(this.datasetRows, this.datasetMeta);
    return this.datasetEDA;
  }

  public trainBenchmarkSuite(config: TrainingConfig): ModelEvaluationMetrics[] {
    const algorithms: AlgorithmId[] = config.algorithms?.length
      ? config.algorithms
      : ['random_forest', 'gradient_boosting', 'logistic_regression', 'decision_tree', 'svm', 'knn'];
    const testRatio = Math.max(0.15, Math.min(0.35, config.testSplitRatio ?? 0.2));
    const useSmote = config.useSmote ?? true;

    const { cleaned } = deduplicateRows(this.datasetRows);
    const medians = {
      age: computeMedian(cleaned.map((r) => r.age).filter((v): v is number => v !== null)),
      exp: computeMedian(cleaned.map((r) => r.experience_years).filter((v): v is number => v !== null)),
      duration: computeMedian(
        cleaned.map((r) => r.exposure_duration_hours).filter((v): v is number => v !== null)
      ),
      hoursSince: computeMedian(
        cleaned.map((r) => r.hours_since_exposure).filter((v): v is number => v !== null)
      ),
    };

    const X = cleaned.map((r) => encodeRowToVector(r, medians));
    const y = cleaned.map((r) => (r.risk_label === 'Low' ? 0 : r.risk_label === 'Moderate' ? 1 : 2));

    const { XTrain, yTrain, XTest, yTest } = stratifiedSplit(X, y, testRatio, 42 + this.runCounter);
    const folds = stratifiedKFolds(yTrain, 5, 101);
    const backgroundSamples = XTrain.slice(0, Math.min(45, XTrain.length));

    const newRecords: ModelRecord[] = [];
    const batchVersion = `v${this.runCounter}.0`;
    this.runCounter++;

    for (const algo of algorithms) {
      const t0 = performance.now();

      // 5-fold cross-validation strictly applying SMOTE inside each training fold
      const cvAccScores: number[] = [];
      const cvHighRecalls: number[] = [];
      for (let f = 0; f < folds.length; f++) {
        const valSet = new Set(folds[f]);
        const foldTrainX: number[][] = [];
        const foldTrainY: number[] = [];
        const foldValX: number[][] = [];
        const foldValY: number[] = [];
        for (let i = 0; i < XTrain.length; i++) {
          if (valSet.has(i)) {
            foldValX.push(XTrain[i]);
            foldValY.push(yTrain[i]);
          } else {
            foldTrainX.push(XTrain[i]);
            foldTrainY.push(yTrain[i]);
          }
        }
        const balancedFold = useSmote
          ? applySmote(foldTrainX, foldTrainY, 500 + f)
          : { X: foldTrainX, y: foldTrainY };
        const foldClf = this.buildClassifier(algo, balancedFold.X, balancedFold.y, config);
        const foldProbs = foldValX.map((x) => foldClf.predictProba(x));
        const foldEval = evaluatePredictions(foldValY, foldProbs);
        cvAccScores.push(foldEval.accuracy);
        cvHighRecalls.push(foldEval.highRiskSensitivity);
      }

      // Train final model on full training split (with SMOTE only on training split)
      const finalTrain = useSmote ? applySmote(XTrain, yTrain, 777) : { X: XTrain, y: yTrain };
      const clf = this.buildClassifier(algo, finalTrain.X, finalTrain.y, config);
      const testProbs = XTest.map((x) => clf.predictProba(x));
      const testEval = evaluatePredictions(yTest, testProbs);
      const featureImportance = computePermutationImportance(clf, XTest, yTest);
      const trainingDurationMs = Math.max(1, Math.round(performance.now() - t0));

      const cvMeanAccuracy = cvAccScores.reduce((a, b) => a + b, 0) / cvAccScores.length;
      const cvStdAccuracy = Math.sqrt(
        cvAccScores.reduce((s, v) => s + (v - cvMeanAccuracy) ** 2, 0) / cvAccScores.length
      );
      const cvMeanHighRiskRecall = cvHighRecalls.reduce((a, b) => a + b, 0) / cvHighRecalls.length;

      const versionId = `${algo}_${batchVersion}`;
      const metrics: ModelEvaluationMetrics = {
        algorithmId: algo,
        modelName: clf.modelName,
        version: versionId,
        trainedAt: new Date().toISOString(),
        trainingDurationMs,
        trainSize: XTrain.length,
        testSize: XTest.length,
        smoteApplied: useSmote,
        hyperparameters: {
          testSplitRatio: testRatio,
          smote: useSmote,
          ...(algo === 'random_forest'
            ? { nEstimators: config.nEstimators ?? 35, maxDepth: config.maxDepth ?? 7 }
            : algo === 'gradient_boosting'
              ? { nEstimators: config.nEstimators ?? 35, learningRate: config.learningRate ?? 0.22 }
              : algo === 'decision_tree'
                ? { maxDepth: config.maxDepth ?? 6 }
                : algo === 'knn'
                  ? { kNeighbors: config.kNeighbors ?? 7 }
                  : { regularizationL2: 0.015 }),
        },
        accuracy: testEval.accuracy,
        macroPrecision: testEval.macroPrecision,
        macroRecall: testEval.macroRecall,
        macroF1: testEval.macroF1,
        highRiskSensitivity: testEval.highRiskSensitivity,
        highRiskSpecificity: testEval.highRiskSpecificity,
        rocAucHighRisk: testEval.rocAucHighRisk,
        prAucHighRisk: testEval.prAucHighRisk,
        cvFoldScores: cvAccScores.map((v) => Number(v.toFixed(4))),
        cvMeanAccuracy: Number(cvMeanAccuracy.toFixed(4)),
        cvStdAccuracy: Number(cvStdAccuracy.toFixed(4)),
        cvMeanHighRiskRecall: Number(cvMeanHighRiskRecall.toFixed(4)),
        confusionMatrix: testEval.confusionMatrix,
        classificationReport: testEval.classificationReport,
        rocCurve: testEval.rocCurve,
        prCurve: testEval.prCurve,
        featureImportance,
        isActive: false,
        isSyntheticDataset: this.datasetMeta.isSynthetic,
        datasetName: this.datasetMeta.name,
      };

      newRecords.push({
        versionId,
        classifier: clf,
        metrics,
        backgroundSamples,
      });
    }

    // Select best model prioritizing High-Risk Sensitivity (0.6 weight) + Macro F1 (0.4 weight)
    const best = [...newRecords].sort((a, b) => {
      const scoreA = a.metrics.highRiskSensitivity * 0.6 + a.metrics.macroF1 * 0.4;
      const scoreB = b.metrics.highRiskSensitivity * 0.6 + b.metrics.macroF1 * 0.4;
      return scoreB - scoreA;
    })[0];

    // Keep previous history (up to 18 versions) and activate best from this run
    this.modelVersions.forEach((m) => {
      m.metrics.isActive = false;
    });
    best.metrics.isActive = true;
    this.activeVersionId = best.versionId;
    this.modelVersions = [...newRecords, ...this.modelVersions].slice(0, 18);
    this.initState = 'ready';
    this.initError = null;

    return newRecords.map((r) => r.metrics);
  }

  public getAllModels(): ModelEvaluationMetrics[] {
    this.ensureInitialized();
    return this.modelVersions.map((m) => m.metrics);
  }

  public getActiveModelMetrics(): ModelEvaluationMetrics {
    this.ensureInitialized();
    const rec = this.modelVersions.find((m) => m.versionId === this.activeVersionId) ?? this.modelVersions[0];
    return rec.metrics;
  }

  public activateModel(versionId: string): ModelEvaluationMetrics | null {
    this.ensureInitialized();
    const target = this.modelVersions.find((m) => m.versionId === versionId);
    if (!target) return null;
    this.modelVersions.forEach((m) => {
      m.metrics.isActive = m.versionId === versionId;
    });
    this.activeVersionId = versionId;
    return target.metrics;
  }

  public predict(input: MLFeatureInput): PredictionResponse {
    this.ensureInitialized();
    const active =
      this.modelVersions.find((m) => m.versionId === this.activeVersionId) ?? this.modelVersions[0];
    const x = encodeInputToVector(input);
    const probs = active.classifier.predictProba(x);
    const predIdx = argmax(probs);
    const predictedRisk = RISK_LABELS[predIdx];

    // Independent emergency triage rule (strictly independent of ML prediction!)
    const emergencyReasons: string[] = [];
    for (const s of input.symptoms) {
      if (SEVERE_EMERGENCY_SYMPTOMS.some((es) => es.toLowerCase() === s.toLowerCase())) {
        emergencyReasons.push(`Severe symptom reported: ${s}`);
      }
    }
    if (input.routes.some((r) => r.toLowerCase().includes('ingest'))) {
      emergencyReasons.push('Direct oral ingestion route carries acute systemic toxicity risk');
    }
    if (input.symptomSeverity === 'Severe') {
      emergencyReasons.push('User graded overall symptom severity as Severe');
    }
    const emergencyTriggered = emergencyReasons.length > 0;

    // Real Marginal SHAP-style Feature Attributions on the target risk probability (High Risk class index 2, or predicted class)
    const bg = active.backgroundSamples;
    const targetClassIdx = predIdx === 0 ? 2 : predIdx; // explain risk elevation probability
    const bgProbs = bg.map((b) => active.classifier.predictProba(b)[targetClassIdx]);
    const baseExpected = bgProbs.reduce((a, b) => a + b, 0) / Math.max(1, bgProbs.length);
    const instanceProb = probs[targetClassIdx];

    // Marginal contribution phi_j = E_bg[f(x_with_bg_replaced_except_j)] blended with leave-one-out
    const rawContribs = FEATURE_SPECS.map((spec, j) => {
      let sumDiff = 0;
      for (let b = 0; b < bg.length; b++) {
        // Counterfactual: replace feature j in instance x with background sample b[j]
        const xMinusJ = [...x];
        xMinusJ[j] = bg[b][j];
        const pWithout = active.classifier.predictProba(xMinusJ)[targetClassIdx];
        sumDiff += instanceProb - pWithout;
      }
      const phi = sumDiff / Math.max(1, bg.length);
      return { spec, j, phi };
    });

    // Additive efficiency normalization so baseExpected + sum(phi) == instanceProb
    const rawSum = rawContribs.reduce((s, c) => s + c.phi, 0);
    const targetDelta = instanceProb - baseExpected;
    const scale = Math.abs(rawSum) > 1e-5 ? targetDelta / rawSum : 1;

    const formatFeatureValue = (j: number, val: number): string => {
      switch (j) {
        case 0: return `${val} yrs`;
        case 1: return `${val} yrs`;
        case 2: return val ? 'Yes (Organophosphate)' : 'No';
        case 3: return val ? 'Yes (Carbamate)' : 'No';
        case 4: return val ? 'Yes (Pyrethroid/Herbicide)' : 'No';
        case 5: return `${val} hrs`;
        case 6: return input.exposureFrequency;
        case 7: return `${val} hrs ago`;
        case 8: return val ? 'Yes' : 'No';
        case 9: return val ? 'Yes' : 'No';
        case 10: return val ? 'Yes' : 'No';
        case 11: return `${val} / 4 items`;
        case 12: return val ? 'Yes' : 'No';
        case 13: return `${val} reported`;
        case 14: return `${val} cholinergic`;
        case 15: return val ? 'Present' : 'Absent';
        case 16: return input.symptomSeverity;
        default: return String(val);
      }
    };

    const shapContributions: ShapContribution[] = rawContribs
      .map(({ spec, j, phi }) => {
        const contribution = Number((phi * scale).toFixed(4));
        const direction: ShapContribution['direction'] =
          contribution > 0.005
            ? 'increases_risk'
            : contribution < -0.005
              ? 'decreases_risk'
              : 'neutral';
        const valText = formatFeatureValue(j, x[j]);
        const plainExplanation =
          direction === 'increases_risk'
            ? `${spec.label} (${valText}) is statistically associated with higher predicted risk (+${(contribution * 100).toFixed(1)} pts) in the trained model.`
            : direction === 'decreases_risk'
              ? `${spec.label} (${valText}) shifts the model estimate toward lower risk (${(contribution * 100).toFixed(1)} pts).`
              : `${spec.label} (${valText}) had minimal impact on this prediction.`;

        return {
          featureKey: spec.key,
          featureLabel: spec.label,
          featureValue: valText,
          contribution,
          direction,
          plainExplanation,
        };
      })
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

    const topDrivers = shapContributions.slice(0, 3).map((c) => c.featureLabel).join(', ');
    const humanSummary = `The active ${active.metrics.modelName} (${active.versionId}) classified this profile as ${predictedRisk} Risk (${(probs[predIdx] * 100).toFixed(1)}% model probability). The strongest statistical associations in this estimate were ${topDrivers}. Statistical model outputs support screening awareness only and do not establish or rule out a medical diagnosis.`;

    return {
      predictedRisk,
      probabilities: {
        Low: Number(probs[0].toFixed(4)),
        Moderate: Number(probs[1].toFixed(4)),
        High: Number(probs[2].toFixed(4)),
      },
      baseExpectedHighRisk: Number(baseExpected.toFixed(4)),
      modelName: active.metrics.modelName,
      algorithmId: active.metrics.algorithmId,
      modelVersion: active.versionId,
      datasetSource: this.datasetMeta.name,
      isSyntheticModel: this.datasetMeta.isSynthetic,
      timestamp: new Date().toISOString(),
      emergencyWarning: {
        triggered: emergencyTriggered,
        reasons: emergencyReasons,
        guidance: emergencyTriggered
          ? 'URGENT: Seek immediate emergency medical attention (Call 108 / 112 in India or local emergency services). Bring the pesticide container or label to the hospital. Do NOT induce vomiting unless explicitly instructed by a physician.'
          : 'No immediate life-threatening red-flag symptoms were selected, but monitor closely for delayed symptom onset over 24–48 hours and consult a doctor if symptoms worsen.',
      },
      shapContributions,
      humanSummary,
      modelLimitations: [
        this.datasetMeta.isSynthetic
          ? 'Trained on a synthetic academic demonstration dataset — performance does NOT prove clinical diagnostic accuracy.'
          : 'Trained on an uploaded research dataset — requires independent prospective clinical validation before medical use.',
        'A Low-risk classification never proves pesticide poisoning is absent, especially for delayed-onset compounds.',
        'Additional clinical vitals (blood pressure, SpO2, lab cholinesterase) are stored as clinical context and reviewed by physicians rather than assumed by the classifier.',
      ],
    };
  }
}

export const mlEngine = new AgroShieldMLEngine();
