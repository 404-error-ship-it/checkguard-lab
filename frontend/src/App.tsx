import React, { useCallback, useEffect, useState } from "react";
import {
  FlaskConical,
  Gauge,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import "@/lib/chart";
import { AlgorithmInfo, ErrorTypeInfo, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { VerifyProcessView } from "@/components/VerifyProcessView";
import { ErrorLabView } from "@/components/ErrorLabView";
import { BenchmarkAdvisorView } from "@/components/BenchmarkAdvisorView";
import FluxLines from "@/components/FluxLines";
import DecryptedText from "@/components/DecryptedText";
import { cn } from "@/lib/utils";

type WorkspaceTab = "verify" | "error_lab" | "benchmark";

const TABS: Array<{ id: WorkspaceTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: "verify", label: "Verify & Process", icon: ShieldCheck },
  { id: "error_lab", label: "Error & Blind-Spot Lab", icon: FlaskConical },
  { id: "benchmark", label: "Benchmark & Advisor", icon: Gauge },
];

function BarcodeMark() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0.5" y="0.5" width="31" height="31" rx="7" fill="#161F30" stroke="#273349" />
      <rect x="6" y="7" width="2" height="18" fill="#E2E8F0" />
      <rect x="10" y="7" width="1.5" height="18" fill="#94A3B8" />
      <rect x="13.5" y="7" width="3" height="18" fill="#E2E8F0" />
      <rect x="18.5" y="7" width="1.5" height="18" fill="#94A3B8" />
      <rect x="22" y="7" width="4" height="18" fill="#3B82F6" />
    </svg>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("verify");
  const [algorithms, setAlgorithms] = useState<AlgorithmInfo[]>([]);
  const [errorTypes, setErrorTypes] = useState<ErrorTypeInfo[]>([]);
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>("luhn");
  const [handoffNumber, setHandoffNumber] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<number>(0);

  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const loadMetadata = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    try {
      const data = await api.getAlgorithms();
      setAlgorithms(data.algorithms);
      setErrorTypes(data.error_types);
      if (data.algorithms.length > 0) {
        setSelectedAlgorithm((prev) =>
          data.algorithms.some((a) => a.key === prev) ? prev : data.algorithms[0].key
        );
      }
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : "Unable to reach the FastAPI backend at /api/v1"
      );
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  const handleSendToErrorLab = (algo: string, number: string) => {
    setSelectedAlgorithm(algo);
    setHandoffNumber(number);
    setActiveTab("error_lab");
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0B0E14] text-[#F1F5F9]">
      {/* Interactive FluxLines Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <FluxLines
          colors={["#1e3a8a", "#3b82f6", "#0f766e"]}
          speed={0.35}
          scale={1.8}
          glow={1.1}
          rimWidth={0.2}
          lineWidth={1}
          opacity={0.38}
          flowDirection="down"
          mouseInteraction
          clickSwirl
          transparent
        />
      </div>

      {/* Studio Header */}
      <header className="sticky top-0 z-20 border-b border-[#1D2534] bg-[#0B0E14]/92 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <BarcodeMark />
              <div className="min-w-0">
                <h1 className="text-[16px] font-bold tracking-[-0.02em] text-[#F8FAFC] sm:text-[18px]">
                  <DecryptedText
                    text="CheckGuard — Check-Digit Workbench"
                    animateOn="inViewHover"
                    effect="scramble"
                    sequential={true}
                    revealDirection="start"
                    speed={36}
                    maxIterations={8}
                    hoverRadius={80}
                    scrambleColor="#60A5FA"
                    characters="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
                  />
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  Check-digit verification, barcode scanning, error simulation &amp; benchmarking
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 py-1">
                <Lock className="h-3 w-3 text-[#34D399]" />
                In-memory · 0 raw numbers stored
              </Badge>
              {!bootLoading && !bootError && (
                <Badge variant="success" className="gap-1.5 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  {algorithms.length} Standards Online
                </Badge>
              )}
            </div>
          </div>

          <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Primary Workspaces">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-[13px]",
                    isActive
                      ? "border-[#3B82F6] text-[#F1F5F9]"
                      : "border-transparent text-[#8B98AC] hover:border-[#334155] hover:text-[#CBD5E1]"
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5", isActive && "text-[#60A5FA]")} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Workbench */}
      <main className="relative z-10 mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {bootLoading ? (
          <div className="h-80 animate-pulse rounded-xl border border-[#222B3B] bg-[#111622]" aria-busy="true" />
        ) : bootError ? (
          <div className="mx-auto max-w-lg rounded-xl border border-[#7F1D1D] bg-[#111622] p-6 text-center">
            <h2 className="text-sm font-semibold text-[#FCA5A5]">
              Backend Connection Unavailable
            </h2>
            <p className="mt-1.5 text-xs text-[#94A3B8]">{bootError}</p>
            <Button onClick={loadMetadata} size="sm" className="mt-4">
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Connection
            </Button>
          </div>
        ) : (
          <>
            {activeTab === "verify" && (
              <VerifyProcessView
                algorithms={algorithms}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                onSendToErrorLab={handleSendToErrorLab}
              />
            )}

            {activeTab === "error_lab" && (
              <ErrorLabView
                algorithms={algorithms}
                errorTypes={errorTypes}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                initialNumber={handoffNumber}
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}

            {activeTab === "benchmark" && (
              <BenchmarkAdvisorView
                algorithms={algorithms}
                errorTypes={errorTypes}
                selectedAlgorithm={selectedAlgorithm}
                onSelectAlgorithm={setSelectedAlgorithm}
                refreshToken={refreshToken}
                onExperimentSaved={() => setRefreshToken((n) => n + 1)}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
