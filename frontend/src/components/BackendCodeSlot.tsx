import React, { useEffect, useState } from "react";
import { Check, Code2, Copy, Cpu, FileJson, Terminal } from "lucide-react";
import { CodeTraceResponse, ExecutionEvent, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface BackendCodeSlotProps {
  execution: ExecutionEvent | null;
  operation: string;
  algorithm: string;
  activeStageIndex: number | null;
  onSelectStage?: (index: number | null) => void;
}

const PY_KEYWORDS = new Set([
  "def",
  "return",
  "for",
  "in",
  "if",
  "elif",
  "else",
  "not",
  "and",
  "or",
  "try",
  "except",
  "raise",
  "from",
  "as",
  "import",
  "continue",
  "break",
  "assert",
  "None",
  "True",
  "False",
  "self",
]);

function renderPythonLine(line: string): React.ReactNode {
  const commentIdx = line.indexOf("#");
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : "";

  const tokens = codePart.split(/("[^"]*"|'[^']*'|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+\b)/g);

  return (
    <>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith('"') || tok.startsWith("'")) {
          return (
            <span key={i} className="text-[#86EFAC]">
              {tok}
            </span>
          );
        }
        if (PY_KEYWORDS.has(tok)) {
          return (
            <span key={i} className="text-[#93C5FD] font-medium">
              {tok}
            </span>
          );
        }
        if (/^\d+$/.test(tok)) {
          return (
            <span key={i} className="text-[#FCD34D]">
              {tok}
            </span>
          );
        }
        return (
          <span key={i} className="text-[#E2E8F0]">
            {tok}
          </span>
        );
      })}
      {commentPart && <span className="text-[#7E8B9E] italic">{commentPart}</span>}
    </>
  );
}

export const BackendCodeSlot: React.FC<BackendCodeSlotProps> = ({
  execution,
  operation,
  algorithm,
  activeStageIndex,
  onSelectStage,
}) => {
  const [trace, setTrace] = useState<CodeTraceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<"python" | "io">("python");
  const [copied, setCopied] = useState(false);

  const effectiveOp = execution?.operation || operation;
  const effectiveAlgo = execution?.algorithm || algorithm;

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getCodeTrace(effectiveOp, effectiveAlgo)
      .then((res) => {
        if (active) setTrace(res);
      })
      .catch(() => {
        // retain prior trace if offline briefly
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveOp, effectiveAlgo]);

  const activeLines = React.useMemo(() => {
    if (!trace) return new Set<number>();
    if (
      activeStageIndex !== null &&
      trace.pipeline_stages[activeStageIndex] &&
      trace.pipeline_stages[activeStageIndex].lines.length > 0
    ) {
      return new Set(trace.pipeline_stages[activeStageIndex].lines);
    }
    return new Set(trace.highlight_lines);
  }, [trace, activeStageIndex]);

  const handleCopy = async () => {
    const text =
      viewMode === "python"
        ? trace?.source || ""
        : JSON.stringify(
            {
              request: execution?.requestPayload ?? {},
              response: execution?.responsePayload ?? {},
            },
            null,
            2
          );
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard blocks
    }
  };

  const lines = trace ? trace.source.split("\n") : [];

  return (
    <aside
      aria-label="Live Backend Execution Slot"
      className="flex flex-col overflow-hidden rounded-xl border border-[#222B3B] bg-[#111622]"
    >
      {/* Top Slot Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#1D2534] bg-[#0D111A] px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#253248] bg-[#161F30] text-[#60A5FA]">
            <Terminal className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[13px] font-semibold text-[#F1F5F9]">
              Backend Execution Slot
            </h2>
            <p className="truncate font-mono text-[11px] text-[#8B98AC]">
              {trace ? `${trace.module_path} :: ${trace.symbol}` : "Connecting to FastAPI..."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {execution && (
            <Badge
              variant={execution.status >= 400 ? "destructive" : "success"}
              className="font-mono tabular-nums"
            >
              {execution.status} · {execution.latencyMs.toFixed(1)} ms
            </Badge>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#273142] bg-[#141A27] px-2 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#3B4B66] hover:text-white"
            title={viewMode === "python" ? "Copy Python function" : "Copy Request/Response JSON"}
          >
            {copied ? <Check className="h-3 w-3 text-[#34D399]" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {/* Execution HTTP Banner & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D2534] px-4 py-2.5">
        <div className="flex items-center gap-2 font-mono text-[11px] text-[#CBD5E1]">
          <Cpu className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
          <span>{execution?.method || "POST"}</span>
          <span className="text-[#60A5FA]">{execution?.endpoint || "/api/v1/validate"}</span>
        </div>

        <div className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("python")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
              viewMode === "python"
                ? "bg-[#1C2538] text-[#F1F5F9]"
                : "text-[#8B98AC] hover:text-[#CBD5E1]"
            )}
          >
            <Code2 className="h-3 w-3" />
            Python Code
          </button>
          <button
            type="button"
            onClick={() => setViewMode("io")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
              viewMode === "io"
                ? "bg-[#1C2538] text-[#F1F5F9]"
                : "text-[#8B98AC] hover:text-[#CBD5E1]"
            )}
          >
            <FileJson className="h-3 w-3" />
            Live I/O
          </button>
        </div>
      </div>

      {/* Pipeline Stage Highlights */}
      {viewMode === "python" && trace && trace.pipeline_stages.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1D2534] bg-[#0D111A]/60 px-4 py-2">
          {trace.pipeline_stages.map((st, idx) => {
            const isSelected = activeStageIndex === idx;
            return (
              <button
                key={st.stage}
                type="button"
                onClick={() => onSelectStage?.(isSelected ? null : idx)}
                title={st.summary}
                className={cn(
                  "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  isSelected
                    ? "border-[#3B82F6] bg-[#1D4ED8]/25 text-[#93C5FD]"
                    : "border-[#252E3F] bg-[#141A27] text-[#94A3B8] hover:border-[#36435A] hover:text-[#E2E8F0]"
                )}
              >
                {st.stage}
              </button>
            );
          })}
          {activeStageIndex !== null && trace.pipeline_stages[activeStageIndex] && (
            <span className="ml-auto text-[11px] text-[#94A3B8]">
              {trace.pipeline_stages[activeStageIndex].summary}
            </span>
          )}
        </div>
      )}

      {/* Body: Real Python Source OR Live JSON Request/Response */}
      {viewMode === "python" ? (
        <div className="relative max-h-[540px] overflow-auto bg-[#090C11] font-mono text-[12px] leading-[1.6]">
          {loading && !trace ? (
            <div className="p-5 text-xs text-[#8B98AC]">Loading runtime source from FastAPI...</div>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => {
                  const lineNo = (trace?.start_line ?? 1) + i;
                  const isHighlighted = activeLines.has(lineNo);
                  return (
                    <tr
                      key={lineNo}
                      className={cn(
                        "transition-colors",
                        isHighlighted ? "bg-[#1D4ED8]/18" : "hover:bg-[#111622]/70"
                      )}
                    >
                      <td className="w-12 select-none px-3 py-0.5 text-right tabular-nums text-[#64748B]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              isHighlighted ? "bg-[#60A5FA]" : "bg-transparent"
                            )}
                            aria-hidden="true"
                          />
                          {lineNo}
                        </span>
                      </td>
                      <td className="whitespace-pre pr-4 py-0.5">{renderPythonLine(line)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="max-h-[540px] space-y-3 overflow-auto bg-[#090C11] p-4 font-mono text-[11.5px]">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-sans font-medium text-[#94A3B8]">
              <span>Request Payload</span>
              <span className="font-mono text-[#64748B]">{execution?.timestamp || "—"}</span>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#1D2534] bg-[#0E131D] p-3 text-[#93C5FD]">
              {JSON.stringify(execution?.requestPayload ?? {}, null, 2)}
            </pre>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-sans font-medium text-[#94A3B8]">
              <span>Response Body</span>
              <span className="font-mono text-[#34D399]">HTTP {execution?.status ?? 200}</span>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#1D2534] bg-[#0E131D] p-3 text-[#E2E8F0]">
              {JSON.stringify(execution?.responsePayload ?? {}, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </aside>
  );
};
