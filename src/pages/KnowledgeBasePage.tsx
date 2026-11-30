import React, { useMemo, useState } from "react";
import { BookOpen, Edit2, Eye, Plus, Search, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { useSmartIT } from "../context/SmartITContext";
import { KBArticle } from "../types/itsm";
import { Modal } from "../components/ui/Modal";
import { formatShortDate } from "../utils/formatters";
import { canAuthorKB, canDeleteKB } from "../utils/permissions";

const KB_CATEGORIES = [
  "All",
  "Network & VPN",
  "Identity & Access",
  "Cloud Infrastructure",
  "Security & Compliance",
  "Endpoint & MDM",
  "Enterprise Apps",
];

export function KnowledgeBasePage() {
  const {
    kbArticles,
    users,
    currentUser,
    saveKBArticle,
    deleteKBArticle,
    recordKBView,
    voteKBArticle,
  } = useSmartIT();

  const allowAuthorKb = canAuthorKB(currentUser?.role);
  const allowDeleteKb = canDeleteKB(currentUser?.role);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"All" | "Published" | "Draft">("All");
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    () => kbArticles[0]?.id ?? ""
  );
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<KBArticle | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState("Network & VPN");
  const [formSummary, setFormSummary] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formStatus, setFormStatus] = useState<"Published" | "Draft">("Published");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kbArticles.filter((k) => {
      if (category !== "All" && k.category !== category) return false;
      if (statusFilter !== "All" && k.status !== statusFilter) return false;
      if (q) {
        const hay = `${k.id} ${k.title} ${k.summary} ${k.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [kbArticles, search, category, statusFilter]);

  const activeArticle =
    filtered.find((k) => k.id === selectedArticleId) ?? filtered[0] ?? null;

  const openNewModal = () => {
    setEditingArticle(null);
    setFormTitle("");
    setFormCategory("Network & VPN");
    setFormSummary("");
    setFormContent("");
    setFormStatus("Published");
    setErrors({});
    setEditorOpen(true);
  };

  const openEditModal = (article: KBArticle) => {
    setEditingArticle(article);
    setFormTitle(article.title);
    setFormCategory(article.category);
    setFormSummary(article.summary);
    setFormContent(article.content);
    setFormStatus(article.status);
    setErrors({});
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (formTitle.trim().length < 6) nextErrors.title = "Title must be at least 6 characters.";
    if (formSummary.trim().length < 10) nextErrors.summary = "Summary must be at least 10 characters.";
    if (formContent.trim().length < 20) nextErrors.content = "Article body must be at least 20 characters.";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const saved = await saveKBArticle({
      id: editingArticle?.id,
      title: formTitle.trim(),
      category: formCategory,
      summary: formSummary.trim(),
      content: formContent.trim(),
      authorId: editingArticle?.authorId ?? currentUser?.id ?? "usr-sarah",
      status: formStatus,
      readTimeMins: Math.max(1, Math.round(formContent.split(/\s+/).length / 180)),
    });
    if (saved) {
      setSelectedArticleId(saved.id);
      setEditorOpen(false);
    }
  };

  const selectArticle = (id: string) => {
    setSelectedArticleId(id);
    recordKBView(id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Knowledge Base
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Standardized runbooks, diagnostic playbooks, and governance documentation.
          </p>
        </div>

        {allowAuthorKb && (
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New Article</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search runbooks, error codes, or commands..."
            className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          {KB_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "All" ? "All Categories" : c}
            </option>
          ))}
        </select>

        {allowAuthorKb && (
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            {(["All", "Published", "Draft"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Two-Column Article Index + Reader */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          {filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No matching Knowledge Base articles
              </p>
              {allowAuthorKb && (
                <button
                  type="button"
                  onClick={openNewModal}
                  className="mt-3 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Create First Article
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((art) => {
                const isSelected = activeArticle?.id === art.id;
                return (
                  <li key={art.id}>
                    <button
                      type="button"
                      onClick={() => selectArticle(art.id)}
                      className={`w-full px-5 py-4 text-left transition-colors ${
                        isSelected
                          ? "bg-blue-50/70 dark:bg-blue-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {art.id} · {art.category}
                        </span>
                        <span>{art.status}</span>
                      </div>
                      <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {art.title}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {art.summary}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          {activeArticle ? (
            <article className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {activeArticle.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeArticle.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeArticle.status}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeArticle.readTimeMins} min read</span>
                  </div>
                  <h2 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {activeArticle.title}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Author:{" "}
                    {users.find((u) => u.id === activeArticle.authorId)?.name ?? "SmartIT Team"} ·
                    Updated {formatShortDate(activeArticle.updatedAt)} ·{" "}
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Eye className="h-3 w-3" /> {activeArticle.views} views
                    </span>
                  </p>
                </div>

                {(allowAuthorKb || allowDeleteKb) && (
                  <div className="flex items-center gap-2">
                    {allowAuthorKb && (
                      <button
                        type="button"
                        onClick={() => openEditModal(activeArticle)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    {allowDeleteKb && (
                      <button
                        type="button"
                        onClick={() => deleteKBArticle(activeArticle.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {activeArticle.summary}
              </p>

              <div className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50/70 p-4 font-sans text-xs leading-6 text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200">
                {activeArticle.content}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Was this runbook helpful for resolving an incident?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(votedIds[activeArticle.id])}
                    onClick={() => {
                      voteKBArticle(activeArticle.id, true);
                      setVotedIds((p) => ({ ...p, [activeArticle.id]: true }));
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span className="font-mono tabular-nums">{activeArticle.helpfulCount}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(votedIds[activeArticle.id])}
                    onClick={() => {
                      voteKBArticle(activeArticle.id, false);
                      setVotedIds((p) => ({ ...p, [activeArticle.id]: true }));
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    <span className="font-mono tabular-nums">{activeArticle.notHelpfulCount}</span>
                  </button>
                </div>
              </div>
            </article>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center text-center text-slate-500">
              <BookOpen className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium">Select an article to view runbook steps</p>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingArticle ? `Edit ${editingArticle.id}` : "Create Knowledge Base Article"}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="kb-article-form"
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingArticle ? "Save Changes" : "Publish Article"}
            </button>
          </>
        }
      >
        <form id="kb-article-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Article Title *
            </label>
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {KB_CATEGORIES.filter((c) => c !== "All").map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Publication Status
              </label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as "Published" | "Draft")}
                className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Published">Published</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Executive Summary *
            </label>
            <input
              type="text"
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.summary && <p className="mt-1 text-xs text-red-600">{errors.summary}</p>}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Runbook Content *
            </label>
            <textarea
              rows={7}
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.content && <p className="mt-1 text-xs text-red-600">{errors.content}</p>}
          </div>
        </form>
      </Modal>
    </div>
  );
}
