/**
 * Lightweight Levenberg-Marquardt Nonlinear Least-Squares Solver
 * 
 * Optimized for small parameter sets (3-5 variables) and limited data points (N=15).
 * Pure JavaScript implementation with no external dependencies.
 */

export function solveLM(options) {
    const {
        fn,            // Residual function: (params) => number[]
        initialParams, // Initial guess: number[]
        lowerBounds,   // Optional: number[]
        upperBounds,   // Optional: number[]
        maxIter = 50,
        epsilon = 1e-6,
        regularization = null // Optional: { lambda, priors }
    } = options;

    if (!Array.isArray(initialParams) || initialParams.length === 0) {
        return Array.isArray(initialParams) ? [...initialParams] : [];
    }

    let p = initialParams.map((val, j) => clampToBounds(val, j, lowerBounds, upperBounds));
    if (!p.every(Number.isFinite)) {
        return p;
    }

    let lambda = 0.001; // Damping factor
    const n = p.length;
    const delta = 1e-7;

    for (let iter = 0; iter < maxIter; iter++) {
        // Compute residuals
        const r = evaluateResiduals(fn, p, regularization, n);
        if (!r || !r.every(Number.isFinite)) break;

        const m = r.length;
        const currentCost = r.reduce((sum, ri) => sum + ri * ri, 0);
        if (!Number.isFinite(currentCost)) break;

        // Approximate Jacobian using box-clamped finite differences
        const J = Array.from({ length: m }, () => new Array(n).fill(0));
        for (let j = 0; j < n; j++) {
            const pj = p[j];
            const { perturbed, step } = computeFiniteDiffStep(pj, delta, j, lowerBounds, upperBounds);
            if (step === 0) continue;

            p[j] = perturbed;
            const rStep = evaluateResiduals(fn, p, regularization, n);
            p[j] = pj; // Backtrack

            if (!rStep || rStep.length !== m) continue;
            for (let i = 0; i < m; i++) {
                const deriv = (rStep[i] - r[i]) / step;
                if (Number.isFinite(deriv)) {
                    J[i][j] = deriv;
                }
            }
        }

        // Compute J^T * J (Hessian approximation) and J^T * r (Gradient)
        const H = Array.from({ length: n }, () => new Array(n).fill(0));
        const g = new Array(n).fill(0);
        for (let j = 0; j < n; j++) {
            for (let k = 0; k < n; k++) {
                for (let i = 0; i < m; i++) {
                    H[j][k] += J[i][j] * J[i][k];
                }
            }
            for (let i = 0; i < m; i++) {
                g[j] += J[i][j] * r[i];
            }
        }

        // Levenberg-Marquardt Damping
        for (let j = 0; j < n; j++) {
            H[j][j] += lambda * (H[j][j] || 1);
        }

        // Projected-Gradient / Active-Set Bound Handling:
        // Decouple parameters pinned at an active bound so free parameters can still step.
        for (let j = 0; j < n; j++) {
            const atLower = lowerBounds && Number.isFinite(lowerBounds[j]) && p[j] <= lowerBounds[j] + 1e-12 && g[j] > 0;
            const atUpper = upperBounds && Number.isFinite(upperBounds[j]) && p[j] >= upperBounds[j] - 1e-12 && g[j] < 0;
            if (atLower || atUpper) {
                for (let k = 0; k < n; k++) {
                    H[j][k] = 0;
                    H[k][j] = 0;
                }
                H[j][j] = 1;
                g[j] = 0;
            }
        }

        // Solve H * deltaP = -g using Gaussian elimination (Small n = fast)
        const dp = solveLinearSystem(H, g.map(gi => -gi));
        if (!dp.every(Number.isFinite)) {
            lambda = Math.min(lambda * 10, 1e30);
            continue;
        }

        // Evaluate trial step
        const nextP = p.map((pj, j) => clampToBounds(pj + dp[j], j, lowerBounds, upperBounds));
        if (!nextP.every(Number.isFinite)) {
            lambda = Math.min(lambda * 10, 1e30);
            continue;
        }

        const nextR = evaluateResiduals(fn, nextP, regularization, n);
        const hasValidResiduals = Array.isArray(nextR) && nextR.every(Number.isFinite);
        const nextCost = hasValidResiduals
            ? nextR.reduce((sum, ri) => sum + ri * ri, 0)
            : NaN;

        if (hasValidResiduals && Number.isFinite(nextCost) && nextCost < currentCost) {
            // Improvement! Decrease lambda and accept step
            lambda = Math.max(lambda / 10, 1e-15);
            p = nextP;
            if (currentCost - nextCost < epsilon) break;
        } else {
            // Worse or non-finite residual/cost! Reject trial step and increase lambda
            lambda = Math.min(lambda * 10, 1e30);
        }
    }

    return p;
}

/**
 * Clamp a single parameter to optional lower/upper box bounds.
 */
function clampToBounds(val, idx, lowerBounds, upperBounds) {
    let v = val;
    if (lowerBounds && Number.isFinite(lowerBounds[idx])) v = Math.max(lowerBounds[idx], v);
    if (upperBounds && Number.isFinite(upperBounds[idx])) v = Math.min(upperBounds[idx], v);
    return v;
}

/**
 * Compute a box-feasible finite-difference perturbation around pj.
 */
function computeFiniteDiffStep(pj, delta, idx, lowerBounds, upperBounds) {
    const lb = (lowerBounds && Number.isFinite(lowerBounds[idx])) ? lowerBounds[idx] : -Infinity;
    const ub = (upperBounds && Number.isFinite(upperBounds[idx])) ? upperBounds[idx] : Infinity;

    let perturbed = pj + delta;
    if (perturbed > ub) {
        perturbed = pj - delta;
        if (perturbed < lb) {
            perturbed = (ub - pj > pj - lb) ? ub : lb;
        }
    } else if (perturbed < lb) {
        perturbed = Math.min(ub, lb);
    }

    return { perturbed, step: perturbed - pj };
}

/**
 * Evaluate model residuals and append optional Tikhonov prior residuals.
 */
function evaluateResiduals(fn, params, regularization, n) {
    const raw = fn(params);
    if (!Array.isArray(raw)) return null;
    if (!regularization) return raw;
    const out = raw.slice();
    const { lambda: regLambda, priors } = regularization;
    const sqrtLambda = Math.sqrt(regLambda);
    for (let i = 0; i < n; i++) {
        out.push(sqrtLambda * (params[i] - priors[i]));
    }
    return out;
}

/**
 * Basic Gaussian elimination for small dense matrices
 */
function solveLinearSystem(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
        // Pivot selection
        let max = Math.abs(A[i][i]);
        let maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > max) {
                max = Math.abs(A[k][i]);
                maxRow = k;
            }
        }

        // Swap rows
        for (let k = i; k < n; k++) {
            const tmp = A[maxRow][k];
            A[maxRow][k] = A[i][k];
            A[i][k] = tmp;
        }
        const tmp = b[maxRow];
        b[maxRow] = b[i];
        b[i] = tmp;

        // Eliminate
        for (let k = i + 1; k < n; k++) {
            const factor = A[k][i] / (A[i][i] || 1e-12);
            b[k] -= factor * b[i];
            for (let j = i; j < n; j++) {
                A[k][j] -= factor * A[i][j];
            }
        }
    }

    // Back substitution
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
        let sum = 0;
        for (let j = i + 1; j < n; j++) {
            sum += A[i][j] * x[j];
        }
        x[i] = (b[i] - sum) / (A[i][i] || 1e-12);
    }
    return x;
}
