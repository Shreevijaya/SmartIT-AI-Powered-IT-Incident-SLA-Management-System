import React, { useMemo, useRef, useState } from "react";
import { BookPlus, Bot, Loader2, PlusCircle, Send, Trash2 } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { evaluateIncidentSLA, formatRelativeTime } from "../utils/formatters";
import { NewIncidentModal } from "../components/incidents/NewIncidentModal";
import { ApiError, apiClient } from "../services/api";
import { canAuthorKB } from "../utils/permissions";

const QUICK_PROMPTS = [
  "Classify our active unassigned incidents, recommend ITIL priorities, and propose triage order.",
  "Summarize INC-1048 (US-West VPN timeouts) and INC-1047 (Okta SAML clock skew) for leadership.",
  "Provide step-by-step troubleshooting diagnostics for open Network & Identity incidents.",
  "Draft formal resolution summaries and closing KB runbooks for recently mitigated tickets.",
];

export function AIAssistantPage() {
  const {
    incidents,
    slaPolicies,
    kbArticles,
    departments,
    currentUser,
    aiMessages,
    setAiMessages,
    saveKBArticle,
    navigate,
    showToast,
  } = useSmartIT();

  const [input, setInput] = useState("");
  const [includeLiveContext, setIncludeLiveContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [incidentDraftModal, setIncidentDraftModal] = useState<{
    open: boolean;
    title: string;
    description: string;
  }>({ open: false, title: "", description: "" });

  const bottomRef = useRef<HTMLDivElement>(null);

  const workspaceContext = useMemo(() => {
    const incLines = incidents.slice(0, 12).map((inc) => {
      const sla = evaluateIncidentSLA(inc, slaPolicies);
      const dept = departments.find((d) => d.id === inc.departmentId)?.name ?? "IT";
      return `- ${inc.id} [${inc.priority} | ${inc.status} | SLA: ${sla.state} (${sla.remainingLabel}) | ${dept}]: ${inc.title} — ${inc.description.slice(0, 140)}`;
    });
    const kbLines = kbArticles.map(
      (k) => `- ${k.id} (${k.category}, ${k.status}): ${k.title}`
    );
    return `Active Incidents:\n${incLines.join("\n")}\n\nKnowledge Base:\n${kbLines.join("\n")}`;
  }, [incidents, slaPolicies, departments, kbArticles]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg = {
      id: `msg-${Date.now()}-u`,
      role: "user" as const,
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    setInput("");
    setErrorMsg(null);
    setLoading(true);

    window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const data = await apiClient.aiChat({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        workspaceContext: includeLiveContext ? workspaceContext : undefined,
      });

      setAiMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          content: data.reply,
          createdAt: new Date().toISOString(),
        },
      ]);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Network error while contacting SmartIT AI backend."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleSaveAsKB = async (content: string) => {
    const firstLine = content.split("\n")[0].replace(/^[#*\-\s]+/, "").slice(0, 72);
    const normalizedTitle =
      firstLine.length >= 6 ? firstLine : "AI Generated Operational Runbook";
    const normalizedContent =
      content.trim().length >= 20
        ? content.trim()
        : `${content.trim()}\n\nDrafted via SmartIT AI Service Desk Copilot.`;
    const created = await saveKBArticle({
      title: normalizedTitle,
      category: "Security & Compliance",
      summary: "Drafted via SmartIT AI Service Desk Copilot from live incident context.",
      content: normalizedContent,
      authorId: currentUser?.id ?? "usr-sarah",
      status: "Draft",
      readTimeMins: Math.max(2, Math.round(normalizedContent.split(/\s+/).length / 180)),
    });
    if (created) {
      showToast(`Saved ${created.id} as Knowledge Base draft`);
    }
  };

  return (
    <div className="grid h-[calc(100vh-9.5rem)] min-h-[560px] grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Context & Quick Prompts Panel */}
      <aside className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              AI Service Desk Copilot
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Powered by Gemini on the server side. Analyze incident trends, draft communications,
              and synthesize Knowledge Base runbooks.
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <input
              type="checkbox"
              checked={includeLiveContext}
              onChange={(e) => setIncludeLiveContext(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>
              <strong className="block font-semibold text-slate-800 dark:text-slate-200">
                Ground with Live Workspace Ledger
              </strong>
              <span className="mt-0.5 block text-slate-500 dark:text-slate-400">
                Includes {incidents.length} incidents, SLA states, and {kbArticles.length} KB
                articles in context.
              </span>
            </span>
          </label>

          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Operational Prompts
            </p>
            <div className="mt-2.5 space-y-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  disabled={loading}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-left text-xs leading-snug text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/30"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {aiMessages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAiMessages([]);
              setErrorMsg(null);
            }}
            className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Conversation</span>
          </button>
        )}
      </aside>

      {/* Right Chat Stream */}
      <section className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {aiMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-600 dark:border-slate-800 dark:bg-slate-950 dark:text-blue-400">
                <Bot className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Ready for Operational Triage
              </h2>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Select an operational prompt on the left or ask a question about open incidents,
                SLA priorities, root-cause diagnostics, or Knowledge Base runbooks.
              </p>
            </div>
          ) : (
            aiMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-2xl rounded-lg px-4 py-3 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-4 text-[11px] opacity-75">
                    <span className="font-semibold">
                      {msg.role === "user" ? currentUser?.name ?? "You" : "SmartIT Copilot"}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(msg.createdAt)}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {msg.role === "assistant" && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setIncidentDraftModal({
                            open: true,
                            title: msg.content.split("\n")[0].slice(0, 75),
                            description: msg.content,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Create Incident from Response</span>
                      </button>
                      {canAuthorKB(currentUser?.role) && (
                        <button
                          type="button"
                          onClick={() => handleSaveAsKB(msg.content)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:underline dark:text-slate-300"
                        >
                          <BookPlus className="h-3.5 w-3.5" />
                          <span>Save as KB Draft</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>Analyzing live service desk telemetry...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask SmartIT Copilot about incidents, SLA risk, or runbooks..."
            className="h-10 flex-1 rounded-md border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
        </form>
      </section>

      <NewIncidentModal
        open={incidentDraftModal.open}
        onClose={() => setIncidentDraftModal({ open: false, title: "", description: "" })}
        initialTitle={incidentDraftModal.title}
        initialDescription={incidentDraftModal.description}
        onCreated={(id) => navigate("incident-details", { incidentId: id })}
      />
    </div>
  );
}
