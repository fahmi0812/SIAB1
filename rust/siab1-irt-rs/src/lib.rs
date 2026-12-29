#![forbid(unsafe_code)]
//! Pure Rust 2PL Joint Maximum Likelihood (JML) IRT solver matching SIAB1 `irt_analysis.py`.

use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use thiserror::Error;

pub const A_MIN: f64 = 0.1;
pub const A_MAX: f64 = 3.0;
pub const B_MIN: f64 = -4.0;
pub const B_MAX: f64 = 4.0;
pub const THETA_MIN: f64 = -4.0;
pub const THETA_MAX: f64 = 4.0;
const PROB_MIN: f64 = 1e-10;
const PROB_MAX: f64 = 1.0 - 1e-10;
const EXP_MIN: f64 = -700.0;
const EXP_MAX: f64 = 700.0;
const MIN_VALID_RESPONSES: usize = 5;
const MAX_JML_ITERATIONS: usize = 20;
const CONVERGENCE_TOL: f64 = 0.01;

#[derive(Debug, Error)]
pub enum IrtError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("thread pool error: {0}")]
    ThreadPool(#[from] rayon::ThreadPoolBuildError),
    #[error("invalid response matrix: {0}")]
    InvalidMatrix(String),
    #[error("invalid argument: {0}")]
    InvalidArgument(String),
}

/// Human-readable interpretation matching `ItemParameters.interpretation` in SIAB1 `irt_analysis.py`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemInterpretation {
    pub discrimination: Cow<'static, str>,
    pub difficulty: Cow<'static, str>,
    pub recommendation: Cow<'static, str>,
}

/// Estimated 2PL IRT parameters for a single question item.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ItemParameters {
    pub question_id: usize,
    pub discrimination: f64,
    pub difficulty: f64,
    pub correct_count: usize,
    pub total_responses: usize,
    pub ctt_difficulty: f64,
    pub discrimination_label: Cow<'static, str>,
    pub difficulty_label: Cow<'static, str>,
    pub recommendation: Cow<'static, str>,
}

impl ItemParameters {
    pub fn from_estimates(
        question_id: usize,
        discrimination: f64,
        difficulty: f64,
        correct_count: usize,
        total_responses: usize,
    ) -> Self {
        let ctt = if total_responses == 0 {
            0.0
        } else {
            correct_count as f64 / total_responses as f64
        };
        let interp = interpret_item(discrimination, difficulty, ctt);
        Self {
            question_id,
            discrimination,
            difficulty,
            correct_count,
            total_responses,
            ctt_difficulty: ctt,
            discrimination_label: interp.discrimination,
            difficulty_label: interp.difficulty,
            recommendation: interp.recommendation,
        }
    }
}

/// Exact interpretation labels matching `SIAB1/app/core/irt_analysis.py:40-79`.
pub fn interpret_item(
    discrimination: f64,
    difficulty: f64,
    ctt_difficulty: f64,
) -> ItemInterpretation {
    let disc_label = if discrimination < 0.5 {
        "Poor - Item does not differentiate well"
    } else if discrimination < 1.0 {
        "Moderate - Acceptable discrimination"
    } else if discrimination < 1.5 {
        "Good - Clear differentiation"
    } else {
        "Excellent - Very high discrimination"
    };

    let diff_label = if difficulty < -2.0 {
        "Very Easy"
    } else if difficulty < -1.0 {
        "Easy"
    } else if difficulty < 1.0 {
        "Moderate"
    } else if difficulty < 2.0 {
        "Difficult"
    } else {
        "Very Difficult"
    };

    let recommendation = if discrimination < 0.5 {
        "REVISE: Item has poor discrimination. Consider rewriting or removing."
    } else if discrimination < 0.0 || ctt_difficulty > 0.95 {
        "REVIEW: Item may be too easy or has issues."
    } else if ctt_difficulty < 0.2 {
        "REVIEW: Item may be too difficult."
    } else {
        "KEEP: Item performs well."
    };

    ItemInterpretation {
        discrimination: Cow::Borrowed(disc_label),
        difficulty: Cow::Borrowed(diff_label),
        recommendation: Cow::Borrowed(recommendation),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IrtEstimationResult {
    pub n_students: usize,
    pub n_items: usize,
    pub iterations: usize,
    pub converged: bool,
    pub items: Vec<ItemParameters>,
}

/// Input payload schema for the IRT solver.
#[derive(Debug, Clone, Deserialize)]
pub struct IrtMatrixInput {
    pub response_matrix: Vec<Vec<Option<f64>>>,
    #[serde(default)]
    pub threads: Option<usize>,
}

/// Wave 1 Deep Module: Two-Parameter Logistic (2PL) Joint Maximum Likelihood solver.
#[derive(Debug, Default, Clone, Copy)]
pub struct Irt2plJmlSolver;

impl Irt2plJmlSolver {
    /// Estimate item parameters (`a`, `b`, CTT difficulty, and interpretation labels)
    /// using Joint Maximum Likelihood matching `TwoParameterLogisticIRT.estimate_item_parameters`.
    pub fn estimate_item_parameters(
        response_matrix: &[Vec<Option<f64>>],
        threads: Option<usize>,
    ) -> Result<IrtEstimationResult, IrtError> {
        let n_students = response_matrix.len();
        if n_students == 0 {
            return Ok(IrtEstimationResult {
                n_students: 0,
                n_items: 0,
                iterations: 0,
                converged: true,
                items: Vec::new(),
            });
        }

        let n_items = response_matrix[0].len();
        for (i, row) in response_matrix.iter().enumerate() {
            if row.len() != n_items {
                return Err(IrtError::InvalidMatrix(format!(
                    "row {i} has length {}, expected {n_items}",
                    row.len()
                )));
            }
        }
        if n_items == 0 {
            return Ok(IrtEstimationResult {
                n_students,
                n_items: 0,
                iterations: 0,
                converged: true,
                items: Vec::new(),
            });
        }

        let mut item_valid: Vec<Vec<(usize, f64)>> = vec![Vec::new(); n_items];
        let mut item_correct: Vec<usize> = vec![0; n_items];
        let mut student_valid: Vec<Vec<(usize, f64)>> = vec![Vec::new(); n_students];
        let mut raw_scores: Vec<Option<f64>> = Vec::with_capacity(n_students);

        for (i, row) in response_matrix.iter().enumerate() {
            let mut sum = 0.0f64;
            let mut count = 0usize;
            for (j, cell) in row.iter().enumerate() {
                if let Some(val) = cell.filter(|v| v.is_finite()) {
                    item_valid[j].push((i, val));
                    student_valid[i].push((j, val));
                    if val >= 0.5 {
                        item_correct[j] += 1;
                    }
                    sum += val;
                    count += 1;
                }
            }
            if count > 0 {
                raw_scores.push(Some(sum / count as f64));
            } else {
                raw_scores.push(None);
            }
        }

        // Initialize theta = (raw - nanmean) / (nanstd_ddof0 + 0.01); all-NaN student -> 0.0.
        let mut theta = initialize_theta(&raw_scores);

        let run_solver = |theta: &mut Vec<f64>, parallel: bool| -> (Vec<(f64, f64)>, usize, bool) {
            let mut item_ab: Vec<(f64, f64)> = vec![(1.0, 0.0); n_items];
            let mut iterations = 0usize;
            let mut converged = false;

            for iter in 0..MAX_JML_ITERATIONS {
                iterations = iter + 1;

                // E-step: estimate (a_j, b_j) for each item given current theta.
                if parallel {
                    item_ab = (0..n_items)
                        .into_par_iter()
                        .map(|j| estimate_single_item(&item_valid[j], theta))
                        .collect();
                } else {
                    for j in 0..n_items {
                        item_ab[j] = estimate_single_item(&item_valid[j], theta);
                    }
                }

                // M-step: estimate theta_i for each student given current (a_j, b_j).
                let new_theta: Vec<f64> = if parallel {
                    (0..n_students)
                        .into_par_iter()
                        .map(|i| estimate_single_ability(&student_valid[i], &item_ab))
                        .collect()
                } else {
                    (0..n_students)
                        .map(|i| estimate_single_ability(&student_valid[i], &item_ab))
                        .collect()
                };

                let max_diff = new_theta
                    .iter()
                    .zip(theta.iter())
                    .map(|(new_t, old_t)| (new_t - old_t).abs())
                    .fold(0.0f64, f64::max);

                if max_diff < CONVERGENCE_TOL {
                    converged = true;
                    break;
                }

                *theta = new_theta;
            }

            (item_ab, iterations, converged)
        };

        let (item_ab, iterations, converged) = match threads {
            Some(1) => run_solver(&mut theta, false),
            Some(n) if n > 1 => {
                let pool = rayon::ThreadPoolBuilder::new().num_threads(n).build()?;
                pool.install(|| run_solver(&mut theta, true))
            }
            _ => run_solver(&mut theta, true),
        };

        let items = (0..n_items)
            .map(|j| {
                let (a, b) = item_ab[j];
                ItemParameters::from_estimates(j, a, b, item_correct[j], item_valid[j].len())
            })
            .collect();

        Ok(IrtEstimationResult {
            n_students,
            n_items,
            iterations,
            converged,
            items,
        })
    }
}

#[inline]
fn round3(x: f64) -> f64 {
    let rounded = (x * 1000.0).round_ties_even() / 1000.0;
    if rounded == 0.0 { 0.0 } else { rounded }
}

#[inline]
fn prob_raw(theta: f64, a: f64, b: f64) -> f64 {
    let exponent = (-a * (theta - b)).clamp(EXP_MIN, EXP_MAX);
    1.0 / (1.0 + exponent.exp())
}

fn initialize_theta(raw_scores: &[Option<f64>]) -> Vec<f64> {
    let mut sum = 0.0f64;
    let mut count = 0usize;
    for score in raw_scores.iter().flatten() {
        sum += *score;
        count += 1;
    }

    if count == 0 {
        return vec![0.0; raw_scores.len()];
    }

    let mean = sum / count as f64;
    let mut var_sum = 0.0f64;
    for score in raw_scores.iter().flatten() {
        let diff = *score - mean;
        var_sum += diff * diff;
    }
    let std_ddof0 = (var_sum / count as f64).sqrt();
    let denom = std_ddof0 + 0.01;

    raw_scores
        .iter()
        .map(|opt| match opt {
            Some(r) => (*r - mean) / denom,
            None => 0.0,
        })
        .collect()
}

fn item_nll(a: f64, b: f64, valid: &[(usize, f64)], theta: &[f64]) -> f64 {
    let mut ll = 0.0f64;
    for &(student_idx, y) in valid {
        let p = prob_raw(theta[student_idx], a, b).clamp(PROB_MIN, PROB_MAX);
        ll += y * p.ln() + (1.0 - y) * (1.0 - p).ln();
    }
    -ll
}

struct ItemEval {
    nll: f64,
    grad: [f64; 2],
    hess: [[f64; 2]; 2],
    fisher: [[f64; 2]; 2],
}

fn item_nll_grad_hess(a: f64, b: f64, valid: &[(usize, f64)], theta: &[f64]) -> ItemEval {
    let mut ll = 0.0f64;
    let mut ga = 0.0f64;
    let mut gb = 0.0f64;
    let mut faa = 0.0f64;
    let mut fab = 0.0f64;
    let mut fbb = 0.0f64;
    let mut hab = 0.0f64;

    for &(student_idx, y) in valid {
        let dt = theta[student_idx] - b;
        let p_u = prob_raw(theta[student_idx], a, b);
        let p = p_u.clamp(PROB_MIN, PROB_MAX);
        ll += y * p.ln() + (1.0 - y) * (1.0 - p).ln();

        if p_u > PROB_MIN && p_u < PROB_MAX {
            let r = p_u - y;
            let w = p_u * (1.0 - p_u);
            ga += r * dt;
            gb += -a * r;
            faa += w * dt * dt;
            fab += -a * w * dt;
            fbb += a * a * w;
            hab += -a * w * dt - r;
        }
    }

    ItemEval {
        nll: -ll,
        grad: [ga, gb],
        hess: [[faa, hab], [hab, fbb]],
        fisher: [[faa, fab], [fab, fbb]],
    }
}

fn solve_2x2_descent(m: [[f64; 2]; 2], g: [f64; 2]) -> Option<[f64; 2]> {
    let det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
    if m[0][0] <= 1e-12 || det <= 1e-12 * m[0][0] * m[1][1].max(1e-12) {
        return None;
    }
    let da = -(m[1][1] * g[0] - m[0][1] * g[1]) / det;
    let db = -(-m[1][0] * g[0] + m[0][0] * g[1]) / det;
    if da.is_finite() && db.is_finite() {
        Some([da, db])
    } else {
        None
    }
}

fn projected_armijo_2d(
    a: f64,
    b: f64,
    f: f64,
    g: [f64; 2],
    d: [f64; 2],
    valid: &[(usize, f64)],
    theta: &[f64],
) -> Option<(f64, f64, f64)> {
    let mut alpha = 1.0f64;
    for _ in 0..40 {
        let a_new = (a + alpha * d[0]).clamp(A_MIN, A_MAX);
        let b_new = (b + alpha * d[1]).clamp(B_MIN, B_MAX);
        let da_act = a_new - a;
        let db_act = b_new - b;
        if da_act.abs() < 1e-15 && db_act.abs() < 1e-15 {
            return None;
        }
        let dir = g[0] * da_act + g[1] * db_act;
        if dir >= 0.0 {
            alpha *= 0.5;
            continue;
        }
        let f_new = item_nll(a_new, b_new, valid, theta);
        if f_new <= f + 1e-4 * dir {
            return Some((a_new, b_new, f_new));
        }
        alpha *= 0.5;
    }
    None
}

/// Active-set projected damped Newton / Fisher-scoring MLE for `(a, b) in [0.1, 3.0] x [-4.0, 4.0]`.
/// Cold start `x0 = [1.0, 0.0]` and 3-decimal rounding match SIAB1 `irt_analysis.py`.
fn estimate_single_item(valid: &[(usize, f64)], theta: &[f64]) -> (f64, f64) {
    if valid.len() < MIN_VALID_RESPONSES {
        return (1.0, 0.0);
    }

    let mut a = 1.0f64;
    let mut b = 0.0f64;

    for _ in 0..100 {
        let ItemEval {
            nll: f,
            grad: g,
            hess,
            fisher,
        } = item_nll_grad_hess(a, b, valid, theta);

        let pg_a = a - (a - g[0]).clamp(A_MIN, A_MAX);
        let pg_b = b - (b - g[1]).clamp(B_MIN, B_MAX);
        if pg_a.abs().max(pg_b.abs()) < 1e-9 {
            break;
        }

        let a_active = (a <= A_MIN + 1e-12 && g[0] > 0.0) || (a >= A_MAX - 1e-12 && g[0] < 0.0);
        let b_active = (b <= B_MIN + 1e-12 && g[1] > 0.0) || (b >= B_MAX - 1e-12 && g[1] < 0.0);
        if a_active && b_active {
            break;
        }

        let dir = if a_active {
            let denom = hess[1][1].max(fisher[1][1]).max(1e-6);
            [0.0, -g[1] / denom]
        } else if b_active {
            let denom = hess[0][0].max(fisher[0][0]).max(1e-6);
            [-g[0] / denom, 0.0]
        } else {
            let newton_dir = solve_2x2_descent(hess, g).filter(|d| {
                let slope = g[0] * d[0] + g[1] * d[1];
                let gn = (g[0] * g[0] + g[1] * g[1]).sqrt();
                let dn = (d[0] * d[0] + d[1] * d[1]).sqrt();
                slope < -1e-10 * gn * dn
            });

            if let Some(d) = newton_dir {
                d
            } else {
                let damp = 1e-6 * (fisher[0][0] + fisher[1][1]).max(1.0);
                let reg_fisher = [
                    [fisher[0][0] + damp, fisher[0][1]],
                    [fisher[1][0], fisher[1][1] + damp],
                ];
                solve_2x2_descent(reg_fisher, g).unwrap_or([-g[0], -g[1]])
            }
        };

        let next = projected_armijo_2d(a, b, f, g, dir, valid, theta)
            .or_else(|| projected_armijo_2d(a, b, f, g, [-g[0], -g[1]], valid, theta));

        let Some((a_new, b_new, f_new)) = next else {
            break;
        };

        let step_norm = (a_new - a).abs().max((b_new - b).abs());
        let f_diff = (f - f_new).abs();
        a = a_new;
        b = b_new;

        if step_norm < 1e-10 && f_diff < 1e-12 {
            break;
        }
    }

    (round3(a), round3(b))
}

fn student_nll(theta: f64, valid: &[(usize, f64)], item_ab: &[(f64, f64)]) -> f64 {
    let mut ll = 0.0f64;
    for &(item_idx, y) in valid {
        let (a, b) = item_ab[item_idx];
        let p = prob_raw(theta, a, b).clamp(PROB_MIN, PROB_MAX);
        ll += y * p.ln() + (1.0 - y) * (1.0 - p).ln();
    }
    -ll
}

fn student_nll_grad_hess(
    theta: f64,
    valid: &[(usize, f64)],
    item_ab: &[(f64, f64)],
) -> (f64, f64, f64) {
    let mut ll = 0.0f64;
    let mut g = 0.0f64;
    let mut h = 0.0f64;
    for &(item_idx, y) in valid {
        let (a, b) = item_ab[item_idx];
        let p_u = prob_raw(theta, a, b);
        let p = p_u.clamp(PROB_MIN, PROB_MAX);
        ll += y * p.ln() + (1.0 - y) * (1.0 - p).ln();
        if p_u > PROB_MIN && p_u < PROB_MAX {
            g += a * (p_u - y);
            h += a * a * p_u * (1.0 - p_u);
        }
    }
    (-ll, g, h)
}

/// 1D strictly-convex projected damped Newton MLE for `theta in [-4.0, 4.0]`.
/// Cold start `x0 = 0.0` and 3-decimal rounding match SIAB1 `irt_analysis.py`.
fn estimate_single_ability(valid: &[(usize, f64)], item_ab: &[(f64, f64)]) -> f64 {
    if valid.is_empty() {
        return 0.0;
    }

    let mut theta = 0.0f64;
    for _ in 0..60 {
        let (f, g, h) = student_nll_grad_hess(theta, valid, item_ab);
        if (theta <= THETA_MIN + 1e-12 && g >= 0.0)
            || (theta >= THETA_MAX - 1e-12 && g <= 0.0)
            || g.abs() < 1e-9
        {
            break;
        }

        let dir = if h > 1e-12 { -g / h } else { -g };
        let mut alpha = 1.0f64;
        let mut updated = None;
        for _ in 0..40 {
            let t_new = (theta + alpha * dir).clamp(THETA_MIN, THETA_MAX);
            let dt = t_new - theta;
            if dt.abs() < 1e-15 {
                break;
            }
            let f_new = student_nll(t_new, valid, item_ab);
            if f_new <= f + 1e-4 * g * dt {
                updated = Some((t_new, f_new));
                break;
            }
            alpha *= 0.5;
        }

        let Some((t_new, f_new)) = updated else {
            break;
        };
        let step = (t_new - theta).abs();
        let f_diff = (f - f_new).abs();
        theta = t_new;
        if step < 1e-10 && f_diff < 1e-12 {
            break;
        }
    }

    round3(theta)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;

    #[test]
    fn handles_edge_cases_lt5_zero_all_correct_and_all_wrong() {
        // 10 students x 4 items:
        // item 0: 3 valid responses (< 5) -> a=1.0, b=0.0
        // item 1: 0 valid responses -> a=1.0, b=0.0, ctt=0.0
        // item 2: all correct (10/10) -> easy (b near -4.0), REVIEW
        // item 3: all wrong (0/10) -> very difficult (b near +4.0), REVIEW
        let mut matrix = vec![vec![None; 4]; 10];
        for (i, row) in matrix.iter_mut().enumerate() {
            if i < 3 {
                row[0] = Some(if i % 2 == 0 { 1.0 } else { 0.0 });
            }
            row[1] = None;
            row[2] = Some(1.0);
            row[3] = Some(0.0);
        }

        let res = Irt2plJmlSolver::estimate_item_parameters(&matrix, Some(1)).unwrap();
        assert_eq!(res.n_students, 10);
        assert_eq!(res.n_items, 4);

        let item0 = &res.items[0];
        assert_eq!(item0.discrimination, 1.0);
        assert_eq!(item0.difficulty, 0.0);
        assert_eq!(item0.total_responses, 3);
        assert_eq!(item0.correct_count, 2);

        let item1 = &res.items[1];
        assert_eq!(item1.discrimination, 1.0);
        assert_eq!(item1.difficulty, 0.0);
        assert_eq!(item1.total_responses, 0);
        assert_eq!(item1.ctt_difficulty, 0.0);
        assert_eq!(item1.recommendation, "REVIEW: Item may be too difficult.");

        let item2 = &res.items[2];
        assert!((A_MIN..=A_MAX).contains(&item2.discrimination));
        assert!(item2.difficulty <= -2.0, "all-correct should be Very Easy");
        assert_eq!(item2.difficulty_label, "Very Easy");
        assert_eq!(item2.ctt_difficulty, 1.0);
        assert_eq!(
            item2.recommendation,
            "REVIEW: Item may be too easy or has issues."
        );

        let item3 = &res.items[3];
        assert!((A_MIN..=A_MAX).contains(&item3.discrimination));
        assert!(
            item3.difficulty >= 2.0,
            "all-wrong should be Very Difficult"
        );
        assert_eq!(item3.difficulty_label, "Very Difficult");
        assert_eq!(item3.ctt_difficulty, 0.0);
        assert_eq!(item3.recommendation, "REVIEW: Item may be too difficult.");
    }

    #[test]
    fn exact_interpretation_labels_match_python() {
        let rev = interpret_item(0.49, 0.0, 0.5);
        assert_eq!(rev.discrimination, "Poor - Item does not differentiate well");
        assert_eq!(rev.difficulty, "Moderate");
        assert_eq!(
            rev.recommendation,
            "REVISE: Item has poor discrimination. Consider rewriting or removing."
        );

        let mod_easy = interpret_item(0.8, -1.5, 0.8);
        assert_eq!(
            mod_easy.discrimination,
            "Moderate - Acceptable discrimination"
        );
        assert_eq!(mod_easy.difficulty, "Easy");
        assert_eq!(mod_easy.recommendation, "KEEP: Item performs well.");

        let good_diff = interpret_item(1.2, 1.5, 0.15);
        assert_eq!(good_diff.discrimination, "Good - Clear differentiation");
        assert_eq!(good_diff.difficulty, "Difficult");
        assert_eq!(good_diff.recommendation, "REVIEW: Item may be too difficult.");

        let exc = interpret_item(2.1, -2.5, 0.98);
        assert_eq!(exc.discrimination, "Excellent - Very high discrimination");
        assert_eq!(exc.difficulty, "Very Easy");
        assert_eq!(
            exc.recommendation,
            "REVIEW: Item may be too easy or has issues."
        );
    }

    #[test]
    fn fixture_50x20_converges_within_bounds_and_matches_single_vs_multi_thread() {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../fixtures/siab1/irt_matrix_50x20.json");
        if !path.exists() {
            return;
        }
        let raw = fs::read_to_string(&path).unwrap();
        let input: IrtMatrixInput = serde_json::from_str(&raw).unwrap();

        let single =
            Irt2plJmlSolver::estimate_item_parameters(&input.response_matrix, Some(1)).unwrap();
        let multi =
            Irt2plJmlSolver::estimate_item_parameters(&input.response_matrix, Some(2)).unwrap();

        assert_eq!(single.n_students, 50);
        assert_eq!(single.n_items, 20);
        assert_eq!(
            single.items, multi.items,
            "rayon threads must be deterministic"
        );

        assert_eq!(single.items[0].total_responses, 3);
        assert_eq!(single.items[0].discrimination, 1.0);
        assert_eq!(single.items[0].difficulty, 0.0);

        assert_eq!(single.items[1].total_responses, 0);
        assert_eq!(single.items[1].discrimination, 1.0);
        assert_eq!(single.items[1].difficulty, 0.0);

        assert_eq!(single.items[2].ctt_difficulty, 1.0);
        assert!(single.items[2].difficulty <= -2.0);

        assert_eq!(single.items[3].ctt_difficulty, 0.0);
        assert!(single.items[3].difficulty >= 2.0);

        for item in &single.items {
            assert!(
                (A_MIN..=A_MAX).contains(&item.discrimination),
                "a out of bounds: {}",
                item.discrimination
            );
            assert!(
                (B_MIN..=B_MAX).contains(&item.difficulty),
                "b out of bounds: {}",
                item.difficulty
            );
        }
    }

    #[test]
    fn all_nan_students_and_500x50_fixture_remain_finite_and_bounded() {
        let all_nan = vec![vec![None; 5]; 8];
        let res_nan = Irt2plJmlSolver::estimate_item_parameters(&all_nan, Some(1)).unwrap();
        assert_eq!(res_nan.items.len(), 5);
        for item in &res_nan.items {
            assert_eq!(item.discrimination, 1.0);
            assert_eq!(item.difficulty, 0.0);
            assert!(item.ctt_difficulty.is_finite());
        }

        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../fixtures/siab1/irt_matrix_500x50.json");
        if !path.exists() {
            return;
        }
        let raw = fs::read_to_string(&path).unwrap();
        let input: IrtMatrixInput = serde_json::from_str(&raw).unwrap();
        let res =
            Irt2plJmlSolver::estimate_item_parameters(&input.response_matrix, Some(2)).unwrap();
        assert_eq!(res.n_students, 500);
        assert_eq!(res.n_items, 50);
        for item in &res.items {
            assert!(item.discrimination.is_finite());
            assert!(item.difficulty.is_finite());
            assert!((A_MIN..=A_MAX).contains(&item.discrimination));
            assert!((B_MIN..=B_MAX).contains(&item.difficulty));
        }

        let golden_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../fixtures/siab1/irt_golden_500x50.json");
        if golden_path.exists() {
            let golden_raw = fs::read_to_string(&golden_path).unwrap();
            let golden: serde_json::Value = serde_json::from_str(&golden_raw).unwrap();
            let golden_items = golden["items"].as_array().unwrap();
            assert_eq!(res.items.len(), golden_items.len());
            for (ri, gi) in res.items.iter().zip(golden_items.iter()) {
                let ga = gi["discrimination"].as_f64().unwrap();
                let gb = gi["difficulty"].as_f64().unwrap();
                let gctt = gi["ctt_difficulty"].as_f64().unwrap();
                assert!(
                    (ri.discrimination - ga).abs() <= 5e-3,
                    "qid={} a drift {} vs {}",
                    ri.question_id,
                    ri.discrimination,
                    ga
                );
                assert!(
                    (ri.difficulty - gb).abs() <= 5e-3,
                    "qid={} b drift {} vs {}",
                    ri.question_id,
                    ri.difficulty,
                    gb
                );
                assert!(
                    (ri.ctt_difficulty - gctt).abs() <= 1e-12,
                    "qid={} ctt drift {} vs {}",
                    ri.question_id,
                    ri.ctt_difficulty,
                    gctt
                );
                assert_eq!(
                    ri.discrimination_label.as_ref(),
                    gi["interpretation"]["discrimination"].as_str().unwrap()
                );
                assert_eq!(
                    ri.difficulty_label.as_ref(),
                    gi["interpretation"]["difficulty"].as_str().unwrap()
                );
                assert_eq!(
                    ri.recommendation.as_ref(),
                    gi["interpretation"]["recommendation"].as_str().unwrap()
                );
            }
        }
    }
}
