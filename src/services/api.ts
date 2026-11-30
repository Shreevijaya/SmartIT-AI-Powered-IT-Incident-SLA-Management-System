import {
  AiClassificationResult,
  AiTriageResult,
  AppNotification,
  Department,
  Incident,
  KBArticle,
  SLAPolicy,
  User,
  WorkspaceSettings,
} from "../types/itsm";

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  user: User;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress?: string;
  createdAt: string;
}

// Keep JWT strictly in JS memory (never in localStorage or sessionStorage)
let inMemoryJwtToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryJwtToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryJwtToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (inMemoryJwtToken) {
    headers.Authorization = `Bearer ${inMemoryJwtToken}`;
  }

  const resp = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
  });

  if (resp.status === 204) {
    return undefined as T;
  }

  const text = await resp.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: resp.ok ? "Invalid server response." : text.slice(0, 200) };
    }
  }

  if (!resp.ok) {
    throw new ApiError(
      String(data.error || data.message || `Request failed (${resp.status})`),
      resp.status,
      typeof data.code === "string" ? data.code : undefined
    );
  }
  return data as T;
}

export interface BootstrapResponse {
  departments: Department[];
  demoLoginEnabled: boolean;
  demoUsers: User[];
}

export interface ReportsSummaryResponse {
  total: number;
  dailyTrend: Array<{ label: string; created: number; resolved: number }>;
}

export interface IncidentQueryParams {
  search?: string;
  status?: string;
  priority?: string;
  departmentId?: string;
  assigneeId?: string;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: string;
}

export interface UserQueryParams {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  size?: number;
}

export const apiClient = {
  // Public Bootstrap & Auth
  bootstrap: () => request<BootstrapResponse>("/auth/bootstrap"),
  googleLogin: (idToken: string) =>
    request<AuthResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    title?: string;
    departmentId?: string;
  }) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  demoSession: (userId: string) =>
    request<AuthResponse>("/auth/demo-session", {
      method: "POST",
      body: JSON.stringify({ userId }),
    }),

  // Workspace reads
  listIncidents: (params?: IncidentQueryParams) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.status && params.status !== "All") sp.set("status", params.status);
    if (params?.priority && params.priority !== "All") sp.set("priority", params.priority);
    if (params?.departmentId && params.departmentId !== "All") sp.set("departmentId", params.departmentId);
    if (params?.assigneeId && params.assigneeId !== "All") sp.set("assigneeId", params.assigneeId);
    if (params?.sortBy) sp.set("sortBy", params.sortBy);
    if (params?.sortDir) sp.set("sortDir", params.sortDir);
    sp.set("page", String(params?.page ?? 0));
    sp.set("size", String(params?.size ?? 200));
    return request<PagedResponse<Incident>>(`/incidents?${sp.toString()}`);
  },
  getIncident: (id: string) =>
    request<Incident>(`/incidents/${encodeURIComponent(id)}`),
  listSlaPolicies: () => request<SLAPolicy[]>("/sla-policies"),
  listKbArticles: () => request<KBArticle[]>("/kb-articles"),
  listUsers: (params?: UserQueryParams) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.role && params.role !== "All") sp.set("role", params.role);
    if (params?.status && params.status !== "All") sp.set("status", params.status);
    sp.set("page", String(params?.page ?? 0));
    sp.set("size", String(params?.size ?? 200));
    return request<PagedResponse<User>>(`/users?${sp.toString()}`);
  },
  listDepartments: () => request<Department[]>("/departments"),
  listNotifications: () => request<AppNotification[]>("/notifications"),
  getSettings: () => request<WorkspaceSettings>("/settings"),
  getReportsSummary: (params?: { days?: number; departmentId?: string; priority?: string }) => {
    const sp = new URLSearchParams();
    if (params?.days) sp.set("days", String(params.days));
    if (params?.departmentId && params.departmentId !== "All") sp.set("departmentId", params.departmentId);
    if (params?.priority && params.priority !== "All") sp.set("priority", params.priority);
    const qs = sp.toString();
    return request<ReportsSummaryResponse>(`/reports/summary${qs ? `?${qs}` : ""}`);
  },
  listAuditLogs: (page = 0, size = 25) =>
    request<PagedResponse<AuditLogItem>>(`/audit-logs?page=${page}&size=${size}`),

  // Incidents mutations
  createIncident: (payload: Record<string, unknown>) =>
    request<Incident>("/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateIncident: (id: string, payload: Record<string, unknown>) =>
    request<Incident>(`/incidents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  bulkUpdateIncidents: (payload: {
    ids: string[];
    status?: string;
    assigneeId?: string;
    auditSummary: string;
  }) =>
    request<Incident[]>("/incidents/bulk", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  addIncidentComment: (
    id: string,
    payload: { body: string; isInternal: boolean; attachmentName?: string }
  ) =>
    request<Incident>(`/incidents/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // SLA mutations
  createSlaPolicy: (payload: Omit<SLAPolicy, "id">) =>
    request<SLAPolicy>("/sla-policies", { method: "POST", body: JSON.stringify(payload) }),
  updateSlaPolicy: (id: string, payload: Omit<SLAPolicy, "id">) =>
    request<SLAPolicy>(`/sla-policies/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  toggleSlaPolicy: (id: string) =>
    request<SLAPolicy>(`/sla-policies/${encodeURIComponent(id)}/toggle`, { method: "PATCH" }),
  deleteSlaPolicy: (id: string) =>
    request<void>(`/sla-policies/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // KB mutations
  createKbArticle: (payload: Record<string, unknown>) =>
    request<KBArticle>("/kb-articles", { method: "POST", body: JSON.stringify(payload) }),
  updateKbArticle: (id: string, payload: Record<string, unknown>) =>
    request<KBArticle>(`/kb-articles/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  recordKbView: (id: string) =>
    request<KBArticle>(`/kb-articles/${encodeURIComponent(id)}/view`, { method: "POST" }),
  voteKbArticle: (id: string, helpful: boolean) =>
    request<KBArticle>(`/kb-articles/${encodeURIComponent(id)}/vote`, {
      method: "POST",
      body: JSON.stringify({ helpful }),
    }),
  deleteKbArticle: (id: string) =>
    request<void>(`/kb-articles/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Users mutations
  createUser: (payload: Record<string, unknown>) =>
    request<User>("/users", { method: "POST", body: JSON.stringify(payload) }),
  updateUser: (id: string, payload: Record<string, unknown>) =>
    request<User>(`/users/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  toggleUserStatus: (id: string) =>
    request<User>(`/users/${encodeURIComponent(id)}/toggle-status`, { method: "PATCH" }),

  // Departments mutations
  createDepartment: (payload: Omit<Department, "id">) =>
    request<Department>("/departments", { method: "POST", body: JSON.stringify(payload) }),
  updateDepartment: (id: string, payload: Omit<Department, "id">) =>
    request<Department>(`/departments/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteDepartment: (id: string) =>
    request<void>(`/departments/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Notifications
  setNotificationRead: (id: string, read: boolean) =>
    request<AppNotification>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: "PATCH",
      body: JSON.stringify({ read }),
    }),
  markAllNotificationsRead: () =>
    request<void>("/notifications/mark-all-read", { method: "POST" }),
  deleteNotification: (id: string) =>
    request<void>(`/notifications/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // Settings & Reset
  updateSettings: (payload: WorkspaceSettings) =>
    request<WorkspaceSettings>("/settings", { method: "PUT", body: JSON.stringify(payload) }),
  resetWorkspace: () => request<{ ok: boolean }>("/workspace/reset", { method: "POST" }),

  // AI
  aiChat: (payload: {
    messages: Array<{ role: "user" | "assistant"; content: string }>;
    workspaceContext?: string;
  }) =>
    request<{ reply: string }>("/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  aiClassify: (payload: {
    title: string;
    description: string;
    affectedService?: string;
    departments?: Array<{ id: string; name: string; code: string }>;
  }) =>
    request<{ classification: AiClassificationResult }>("/ai/classify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  aiTriage: (payload: {
    incident: {
      id: string;
      title: string;
      description: string;
      status?: string;
      category: string;
      priority: string;
      impact: string;
      urgency: string;
      affectedService?: string;
      comments?: Array<{ author: string; isInternal: boolean; body: string }>;
    };
    departments?: Array<{ id: string; name: string; code: string }>;
    kbArticles: Array<{ id: string; title: string; category: string; summary: string }>;
  }) =>
    request<{ triage: AiTriageResult }>("/ai/triage", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
