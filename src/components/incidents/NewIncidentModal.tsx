import React, { useEffect, useState } from "react";
import { AlertTriangle, Bot, Check, Loader2, RefreshCw, ShieldCheck, X } from "lucide-react";
import { Modal } from "../ui/Modal";
import { useSmartIT } from "../../context/SmartITContext";
import { AiClassificationResult, ImpactUrgency, IncidentPriority } from "../../types/itsm";
import { ApiError, apiClient } from "../../services/api";
import { buildRuleBasedClassificationFallback } from "../../utils/aiFallback";
import { canEditIncidents } from "../../utils/permissions";

interface NewIncidentModalProps {
  open: boolean;
  onClose: () => void;
  initialTitle?: string;
  initialDescription?: string;
  initialCategory?: string;
  initialPriority?: IncidentPriority;
  onCreated?: (incidentId: string) => void;
}

const CATEGORIES = [
  "Network & VPN",
  "Identity & Access",
  "Cloud Infrastructure",
  "Enterprise Apps",
  "Endpoint & MDM",
  "Database & Storage",
  "Security & Compliance",
  "Hardware & AV",
];

function computeSuggestedPriority(impact: ImpactUrgency, urgency: ImpactUrgency): IncidentPriority {
  if (impact === "High" && urgency === "High") return "P1";
  if (impact === "High" || urgency === "High") return "P2";
  if (impact === "Medium" || urgency === "Medium") return "P3";
  return "P4";
}

export function NewIncidentModal({
  open,
  onClose,
  initialTitle = "",
  initialDescription = "",
  initialCategory = CATEGORIES[0],
  initialPriority,
  onCreated,
}: NewIncidentModalProps) {
  const { currentUser, departments, users, settings, createIncident, showToast } = useSmartIT();
  const allowAssign = canEditIncidents(currentUser?.role);

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [category, setCategory] = useState(initialCategory);
  const [affectedService, setAffectedService] = useState("");
  const [impact, setImpact] = useState<ImpactUrgency>("Medium");
  const [urgency, setUrgency] = useState<ImpactUrgency>("Medium");
  const [priority, setPriority] = useState<IncidentPriority>(
    initialPriority ?? settings.defaultPriority
  );
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<AiClassificationResult | null>(null);
  const [aiApprovalState, setAiApprovalState] = useState<"pending" | "approved" | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(initialTitle);
      setDescription(initialDescription);
      setCategory(initialCategory);
      setAffectedService("");
      setImpact("Medium");
      setUrgency("Medium");
      setPriority(initialPriority ?? settings.defaultPriority);
      setDepartmentId(departments[0]?.id ?? "");
      setAssigneeId("");
      setErrors({});
      setSubmitting(false);
      setAiLoading(false);
      setAiError(null);
      setAiSuggestion(null);
      setAiApprovalState(null);
    }
  }, [
    open,
    initialTitle,
    initialDescription,
    initialCategory,
    initialPriority,
    settings.defaultPriority,
    departments,
  ]);

  const handleMatrixChange = (nextImpact: ImpactUrgency, nextUrgency: ImpactUrgency) => {
    setImpact(nextImpact);
    setUrgency(nextUrgency);
    setPriority(computeSuggestedPriority(nextImpact, nextUrgency));
  };

  const handleSuggestClassification = async () => {
    if (title.trim().length < 4 || description.trim().length < 8) {
      setAiError("Enter a short title (4+ chars) and symptoms (8+ chars) before requesting AI analysis.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const data = await apiClient.aiClassify({
        title: title.trim(),
        description: description.trim(),
        affectedService: affectedService.trim() || undefined,
        departments: departments.map((d) => ({ id: d.id, name: d.name, code: d.code })),
      });
      setAiSuggestion(data.classification);
      setAiApprovalState("pending");
    } catch (err) {
      setAiError(
        err instanceof ApiError
          ? err.message
          : "Unable to contact backend Gemini classification service."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleUseRuleFallback = () => {
    const fallback = buildRuleBasedClassificationFallback({
      title: title.trim(),
      description: description.trim(),
      affectedService: affectedService.trim() || undefined,
      departments,
    });
    setAiError(null);
    setAiSuggestion(fallback);
    setAiApprovalState("pending");
  };

  const handleApproveSuggestion = () => {
    if (!aiSuggestion) return;
    setCategory(aiSuggestion.suggestedCategory);
    setImpact(aiSuggestion.recommendedImpact);
    setUrgency(aiSuggestion.recommendedUrgency);
    setPriority(aiSuggestion.recommendedPriority);
    if (aiSuggestion.suggestedDepartmentId) {
      setDepartmentId(aiSuggestion.suggestedDepartmentId);
    }
    setAiApprovalState("approved");
    showToast("Approved AI classification and priority recommendations");
  };

  const activeAgents = users.filter((u) => u.status !== "Deactivated" && u.role !== "Requester");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (title.trim().length < 6) {
      nextErrors.title = "Incident summary must be at least 6 characters.";
    }
    if (description.trim().length < 15) {
      nextErrors.description = "Provide at least 15 characters describing symptoms and impact.";
    }
    if (!departmentId) {
      nextErrors.departmentId = "Select a support department.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    const created = await createIncident({
      title,
      description,
      priority,
      impact,
      urgency,
      category,
      departmentId,
      assigneeId: assigneeId || null,
      affectedService,
    });
    setSubmitting(false);
    if (created) {
      onClose();
      onCreated?.(created.id);
    }
  };

  const suggestedDeptName = aiSuggestion?.suggestedDepartmentId
    ? departments.find((d) => d.id === aiSuggestion.suggestedDepartmentId)?.name
    : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log New Incident"
      subtitle="Automatically calculates SLA response and resolution deadlines based on active policies."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="new-incident-form"
            disabled={submitting}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap"
          >
            {submitting ? "Creating..." : "Create Incident"}
          </button>
        </>
      }
    >
      <form id="new-incident-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Incident Title <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((p) => ({ ...p, title: "" }));
            }}
            placeholder="e.g., East Coast SSO login failures on corporate portal"
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {errors.title && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.title}</p>}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Symptoms & Technical Details <span className="text-red-600">*</span>
            </label>
            <button
              type="button"
              onClick={handleSuggestClassification}
              disabled={aiLoading}
              className="inline-flex h-7 items-center gap-1.5 rounded border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
            >
              {aiLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Bot className="h-3 w-3" />
              )}
              <span>{aiLoading ? "Analyzing..." : "AI Suggest Classification & Priority"}</span>
            </button>
          </div>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (errors.description) setErrors((p) => ({ ...p, description: "" }));
            }}
            placeholder="Describe affected users, error messages, timestamps, and any initial troubleshooting steps..."
            className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.description}</p>
          )}
        </div>

        {aiError && (
          <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{aiError}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-5">
              <button
                type="button"
                onClick={handleSuggestClassification}
                className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry Gemini</span>
              </button>
              <button
                type="button"
                onClick={handleUseRuleFallback}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Use Rule-Based Fallback
              </button>
            </div>
          </div>
        )}

        {aiSuggestion && (
          <div className="space-y-2.5 rounded-md border border-blue-200 bg-blue-50/60 p-3.5 text-xs dark:border-blue-900/60 dark:bg-blue-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {aiSuggestion.source === "fallback"
                    ? "Rule-Based Fallback Recommendation"
                    : "Gemini Classification & Priority Recommendation"}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {aiSuggestion.confidenceScore}% confidence
                </span>
              </div>
              <span
                className={`font-semibold ${
                  aiApprovalState === "approved"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {aiApprovalState === "approved" ? "Approved & Applied" : "Pending Agent Approval"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 sm:grid-cols-4 dark:text-slate-300">
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Category</span>
                <strong className="text-slate-900 dark:text-slate-100">
                  {aiSuggestion.suggestedCategory}
                </strong>
              </div>
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Priority</span>
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {aiSuggestion.recommendedPriority}
                </strong>
              </div>
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Impact / Urgency</span>
                <strong className="text-slate-900 dark:text-slate-100">
                  {aiSuggestion.recommendedImpact} / {aiSuggestion.recommendedUrgency}
                </strong>
              </div>
              <div>
                <span className="block text-slate-500 dark:text-slate-400">Support Group</span>
                <strong className="text-slate-900 dark:text-slate-100">
                  {suggestedDeptName ?? "Current Selection"}
                </strong>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {aiSuggestion.classificationRationale} {aiSuggestion.priorityRationale}
            </p>

            {aiSuggestion.validationWarnings.length > 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Validation notes: {aiSuggestion.validationWarnings.join(" ")}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-blue-200/70 pt-2 dark:border-blue-900/50">
              <button
                type="button"
                onClick={() => {
                  setAiSuggestion(null);
                  setAiApprovalState(null);
                }}
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <X className="h-3 w-3" />
                <span>Dismiss</span>
              </button>
              <button
                type="button"
                onClick={handleApproveSuggestion}
                disabled={aiApprovalState === "approved"}
                className="inline-flex h-7 items-center gap-1 rounded bg-blue-600 px-3 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Check className="h-3 w-3" />
                <span>
                  {aiApprovalState === "approved" ? "Applied to Form" : "Approve & Apply Suggestions"}
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Affected Service / CI
            </label>
            <input
              type="text"
              value={affectedService}
              onChange={(e) => setAffectedService(e.target.value)}
              placeholder="e.g., Global Corporate VPN"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Impact
            </label>
            <select
              value={impact}
              onChange={(e) => handleMatrixChange(e.target.value as ImpactUrgency, urgency)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="High">High (Enterprise)</option>
              <option value="Medium">Medium (Department)</option>
              <option value="Low">Low (Individual)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Urgency
            </label>
            <select
              value={urgency}
              onChange={(e) => handleMatrixChange(impact, e.target.value as ImpactUrgency)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="High">High (Critical)</option>
              <option value="Medium">Medium (Standard)</option>
              <option value="Low">Low (Planned)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Calculated Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as IncidentPriority)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="P1">P1 — Critical</option>
              <option value="P2">P2 — High</option>
              <option value="P3">P3 — Medium</option>
              <option value="P4">P4 — Low</option>
            </select>
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-4 ${allowAssign ? "sm:grid-cols-2" : ""}`}>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Assigned Department <span className="text-red-600">*</span>
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
          {allowAssign && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Assignee (Optional)
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Unassigned (Auto-route if P1)</option>
                {activeAgents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
