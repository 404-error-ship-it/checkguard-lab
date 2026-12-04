import React, { useState } from "react";
import { Award, Database, Gauge } from "lucide-react";
import { AlgorithmInfo, ErrorTypeInfo, ExecutionEvent } from "@/api/client";
import { MetricsBenchmarkView } from "@/components/MetricsBenchmarkView";
import { RecommendationView } from "@/components/RecommendationView";
import { AnalyticsView } from "@/components/AnalyticsView";
import { cn } from "@/lib/utils";

interface BenchmarkAdvisorViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  refreshToken: number;
  onExperimentSaved: () => void;
  onExecution: (event: Omit<ExecutionEvent, "id" | "timestamp">) => void;
}

type SubView = "benchmark" | "recommender" | "history";

const SUB_TABS: Array<{ id: SubView; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: "benchmark", label: "Confidence Benchmark", icon: Gauge },
  { id: "recommender", label: "Algorithm Advisor", icon: Award },
  { id: "history", label: "History Ledger", icon: Database },
];

export const BenchmarkAdvisorView: React.FC<BenchmarkAdvisorViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  refreshToken,
  onExperimentSaved,
  onExecution,
}) => {
  const [subView, setSubView] = useState<SubView>("benchmark");

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Benchmark and advisor modes"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-[#222B3B] bg-[#0D111A] p-1"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubView(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors",
                active
                  ? "bg-[#1C2538] text-[#F1F5F9]"
                  : "text-[#8B98AC] hover:text-[#CBD5E1]"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subView === "benchmark" && (
        <MetricsBenchmarkView
          algorithms={algorithms}
          errorTypes={errorTypes}
          selectedAlgorithm={selectedAlgorithm}
          onSelectAlgorithm={onSelectAlgorithm}
          refreshToken={refreshToken}
          onExperimentSaved={onExperimentSaved}
          onExecution={onExecution}
        />
      )}

      {subView === "recommender" && (
        <RecommendationView
          onExperimentSaved={onExperimentSaved}
          onExecution={onExecution}
        />
      )}

      {subView === "history" && (
        <AnalyticsView
          algorithms={algorithms}
          errorTypes={errorTypes}
          refreshToken={refreshToken}
        />
      )}
    </div>
  );
};
