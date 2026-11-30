import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Loader2,
  Paperclip,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { AiTriageResult, IncidentPriority, IncidentStatus } from "../types/itsm";
import { PriorityText, SLAStateText, StatusText } from "../components/ui/StatusIndicator";
import { Avatar } from "../components/ui/Avatar";
import { Modal } from "../components/ui/Modal";
import { evaluateIncidentSLA, formatDateTime, formatRelativeTime } from "../utils/formatters";
import { ApiError, apiClient } from "../services/api";
import { buildRuleBasedTriageFallback } from "../utils/aiFallback";
import { canEditIncidents, canPostInternalNotes } from "../utils/permissions";

export function IncidentDetailsPage() {
  const {
    currentUser,
    incidents,
    selectedIncidentId,
    slaPolicies,
    departments,
    users,
    kbArticles,
    navigate,
    updateIncident,
    addIncidentComment,
    showToast,
  } = useSmartIT();

  const allowEdit = canEditIncidents(currentUser?.role);
  const allowInternalNotes = canPostInternalNotes(currentUser?.role);

  const incident = incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0];

  const [commentBody, setCommentBody] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [attachmentName, setAttachmentName] = useState("");
  const [commentError, setCommentError] = useState("");

  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("Awaiting requester confirmation");

  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageResult, setTriageResult] = useState<AiTriageResult | null>(null);
  const [approvalStatus, setApprovalStatus] = useState<"pending" | "approved" | null>(null);
  const [applyingApproval, setApplyingApproval] = useState(false);

  // Explicit per-capability agent approval selections (nothing auto-applied)
  const [approveClassification, setApproveClassification] = useState(true);
  const [approvePriority, setApprovePriority] = useState(true);
  const [approveSummaryNote, setApproveSummaryNote] = useState(false);
  const [approveTroubleshootingNote, setApproveTroubleshootingNote] = useState(false);
  const [approveResolveWithSummary, setApproveResolveWithSummary] = useState(false);

  useEffect(() => {
    setTriageResult(null);
    setTriageError(null);
    setApprovalStatus(null);
  }, [incident?.id]);

  const relatedKb = useMemo(() => {
    if (!incident) return [];
    return kbArticles
      .filter((k) => k.status === "Published")
      .filter(
        (k) =>
          k.category === incident.category ||
          incident.title.toLowerCase().includes(k.category.split(" ")[0].toLowerCase())
      )
      .slice(0, 3);
  }, [incident, kbArticles]);

  if (!incident) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          No incident selected
        </p>
        <button
          type="button"
          onClick={() => navigate("incidents")}
          className="mt-4 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Return to Incident Queue
        </button>
      </div>
    );
  }

  const slaEval = evaluateIncidentSLA(incident, slaPolicies);
  const requester = users.find((u) => u.id === incident.requesterId);
  const agents = users.filter((u) => u.role !== "Requester" && u.status !== "Deactivated");

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (commentBody.trim().length < 3) {
      setCommentError("Enter at least 3 characters before posting.");
      return;
    }
    setCommentError("");
    await addIncidentComment(
      incident.id,
      commentBody,
      isInternalNote,
      attachmentName.trim() || undefined
    );
    setCommentBody("");
    setAttachmentName("");
  };

  const initializeApprovalChoices = (res: AiTriageResult) => {
    setTriageResult(res);
    setApprovalStatus("pending");
    setApproveClassification(
      res.suggestedCategory !== incident.category ||
        (Boolean(res.suggestedDepartmentId) && res.suggestedDepartmentId !== incident.departmentId)
    );
    setApprovePriority(
      res.recommendedPriority !== incident.priority ||
        res.recommendedImpact !== incident.impact ||
        res.recommendedUrgency !== incident.urgency
    );
    setApproveSummaryNote(true);
    setApproveTroubleshootingNote(false);
    setApproveResolveWithSummary(false);
  };

  const handleRunAITriage = async () => {
    setTriageLoading(true);
    setTriageError(null);
    try {
      const data = await apiClient.aiTriage({
        incident: {
          id: incident.id,
          title: incident.title,
          description: incident.description,
          status: incident.status,
          category: incident.category,
          priority: incident.priority,
          impact: incident.impact,
          urgency: incident.urgency,
          affectedService: incident.affectedService,
          comments: incident.comments.slice(-6).map((c) => ({
            author: users.find((u) => u.id === c.authorId)?.name ?? "Agent",
            isInternal: c.isInternal,
            body: c.body,
          })),
        },
        departments: departments.map((d) => ({ id: d.id, name: d.name, code: d.code })),
        kbArticles: kbArticles.map((k) => ({
          id: k.id,
          title: k.title,
          category: k.category,
          summary: k.summary,
        })),
      });
      initializeApprovalChoices(data.triage);
    } catch (err) {
      setTriageError(
        err instanceof ApiError
          ? err.message
          : "Network error communicating with SmartIT AI triage service."
      );
    } finally {
      setTriageLoading(false);
    }
  };

  const handleUseFallbackTriage = () => {
    const fallback = buildRuleBasedTriageFallback({
      incident,
      departments,
      kbArticles,
    });
    setTriageError(null);
    initializeApprovalChoices(fallback);
  };

  const selectedApprovalCount = [
    approveClassification,
    approvePriority,
    approveSummaryNote,
    approveTroubleshootingNote,
    approveResolveWithSummary,
  ].filter(Boolean).length;

  const handleApproveAndApply = async () => {
    if (!triageResult || selectedApprovalCount === 0 || applyingApproval) return;
    setApplyingApproval(true);
    try {
      const patch: Record<string, unknown> = {};
      const auditParts: string[] = [];

      if (approveClassification) {
        if (triageResult.suggestedCategory !== incident.category) {
          patch.category = triageResult.suggestedCategory;
          auditParts.push(`Category -> ${triageResult.suggestedCategory}`);
        }
        if (
          triageResult.suggestedDepartmentId &&
          triageResult.suggestedDepartmentId !== incident.departmentId
        ) {
          patch.departmentId = triageResult.suggestedDepartmentId;
          const dName =
            departments.find((d) => d.id === triageResult.suggestedDepartmentId)?.name ??
            triageResult.suggestedDepartmentId;
          auditParts.push(`Department -> ${dName}`);
        }
      }

      if (approvePriority) {
        patch.priority = triageResult.recommendedPriority;
        patch.impact = triageResult.recommendedImpact;
        patch.urgency = triageResult.recommendedUrgency;
        auditParts.push(
          `Priority -> ${triageResult.recommendedPriority} (${triageResult.recommendedImpact}/${triageResult.recommendedUrgency})`
        );
      }

      if (approveResolveWithSummary) {
        patch.status = "Resolved";
        patch.slaPaused = false;
        auditParts.push("Resolved with approved AI resolution summary");
      }

      if (Object.keys(patch).length > 0) {
        await updateIncident(
          incident.id,
          patch,
          `Agent approved AI suggestions: ${auditParts.join(", ")}`
        );
      }

      const workNoteSections: string[] = [];
      if (approveSummaryNote) {
        workNoteSections.push(`Incident Summary (Agent Approved):\n${triageResult.incidentSummary}`);
      }
      if (approveTroubleshootingNote) {
        const stepsText = triageResult.resolutionSteps
          .map((s, idx) => `${idx + 1}. ${s}`)
          .join("\n");
        workNoteSections.push(
          `Troubleshooting Plan (Agent Approved):\nProbable Cause: ${triageResult.probableCause}\n${stepsText}`
        );
      }
      if (approveResolveWithSummary) {
        workNoteSections.push(
          `Resolution Summary (Agent Approved):\n${triageResult.resolutionSummary}`
        );
      }

      if (workNoteSections.length > 0) {
        await addIncidentComment(
          incident.id,
          workNoteSections.join("\n\n"),
          true
        );
      }

      setApprovalStatus("approved");
      showToast("Approved AI recommendations applied and audited");
    } finally {
      setApplyingApproval(false);
    }
  };

  const suggestedDeptName = triageResult?.suggestedDepartmentId
    ? departments.find((d) => d.id === triageResult.suggestedDepartmentId)?.name
    : null;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("incidents")}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Queue</span>
          </button>
          <span className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
            {incident.id}
          </span>
          <StatusText status={incident.status} />
          <PriorityText priority={incident.priority} />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {allowEdit && incident.status !== "Resolved" && incident.status !== "Closed" && (
            <>
              {incident.slaPaused ? (
                <button
                  type="button"
                  onClick={() =>
                    updateIncident(
                      incident.id,
                      { slaPaused: false, slaPausedReason: undefined },
                      "Resumed SLA clock"
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>Resume SLA</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPauseModalOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>Pause SLA</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  updateIncident(
                    incident.id,
                    { status: "Resolved", slaPaused: false },
                    `Status changed ${incident.status} -> Resolved`
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Resolve Incident</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Main Workspace */}
        <div className="space-y-6 lg:col-span-8">
          {/* Incident Overview */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              {incident.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Service: {incident.affectedService}</span>
              <span aria-hidden="true">·</span>
              <span>Category: {incident.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Logged {formatDateTime(incident.createdAt)}
              </span>
            </div>

            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {incident.description}
            </p>

            {/* AI Triage, Summarization & Resolution Workbench */}
            {allowEdit && (
              <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    AI Triage, Summarization & Resolution Advisor
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generates classification, priority, summary, troubleshooting, and resolution
                    recommendations on the server. All changes require explicit agent approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunAITriage}
                  disabled={triageLoading}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {triageLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" />
                  )}
                  <span>{triageLoading ? "Analyzing..." : "Run AI Analysis"}</span>
                </button>
              </div>

              {triageError && (
                <div className="mt-3 space-y-2 rounded-md border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{triageError}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={handleRunAITriage}
                      className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Retry Gemini</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleUseFallbackTriage}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Use Rule-Based Fallback
                    </button>
                  </div>
                </div>
              )}

              {triageResult && (
                <div className="mt-4 space-y-4 rounded-md border border-blue-200 bg-blue-50/40 p-4 text-xs dark:border-blue-900/60 dark:bg-blue-950/25">
                  {/* Status & Validation Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-3 dark:border-blue-900/50">
                    <div className="flex flex-wrap items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {triageResult.source === "fallback"
                          ? "Rule-Based Fallback Recommendations"
                          : "Gemini AI Recommendations"}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {triageResult.confidenceScore}% confidence ·{" "}
                        {triageResult.validated ? "Schema validated" : "Normalized output"}
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        approvalStatus === "approved"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {approvalStatus === "approved"
                        ? "Agent Approved & Applied"
                        : "Pending Agent Approval"}
                    </span>
                  </div>

                  {triageResult.validationWarnings.length > 0 && (
                    <div className="rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                      Validation adjustments: {triageResult.validationWarnings.join(" ")}
                    </div>
                  )}

                  {/* 1 & 2: Classification & Priority Review Grid */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="flex items-start gap-2.5 rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                      <input
                        type="checkbox"
                        checked={approveClassification}
                        disabled={approvalStatus === "approved"}
                        onChange={(e) => setApproveClassification(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          1. Classification & Routing
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">
                          Category: <strong>{triageResult.suggestedCategory}</strong>
                          {suggestedDeptName ? ` · Group: ${suggestedDeptName}` : ""}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {triageResult.classificationRationale}
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                      <input
                        type="checkbox"
                        checked={approvePriority}
                        disabled={approvalStatus === "approved"}
                        onChange={(e) => setApprovePriority(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          2. Priority Recommendation
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong className="font-mono">{triageResult.recommendedPriority}</strong>{" "}
                          ({triageResult.recommendedImpact} Impact /{" "}
                          {triageResult.recommendedUrgency} Urgency)
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {triageResult.priorityRationale}
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* 3: Incident Summary */}
                  <label className="flex items-start gap-2.5 rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <input
                      type="checkbox"
                      checked={approveSummaryNote}
                      disabled={approvalStatus === "approved"}
                      onChange={(e) => setApproveSummaryNote(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        3. Incident Summary (Save as Internal Work Note)
                      </p>
                      <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                        {triageResult.incidentSummary}
                      </p>
                    </div>
                  </label>

                  {/* 4: Troubleshooting Suggestions */}
                  <label className="flex items-start gap-2.5 rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <input
                      type="checkbox"
                      checked={approveTroubleshootingNote}
                      disabled={approvalStatus === "approved"}
                      onChange={(e) => setApproveTroubleshootingNote(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          4. Troubleshooting Suggestions (Save to Work Notes)
                        </p>
                        {triageResult.matchedKbId && (
                          <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                            Matched KB: {triageResult.matchedKbId}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        <strong>Probable Cause:</strong> {triageResult.probableCause}
                      </p>
                      <ol className="list-inside list-decimal space-y-1 text-slate-700 dark:text-slate-300">
                        {triageResult.resolutionSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </label>

                  {/* 5: Resolution Summary & Requester Draft */}
                  <div className="space-y-2.5 rounded border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <label className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={approveResolveWithSummary}
                        disabled={
                          approvalStatus === "approved" ||
                          incident.status === "Resolved" ||
                          incident.status === "Closed"
                        }
                        onChange={(e) => setApproveResolveWithSummary(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          5. Resolution Summary (Mark Resolved & Record Closing Note)
                        </p>
                        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                          {triageResult.resolutionSummary}
                        </p>
                      </div>
                    </label>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Requester communication draft ready for review before sending
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsInternalNote(false);
                          setCommentBody(triageResult.draftReply);
                          showToast("Inserted AI draft reply into composer for agent review", "info");
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Insert Draft Reply in Composer
                      </button>
                    </div>
                  </div>

                  {/* Explicit Agent Approval Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-200/70 pt-3 dark:border-blue-900/50">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      {approvalStatus === "approved"
                        ? "Selected changes have been audited and written to this ticket."
                        : `${selectedApprovalCount} change(s) staged — nothing is applied until you approve.`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTriageResult(null);
                          setApprovalStatus(null);
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 bg-white px-3 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Dismiss</span>
                      </button>
                      <button
                        type="button"
                        disabled={
                          applyingApproval ||
                          approvalStatus === "approved" ||
                          selectedApprovalCount === 0
                        }
                        onClick={handleApproveAndApply}
                        className="inline-flex h-8 items-center gap-1.5 rounded bg-blue-600 px-3.5 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {applyingApproval ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {approvalStatus === "approved"
                            ? "Approved & Applied"
                            : "Approve & Apply Selected"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              </div>
            )}
          </section>

          {/* Work Notes & Replies */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Communication & Work Notes ({incident.comments.length})
            </h2>

            <div className="mt-4 space-y-4">
              {incident.comments.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No replies or internal work notes recorded yet.
                </p>
              ) : (
                incident.comments.map((cmt) => {
                  const author = users.find((u) => u.id === cmt.authorId);
                  return (
                    <div
                      key={cmt.id}
                      className={`rounded-md border p-4 ${
                        cmt.isInternal
                          ? "border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20"
                          : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={author?.name ?? "System"}
                            src={author?.avatarUrl}
                            size="sm"
                          />
                          <div>
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {author?.name ?? "Unknown"}
                            </span>
                            <span className="ml-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {cmt.isInternal ? "Internal Work Note" : "Public Reply"}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatRelativeTime(cmt.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {cmt.body}
                      </p>
                      {cmt.attachmentName && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          <Paperclip className="h-3 w-3" />
                          <span>{cmt.attachmentName}</span>
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleCommentSubmit}
              className="mt-5 space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsInternalNote(false)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    !isInternalNote
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  Public Reply
                </button>
                {allowInternalNotes && (
                  <button
                    type="button"
                    onClick={() => setIsInternalNote(true)}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                      isInternalNote
                        ? "bg-amber-600 text-white"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    }`}
                  >
                    Internal Work Note
                  </button>
                )}
              </div>

              <textarea
                rows={3}
                value={commentBody}
                onChange={(e) => {
                  setCommentBody(e.target.value);
                  if (commentError) setCommentError("");
                }}
                placeholder={
                  isInternalNote
                    ? "Record internal technical findings, diagnostic commands, or escalation notes..."
                    : "Write a clear update for the requester..."
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {commentError && (
                <p className="text-xs text-red-600 dark:text-red-400">{commentError}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={attachmentName}
                    onChange={(e) => setAttachmentName(e.target.value)}
                    placeholder="Attach log filename (e.g. gw-trace.pcap)"
                    className="h-8 w-56 rounded border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isInternalNote ? "Save Work Note" : "Send Reply"}</span>
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right Metadata & SLA Sidebar */}
        <div className="space-y-6 lg:col-span-4">
          {/* Live SLA Tracker */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SLA Tracking
            </h2>
            <div className="mt-3">
              <SLAStateText evaluation={slaEval} />
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-xs bg-slate-100 dark:bg-slate-800">
                <div
                  style={{ width: `${slaEval.progressPct}%` }}
                  className={`h-full ${
                    slaEval.state === "Breached"
                      ? "bg-red-600"
                      : slaEval.state === "At Risk"
                        ? "bg-amber-600"
                        : slaEval.state === "Paused"
                          ? "bg-slate-400"
                          : "bg-emerald-600"
                  }`}
                />
              </div>
              <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Response Due</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {formatDateTime(incident.responseDueAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Resolution Due</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {formatDateTime(incident.resolutionDueAt)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Editable Ticket Properties */}
          <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ticket Properties
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Status
              </label>
              <select
                value={incident.status}
                disabled={!allowEdit}
                onChange={(e) =>
                  updateIncident(
                    incident.id,
                    { status: e.target.value as IncidentStatus },
                    `Status changed ${incident.status} -> ${e.target.value}`
                  )
                }
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 disabled:cursor-not-allowed disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="New">New</option>
                <option value="In Progress">In Progress</option>
                <option value="Pending">Pending</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Priority
              </label>
              <select
                value={incident.priority}
                disabled={!allowEdit}
                onChange={(e) =>
                  updateIncident(
                    incident.id,
                    { priority: e.target.value as IncidentPriority },
                    `Priority changed ${incident.priority} -> ${e.target.value}`
                  )
                }
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 disabled:cursor-not-allowed disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="P1">P1 Critical</option>
                <option value="P2">P2 High</option>
                <option value="P3">P3 Medium</option>
                <option value="P4">P4 Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Support Department
              </label>
              <select
                value={incident.departmentId}
                disabled={!allowEdit}
                onChange={(e) => {
                  const deptName =
                    departments.find((d) => d.id === e.target.value)?.name ?? e.target.value;
                  updateIncident(
                    incident.id,
                    { departmentId: e.target.value },
                    `Routed to ${deptName}`
                  );
                }}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 disabled:cursor-not-allowed disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Assigned Engineer
              </label>
              <select
                value={incident.assigneeId ?? ""}
                disabled={!allowEdit}
                onChange={(e) => {
                  const nextId = e.target.value || null;
                  const nextName =
                    users.find((u) => u.id === nextId)?.name ?? "Unassigned";
                  updateIncident(
                    incident.id,
                    { assigneeId: nextId },
                    `Assigned to ${nextName}`
                  );
                }}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 disabled:cursor-not-allowed disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {agents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            {requester && (
              <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Requester</p>
                <div className="mt-2 flex items-center gap-2.5">
                  <Avatar name={requester.name} src={requester.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {requester.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {requester.email}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Suggested Knowledge Base */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Related Runbooks
              </h2>
              <button
                type="button"
                onClick={() => navigate("knowledge-base")}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Browse KB
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              {relatedKb.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No direct category matches found.
                </p>
              ) : (
                relatedKb.map((kb) => (
                  <div
                    key={kb.id}
                    className="rounded-md border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="flex items-start gap-2">
                      <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {kb.id}: {kb.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsInternalNote(false);
                            setCommentBody(
                              (prev) =>
                                `${prev ? prev + "\n\n" : ""}Reference runbook ${kb.id}: "${kb.title}" — ${kb.summary}`
                            );
                            showToast(`Linked ${kb.id} into reply composer`, "info");
                          }}
                          className="mt-1.5 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Cite in Reply
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Audit Activity Log */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audit History
            </h2>
            <ul className="mt-3 space-y-3">
              {incident.activityLog.slice(0, 6).map((act) => {
                const actor = users.find((u) => u.id === act.actorId);
                return (
                  <li key={act.id} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {act.action}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {actor?.name ?? "System"} · {act.detail}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      {/* Pause SLA Modal */}
      <Modal
        open={pauseModalOpen}
        onClose={() => setPauseModalOpen(false)}
        title="Pause SLA Resolution Clock"
        subtitle="Select an approved governance reason to temporarily freeze SLA elapsed time."
        footer={
          <>
            <button
              type="button"
              onClick={() => setPauseModalOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                updateIncident(
                  incident.id,
                  { slaPaused: true, status: "Pending", slaPausedReason: pauseReason },
                  `SLA paused (${pauseReason})`
                );
                setPauseModalOpen(false);
              }}
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Confirm Pause
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Pause Justification
          </label>
          <select
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="Awaiting requester confirmation">Awaiting requester confirmation</option>
            <option value="Awaiting vendor MDM/patch release">Awaiting vendor MDM/patch release</option>
            <option value="Scheduled maintenance window">Scheduled maintenance window</option>
          </select>
        </div>
      </Modal>
    </div>
  );
}
