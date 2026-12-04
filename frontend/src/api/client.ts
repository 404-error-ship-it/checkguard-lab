export interface CalculationStep {
  position: number;
  digit: number;
  weight: number;
  raw_product: number;
  adjusted_value: number;
  running_total: number;
  note: string;
}

export interface AlgorithmInfo {
  key: string;
  name: string;
  description: string;
  min_length: number;
  max_length: number | null;
  fixed_length: number | null;
  default_length: number;
  known_weaknesses: string[];
}

export interface ErrorTypeInfo {
  key: string;
  label: string;
  description: string;
}

export interface AlgorithmsResponse {
  algorithms: AlgorithmInfo[];
  error_types: ErrorTypeInfo[];
}

export interface ValidateResponse {
  is_valid: boolean;
  algorithm: string;
  length: number;
  detected_by: string | null;
  error_code: string | null;
  error_message: string | null;
  actual_check_digit: string | null;
  expected_check_digit: string | null;
  total_sum: number | null;
  remainder: number | null;
  steps: CalculationStep[];
  explanation: string;
}

export interface CheckDigitResponse {
  algorithm: string;
  payload_length: number;
  check_digit: string;
  complete_number: string;
  total_sum: number;
  steps: CalculationStep[];
  explanation: string;
}

export interface GenerateResponse {
  algorithm: string;
  count: number;
  length: number;
  seed: number | null;
  numbers: string[];
}

export interface SimulateResponse {
  algorithm: string;
  error_type: string;
  original_number: string;
  mutated_number: string;
  skipped: boolean;
  skip_reason: string | null;
  detected: boolean | null;
  detected_by: string | null;
  positions_affected: number[];
  change_summary: string;
  explanation: string;
}

export interface ErrorTypeStats {
  algorithm: string;
  error_type: string;
  attempted_trials: number;
  skipped_noop: number;
  effective_trials: number;
  detected_total: number;
  detected_by_check_digit: number;
  detected_by_length_check: number;
  undetected: number;
  detection_rate: number;
  check_digit_detection_rate: number;
  length_check_detection_rate: number;
  ci_95_low: number;
  ci_95_high: number;
}

export interface BulkExperimentResponse {
  experiment_id: string;
  algorithm: string;
  seed: number;
  sample_count: number;
  number_length: number;
  error_types: string[];
  per_error_type: ErrorTypeStats[];
  overall: Record<string, number>;
  sample_digest: string;
}

export interface UndetectedCase {
  error_type: string;
  positions: number[];
  original_digits: string;
  mutated_digits: string;
  reason: string;
}

export interface ExhaustiveExperimentResponse {
  experiment_id: string;
  algorithm: string;
  number_length: number;
  single_substitution: ErrorTypeStats;
  adjacent_transposition: ErrorTypeStats;
  undetected_transpositions: UndetectedCase[];
  undetected_substitutions: UndetectedCase[];
}

export interface ExperimentSummaryItem {
  id: string;
  experiment_type: string;
  algorithm: string;
  seed: number | null;
  sample_count: number;
  number_length: number;
  parameters: Record<string, unknown>;
  summary: Record<string, number>;
  per_error_type: ErrorTypeStats[];
  created_at: string;
}

export interface AnalyticsBucket {
  algorithm: string;
  error_type: string;
  experiments_count: number;
  attempted_trials: number;
  skipped_noop: number;
  effective_trials: number;
  detected_total: number;
  detected_by_check_digit: number;
  detected_by_length_check: number;
  undetected: number;
  detection_rate: number;
  check_digit_detection_rate: number;
  length_check_detection_rate: number;
}

export interface AnalyticsResponse {
  total_experiments: number;
  algorithm_filter: string | null;
  by_algorithm_and_error_type: AnalyticsBucket[];
}

export interface CategoryScoreDetail {
  error_category: string;
  detection_rate: number;
  detection_rate_pct: number;
  effective_trials: number;
  weight: number;
  normalized_weight: number;
  weighted_contribution: number;
  ci_95_low: number;
  ci_95_high: number;
}

export interface AlgorithmCompatibility {
  algorithm: string;
  algorithm_name: string;
  algorithm_version: string;
  compatible: boolean;
  resolved_length: number | null;
  reason: string;
}

export interface AlgorithmRecommendationCandidate {
  algorithm: string;
  algorithm_name: string;
  algorithm_version: string;
  rank: number | null;
  compatible: boolean;
  compatibility_reason: string;
  resolved_length: number;
  meets_requirements: boolean;
  unmet_reasons: string[];
  weighted_score: number;
  overall_detection_rate: number;
  overall_detection_rate_pct: number;
  detection_rate_by_category: Record<string, CategoryScoreDetail>;
  weight_contributions: Record<string, number>;
  benchmark_sample_size: number;
  benchmark_source: "stored" | "fresh_simulation";
  experiment_id: string | null;
  execution_time_ms: number;
  avg_validation_time_ms: number;
  limitations: string[];
}

export interface RecommendationConfidence {
  level: "high" | "moderate" | "low" | "insufficient";
  benchmark_coverage: number;
  total_effective_trials: number;
  min_category_trials: number;
  minimum_required_trials_per_category: number;
  note: string;
}

export interface RecommendResponse {
  status:
    | "recommended"
    | "no_compatible_algorithm"
    | "requirements_not_met"
    | "insufficient_evidence";
  recommended_algorithm: string | null;
  recommended_algorithm_name: string | null;
  overall_detection_score: number | null;
  ranked_algorithms: AlgorithmRecommendationCandidate[];
  incompatible_algorithms: AlgorithmCompatibility[];
  explanation: string;
  weight_impact_summary: string;
  algorithm_limitations: string[];
  recommendation_confidence: RecommendationConfidence;
  benchmark_metadata: {
    seed: number;
    requested_benchmark_size: number;
    error_categories: string[];
    importance_weights: Record<string, number>;
    stored_benchmarks_reused: number;
    total_execution_time_ms: number;
  };
  disclaimer: string;
}

export interface ConfidenceIntervalInfo {
  sample_size: number;
  successes: number;
  rate: number;
  rate_pct: number;
  ci_low: number;
  ci_high: number;
  ci_low_pct: number;
  ci_high_pct: number;
  confidence_level: number;
  method: string;
  sample_adequacy: string;
  warning: string | null;
}

export interface RepresentativeExample {
  error_category: string;
  synthetic_original: string;
  synthetic_mutated: string;
  detected: boolean;
  detected_by: string | null;
  positions_affected: number[];
  change_summary: string;
}

export interface CategoryErrorAnalysis {
  error_category: string;
  total_cases_tested: number;
  skipped_noop: number;
  effective_cases_tested: number;
  cases_detected: number;
  cases_detected_by_check_digit: number;
  cases_detected_by_length_check: number;
  cases_undetected: number;
  detection_percentage: number;
  undetected_error_percentage: number;
  check_digit_detection_percentage: number;
  length_check_detection_percentage: number;
  confidence_interval: ConfidenceIntervalInfo;
  representative_detected_examples: RepresentativeExample[];
  representative_undetected_examples: RepresentativeExample[];
}

export interface MetricsAnalyzeResponse {
  algorithm: string;
  algorithm_version: string;
  source: string;
  experiment_id: string | null;
  sample_size: number;
  number_length: number | null;
  seed: number | null;
  total_test_cases: number;
  total_valid_original_numbers: number;
  total_errors_introduced: number;
  total_errors_detected: number;
  total_errors_undetected: number;
  skipped_noop_cases: number;
  detection_rate_pct: number;
  undetected_error_rate_pct: number;
  false_acceptance_rate_pct: number;
  false_rejection_rate_pct: number;
  overall_confidence_interval: ConfidenceIntervalInfo;
  error_detection_rate_by_category: Record<string, number>;
  error_detection_rate_by_algorithm: Record<string, number>;
  per_category_analysis: CategoryErrorAnalysis[];
  execution_time_ms: number;
  avg_validation_time_ms: number;
  warnings: string[];
  disclaimer: string;
}

export interface CodePipelineStage {
  stage: string;
  summary: string;
  lines: number[];
}

export interface CodeTraceResponse {
  operation: string;
  algorithm: string;
  module_path: string;
  symbol: string;
  start_line: number;
  end_line: number;
  highlight_lines: number[];
  source: string;
  pipeline_stages: CodePipelineStage[];
}

export interface ExecutionEvent {
  id: number;
  operation:
    | "validate"
    | "compute"
    | "simulate"
    | "exhaustive"
    | "metrics"
    | "bulk"
    | "recommend"
    | "generate";
  algorithm: string;
  method: "GET" | "POST";
  endpoint: string;
  status: number;
  latencyMs: number;
  timestamp: string;
  requestPayload: unknown;
  responsePayload: unknown;
}

export interface CategoryMetric {
  total_tested: number;
  errors_detected: number;
  errors_passed: number;
  skipped_noop: number;
  detection_percentage: number;
  missed_percentage: number;
}

export interface CombinedCategoryStat extends CategoryMetric {
  error_type: string;
  label: string;
}

export interface AlgorithmCategoryComparison {
  error_type: string;
  label: string;
  luhn: CategoryMetric | null;
  ean13: CategoryMetric | null;
  winner: "luhn" | "ean13" | "tie" | null;
  delta_pct: number;
}

export interface SmartInsight {
  kind: "strength" | "weakness" | "comparison" | "recommendation";
  title: string;
  detail: string;
  metric_label: string;
}

export interface PatternAnalysisResponse {
  status: "ready" | "empty";
  source: string;
  experiments_analyzed: number;
  experiment_ids: string[];
  algorithms_compared: string[];
  categories: CombinedCategoryStat[];
  algorithm_comparison: AlgorithmCategoryComparison[];
  overall_by_algorithm: Record<string, CategoryMetric>;
  overall_winner: "luhn" | "ean13" | "tie" | null;
  insights: SmartInsight[];
}

export interface MetricsSummaryResponse {
  total_experiments: number;
  algorithm_filter: string | null;
  last_experiment_at: string | null;
  by_algorithm: Array<{
    algorithm: string;
    experiments_count: number;
    total_errors_introduced: number;
    total_errors_detected: number;
    total_errors_undetected: number;
    detection_rate_pct: number;
    undetected_error_rate_pct: number;
    false_acceptance_rate_pct: number;
    confidence_interval: ConfidenceIntervalInfo;
  }>;
  by_algorithm_and_category: Array<{
    algorithm: string;
    error_category: string;
    experiments_count: number;
    effective_trials: number;
    detected_total: number;
    undetected: number;
    detection_rate_pct: number;
    undetected_error_rate_pct: number;
    confidence_interval: ConfidenceIntervalInfo;
  }>;
  warnings: string[];
  disclaimer: string;
}

export interface CodePipelineStage {
  stage: string;
  summary: string;
  lines: number[];
}

export interface CodeTraceResponse {
  operation: string;
  algorithm: string;
  module_path: string;
  symbol: string;
  start_line: number;
  end_line: number;
  highlight_lines: number[];
  source: string;
  pipeline_stages: CodePipelineStage[];
}

export interface ExecutionEvent {
  id: number;
  operation:
    | "validate"
    | "compute"
    | "simulate"
    | "exhaustive"
    | "metrics"
    | "bulk"
    | "recommend"
    | "generate";
  algorithm: string;
  method: "GET" | "POST";
  endpoint: string;
  status: number;
  latencyMs: number;
  timestamp: string;
  requestPayload: unknown;
  responsePayload: unknown;
}

export interface CategoryMetric {
  total_tested: number;
  errors_detected: number;
  errors_passed: number;
  skipped_noop: number;
  detection_percentage: number;
  missed_percentage: number;
}

export interface CombinedCategoryStat extends CategoryMetric {
  error_type: string;
  label: string;
}

export interface AlgorithmCategoryComparison {
  error_type: string;
  label: string;
  luhn: CategoryMetric | null;
  ean13: CategoryMetric | null;
  winner: "luhn" | "ean13" | "tie" | null;
  delta_pct: number;
}

export interface SmartInsight {
  kind: "strength" | "weakness" | "comparison" | "recommendation";
  title: string;
  detail: string;
  metric_label: string;
}

export interface PatternAnalysisResponse {
  status: "ready" | "empty";
  source: string;
  experiments_analyzed: number;
  experiment_ids: string[];
  algorithms_compared: string[];
  categories: CombinedCategoryStat[];
  algorithm_comparison: AlgorithmCategoryComparison[];
  overall_by_algorithm: Record<string, CategoryMetric>;
  overall_winner: "luhn" | "ean13" | "tie" | null;
  insights: SmartInsight[];
}

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api/v1";

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // keep status fallback
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getAlgorithms: () => apiRequest<AlgorithmsResponse>("/algorithms"),
  validate: (algorithm: string, number: string) =>
    apiRequest<ValidateResponse>("/validate", {
      method: "POST",
      body: JSON.stringify({ algorithm, number }),
    }),
  computeCheckDigit: (algorithm: string, payload: string) =>
    apiRequest<CheckDigitResponse>("/check-digit", {
      method: "POST",
      body: JSON.stringify({ algorithm, payload }),
    }),
  generate: (payload: {
    algorithm: string;
    count: number;
    length?: number;
    seed?: number;
  }) =>
    apiRequest<GenerateResponse>("/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulate: (payload: {
    algorithm: string;
    original_number: string;
    error_type: string;
    position?: number;
    replacement_digit?: string;
    seed?: number;
  }) =>
    apiRequest<SimulateResponse>("/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runBulkExperiment: (payload: {
    algorithm: string;
    sample_count: number;
    length?: number;
    error_types?: string[];
    seed: number;
  }) =>
    apiRequest<BulkExperimentResponse>("/experiments/bulk", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runExhaustiveExperiment: (payload: { algorithm: string; number: string }) =>
    apiRequest<ExhaustiveExperimentResponse>("/experiments/exhaustive", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listExperiments: (limit = 25) =>
    apiRequest<{ experiments: ExperimentSummaryItem[]; count: number }>(
      `/experiments?limit=${limit}`
    ),
  getAnalytics: (algorithm?: string) =>
    apiRequest<AnalyticsResponse>(
      algorithm ? `/analytics?algorithm=${encodeURIComponent(algorithm)}` : "/analytics"
    ),
  getReportUrl: (experimentId: string, format: "json" | "csv") =>
    `${API_BASE}/reports/${encodeURIComponent(experimentId)}?format=${format}`,
  recommend: (payload: {
    identifier_format: string;
    number_length?: number;
    error_categories?: string[];
    importance_weights?: Record<string, number>;
    min_detection_rate?: number;
    max_avg_validation_ms?: number;
    benchmark_size: number;
    seed: number;
    use_stored_benchmarks?: boolean;
    persist_benchmarks?: boolean;
  }) =>
    apiRequest<RecommendResponse>("/recommend", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  analyzeMetrics: (payload: {
    algorithm?: string;
    experiment_id?: string;
    error_categories?: string[];
    sample_size: number;
    number_length?: number;
    seed: number;
    persist?: boolean;
  }) =>
    apiRequest<MetricsAnalyzeResponse>("/metrics/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMetricsSummary: (algorithm?: string) =>
    apiRequest<MetricsSummaryResponse>(
      algorithm
        ? `/metrics/summary?algorithm=${encodeURIComponent(algorithm)}`
        : "/metrics/summary"
    ),
  getCodeTrace: (operation: string, algorithm?: string) =>
    apiRequest<CodeTraceResponse>(
      `/code-trace?operation=${encodeURIComponent(operation)}&algorithm=${encodeURIComponent(
        algorithm || "luhn"
      )}`
    ),
  getPatternSummary: (limit = 50) =>
    apiRequest<PatternAnalysisResponse>(`/patterns/summary?limit=${limit}`),
  analyzePatterns: (payload: {
    algorithms?: string[];
    sample_count: number;
    number_length?: number;
    error_categories?: string[];
    seed: number;
    persist?: boolean;
  }) =>
    apiRequest<PatternAnalysisResponse>("/patterns/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
