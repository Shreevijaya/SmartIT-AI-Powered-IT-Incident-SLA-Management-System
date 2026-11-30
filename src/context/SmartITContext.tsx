import React, { createContext, useCallback, useContext, useState, useEffect } from "react";
import {
  AIChatMessage,
  AppNotification,
  Department,
  Incident,
  IncidentPriority,
  IncidentStatus,
  KBArticle,
  NavPage,
  SLAPolicy,
  User,
  WorkspaceSettings,
} from "../types/itsm";
import { signInWithPopup, signOut } from "firebase/auth";
import { firebaseAuth, googleAuthProvider } from "../lib/firebase";
import { ApiError, apiClient, setAuthToken } from "../services/api";
import { canManageSettings } from "../utils/permissions";

export interface CreateIncidentInput {
  title: string;
  description: string;
  priority: IncidentPriority;
  impact: "High" | "Medium" | "Low";
  urgency: "High" | "Medium" | "Low";
  category: string;
  departmentId: string;
  assigneeId: string | null;
  affectedService: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  title?: string;
  departmentId?: string;
}

interface WorkspaceState {
  currentUser: User | null;
  incidents: Incident[];
  slaPolicies: SLAPolicy[];
  kbArticles: KBArticle[];
  users: User[];
  departments: Department[];
  notifications: AppNotification[];
  settings: WorkspaceSettings;
  aiMessages: AIChatMessage[];
}

const DEFAULT_UNAUTHED_SETTINGS: WorkspaceSettings = {
  orgName: "SmartIT",
  supportEmail: "",
  timezone: "America/Los_Angeles (PST)",
  defaultPriority: "P3",
  autoAssignCritical: true,
  slaWarningThresholdPct: 75,
  digestFrequency: "Realtime",
  theme: "light",
  compactTables: false,
};

function getEmptyUnauthedState(
  preservedDepartments: Department[] = []
): WorkspaceState {
  return {
    currentUser: null,
    incidents: [],
    slaPolicies: [],
    kbArticles: [],
    users: [],
    departments: preservedDepartments,
    notifications: [],
    settings: DEFAULT_UNAUTHED_SETTINGS,
    aiMessages: [],
  };
}

interface SmartITContextValue {
  currentUser: User | null;
  authLoading: boolean;
  bootstrapLoading: boolean;
  demoLoginEnabled: boolean;
  demoUsers: User[];
  activePage: NavPage;
  selectedIncidentId: string | null;
  incidentFilterPreset: {
    assigneeId?: string;
    status?: IncidentStatus;
    priority?: IncidentPriority;
  } | null;
  globalSearchQuery: string;
  incidents: Incident[];
  slaPolicies: SLAPolicy[];
  kbArticles: KBArticle[];
  users: User[];
  departments: Department[];
  notifications: AppNotification[];
  settings: WorkspaceSettings;
  aiMessages: AIChatMessage[];
  toastMessage: { id: string; text: string; tone: "success" | "info" | "error" } | null;

  navigate: (
    page: NavPage,
    options?: {
      incidentId?: string;
      preset?: { assigneeId?: string; status?: IncidentStatus; priority?: IncidentPriority };
    }
  ) => void;
  setGlobalSearchQuery: (q: string) => void;
  showToast: (text: string, tone?: "success" | "info" | "error") => void;
  dismissToast: () => void;

  loginWithCredentials: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  registerAccount: (input: RegisterInput) => Promise<{ ok: boolean; error?: string }>;
  loginAsUser: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  refreshWorkspace: () => Promise<void>;

  createIncident: (input: CreateIncidentInput) => Promise<Incident | null>;
  updateIncident: (id: string, patch: Partial<Incident>, auditSummary?: string) => Promise<void>;
  bulkUpdateIncidents: (
    ids: string[],
    patch: Partial<Incident>,
    auditSummary: string
  ) => Promise<void>;
  addIncidentComment: (
    incidentId: string,
    body: string,
    isInternal: boolean,
    attachmentName?: string
  ) => Promise<void>;

  saveSLAPolicy: (policy: Omit<SLAPolicy, "id"> & { id?: string }) => Promise<void>;
  toggleSLAPolicy: (id: string) => Promise<void>;
  deleteSLAPolicy: (id: string) => Promise<void>;

  saveKBArticle: (
    article: Omit<
      KBArticle,
      "id" | "views" | "helpfulCount" | "notHelpfulCount" | "updatedAt"
    > & { id?: string }
  ) => Promise<KBArticle | null>;
  deleteKBArticle: (id: string) => Promise<void>;
  recordKBView: (id: string) => Promise<void>;
  voteKBArticle: (id: string, helpful: boolean) => Promise<void>;

  saveUser: (
    user: Omit<User, "id" | "lastActiveAt"> & { id?: string; newPassword?: string }
  ) => Promise<boolean>;
  toggleUserStatus: (id: string) => Promise<void>;

  saveDepartment: (dept: Omit<Department, "id"> & { id?: string }) => Promise<boolean>;
  deleteDepartment: (id: string) => Promise<void>;

  markNotificationRead: (id: string, read?: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  setAiMessages: React.Dispatch<React.SetStateAction<AIChatMessage[]>>;
  resetWorkspaceData: () => Promise<void>;
}

const SmartITContext = createContext<SmartITContextValue | null>(null);

export function SmartITProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(() => getEmptyUnauthedState());
  const [authLoading, setAuthLoading] = useState(false);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(false);
  const [demoUsers, setDemoUsers] = useState<User[]>([]);
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [incidentFilterPreset, setIncidentFilterPreset] = useState<{
    assigneeId?: string;
    status?: IncidentStatus;
    priority?: IncidentPriority;
  } | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [toastMessage, setToastMessage] = useState<{
    id: string;
    text: string;
    tone: "success" | "info" | "error";
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const boot = await apiClient.bootstrap();
        if (!active) return;
        setDemoLoginEnabled(boot.demoLoginEnabled);
        setDemoUsers(boot.demoUsers);
        setState((prev) => ({
          ...prev,
          departments: prev.currentUser ? prev.departments : boot.departments,
        }));
      } catch {
        // Login screen can still authenticate via credentials or Google SSO
      } finally {
        if (active) setBootstrapLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [state.settings.theme]);

  const showToast = useCallback(
    (text: string, tone: "success" | "info" | "error" = "success") => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setToastMessage({ id, text, tone });
      window.setTimeout(() => {
        setToastMessage((prev) => (prev?.id === id ? null : prev));
      }, 3800);
    },
    []
  );

  const dismissToast = () => setToastMessage(null);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      const msg = err instanceof ApiError ? err.message : fallback;
      showToast(msg, "error");
      return msg;
    },
    [showToast]
  );

  const hydrateWorkspace = useCallback(
    async (authenticatedUser?: User) => {
      const [
        incPage,
        slaPolicies,
        kbArticles,
        userPage,
        departments,
        notifications,
        settings,
      ] = await Promise.all([
        apiClient.listIncidents(),
        apiClient.listSlaPolicies(),
        apiClient.listKbArticles(),
        apiClient.listUsers(),
        apiClient.listDepartments(),
        apiClient.listNotifications(),
        apiClient.getSettings(),
      ]);

      setState((prev) => ({
        ...prev,
        currentUser: authenticatedUser ?? prev.currentUser,
        incidents: incPage.content,
        slaPolicies,
        kbArticles,
        users: userPage.content,
        departments,
        notifications,
        settings,
      }));
      setSelectedIncidentId((curr) => curr ?? incPage.content[0]?.id ?? null);
    },
    []
  );

  const refreshWorkspace = useCallback(async () => {
    try {
      await hydrateWorkspace();
    } catch (err) {
      handleApiError(err, "Unable to refresh workspace data.");
    }
  }, [hydrateWorkspace, handleApiError]);

  const navigate: SmartITContextValue["navigate"] = (page, options) => {
    if (options?.incidentId) {
      setSelectedIncidentId(options.incidentId);
    }
    if (options?.preset !== undefined) {
      setIncidentFilterPreset(options.preset);
    } else if (page !== "incidents") {
      setIncidentFilterPreset(null);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loginWithCredentials = async (email: string, password: string) => {
    setAuthLoading(true);
    try {
      const auth = await apiClient.login(email.trim(), password);
      setAuthToken(auth.token);
      await hydrateWorkspace(auth.user);
      setActivePage("dashboard");
      showToast(`Signed in as ${auth.user.name}`, "info");
      return { ok: true };
    } catch (err) {
      setAuthToken(null);
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : "Unable to authenticate.",
      };
    } finally {
      setAuthLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(firebaseAuth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const auth = await apiClient.googleLogin(idToken);
      setAuthToken(auth.token);
      await hydrateWorkspace(auth.user);
      setActivePage("dashboard");
      showToast(`Signed in as ${auth.user.name}`, "info");
      return { ok: true };
    } catch (err) {
      setAuthToken(null);
      const code = (err as { code?: string })?.code;
      const msg =
        code === "auth/popup-closed-by-user"
          ? "Google sign-in popup was closed before completion."
          : err instanceof ApiError
            ? err.message
            : "Google Sign-In failed.";
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const registerAccount = async (input: RegisterInput) => {
    setAuthLoading(true);
    try {
      const auth = await apiClient.register(input);
      setAuthToken(auth.token);
      await hydrateWorkspace(auth.user);
      setActivePage("dashboard");
      showToast(`Account created — welcome, ${auth.user.name}`, "success");
      return { ok: true };
    } catch (err) {
      setAuthToken(null);
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : "Registration failed.",
      };
    } finally {
      setAuthLoading(false);
    }
  };

  const loginAsUser = async (userId: string) => {
    setAuthLoading(true);
    try {
      const auth = await apiClient.demoSession(userId);
      setAuthToken(auth.token);
      await hydrateWorkspace(auth.user);
      setActivePage("dashboard");
      showToast(`Signed in as ${auth.user.name}`, "info");
      return { ok: true };
    } catch (err) {
      setAuthToken(null);
      const msg = handleApiError(err, "Unable to open role session.");
      return { ok: false, error: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    setAuthToken(null);
    void signOut(firebaseAuth).catch(() => undefined);
    setState((prev) => getEmptyUnauthedState(prev.departments));
    setSelectedIncidentId(null);
    setActivePage("dashboard");
  };

  const createIncident = async (input: CreateIncidentInput): Promise<Incident | null> => {
    try {
      const created = await apiClient.createIncident({
        title: input.title.trim(),
        description: input.description.trim(),
        priority: input.priority,
        impact: input.impact,
        urgency: input.urgency,
        category: input.category,
        departmentId: input.departmentId,
        assigneeId: input.assigneeId || null,
        affectedService: input.affectedService.trim() || input.category,
      });
      const notifications = await apiClient.listNotifications();
      setState((prev) => ({
        ...prev,
        incidents: [created, ...prev.incidents],
        notifications,
      }));
      showToast(`Created incident ${created.id}`);
      return created;
    } catch (err) {
      handleApiError(err, "Failed to create incident.");
      return null;
    }
  };

  const updateIncident = async (
    id: string,
    patch: Partial<Incident>,
    auditSummary?: string
  ) => {
    try {
      const payload: Record<string, unknown> = { ...patch, auditSummary };
      if (patch.assigneeId === null) {
        delete payload.assigneeId;
        payload.clearAssignee = true;
      }
      const updated = await apiClient.updateIncident(id, payload);
      setState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) => (inc.id === id ? updated : inc)),
      }));
      if (auditSummary) {
        showToast(`${id}: ${auditSummary}`);
      }
    } catch (err) {
      handleApiError(err, `Failed to update incident ${id}.`);
    }
  };

  const bulkUpdateIncidents = async (
    ids: string[],
    patch: Partial<Incident>,
    auditSummary: string
  ) => {
    try {
      const updatedList = await apiClient.bulkUpdateIncidents({
        ids,
        status: patch.status,
        assigneeId: patch.assigneeId ?? undefined,
        auditSummary,
      });
      const map = new Map(updatedList.map((u) => [u.id, u]));
      setState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) => map.get(inc.id) ?? inc),
      }));
      showToast(`Updated ${ids.length} incident${ids.length === 1 ? "" : "s"}`);
    } catch (err) {
      handleApiError(err, "Bulk update failed.");
    }
  };

  const addIncidentComment = async (
    incidentId: string,
    body: string,
    isInternal: boolean,
    attachmentName?: string
  ) => {
    try {
      const updated = await apiClient.addIncidentComment(incidentId, {
        body: body.trim(),
        isInternal,
        attachmentName: attachmentName?.trim() || undefined,
      });
      setState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) => (inc.id === incidentId ? updated : inc)),
      }));
      showToast(isInternal ? "Work note added" : "Reply sent to requester");
    } catch (err) {
      handleApiError(err, "Unable to save comment.");
    }
  };

  const saveSLAPolicy = async (policy: Omit<SLAPolicy, "id"> & { id?: string }) => {
    try {
      const payload: Omit<SLAPolicy, "id"> = {
        name: policy.name,
        priority: policy.priority,
        responseTargetMins: policy.responseTargetMins,
        resolutionTargetMins: policy.resolutionTargetMins,
        businessHoursOnly: policy.businessHoursOnly,
        escalationThresholdPct: policy.escalationThresholdPct,
        escalateToRole: policy.escalateToRole,
        active: policy.active,
        description: policy.description,
      };
      if (policy.id) {
        const updated = await apiClient.updateSlaPolicy(policy.id, payload);
        setState((prev) => ({
          ...prev,
          slaPolicies: prev.slaPolicies.map((p) => (p.id === policy.id ? updated : p)),
        }));
      } else {
        const created = await apiClient.createSlaPolicy(payload);
        setState((prev) => ({
          ...prev,
          slaPolicies: [created, ...prev.slaPolicies],
        }));
      }
      showToast(policy.id ? "SLA policy updated" : "SLA policy created");
    } catch (err) {
      handleApiError(err, "Unable to save SLA policy.");
    }
  };

  const toggleSLAPolicy = async (id: string) => {
    try {
      const updated = await apiClient.toggleSlaPolicy(id);
      setState((prev) => ({
        ...prev,
        slaPolicies: prev.slaPolicies.map((p) => (p.id === id ? updated : p)),
      }));
      showToast("SLA policy status updated");
    } catch (err) {
      handleApiError(err, "Unable to toggle SLA policy.");
    }
  };

  const deleteSLAPolicy = async (id: string) => {
    try {
      await apiClient.deleteSlaPolicy(id);
      setState((prev) => ({
        ...prev,
        slaPolicies: prev.slaPolicies.filter((p) => p.id !== id),
      }));
      showToast("SLA policy removed");
    } catch (err) {
      handleApiError(err, "Unable to remove SLA policy.");
    }
  };

  const saveKBArticle: SmartITContextValue["saveKBArticle"] = async (article) => {
    try {
      const payload = {
        title: article.title,
        category: article.category,
        summary: article.summary,
        content: article.content,
        status: article.status,
        readTimeMins: article.readTimeMins,
      };
      let saved: KBArticle;
      if (article.id) {
        saved = await apiClient.updateKbArticle(article.id, payload);
        setState((prev) => ({
          ...prev,
          kbArticles: prev.kbArticles.map((k) => (k.id === article.id ? saved : k)),
        }));
      } else {
        saved = await apiClient.createKbArticle(payload);
        setState((prev) => ({
          ...prev,
          kbArticles: [saved, ...prev.kbArticles],
        }));
      }
      showToast(article.id ? "Knowledge article updated" : "Knowledge article created");
      return saved;
    } catch (err) {
      handleApiError(err, "Unable to save Knowledge Base article.");
      return null;
    }
  };

  const deleteKBArticle = async (id: string) => {
    try {
      await apiClient.deleteKbArticle(id);
      setState((prev) => ({
        ...prev,
        kbArticles: prev.kbArticles.filter((k) => k.id !== id),
      }));
      showToast("Knowledge article deleted");
    } catch (err) {
      handleApiError(err, "Unable to delete Knowledge Base article.");
    }
  };

  const recordKBView = async (id: string) => {
    try {
      const updated = await apiClient.recordKbView(id);
      setState((prev) => ({
        ...prev,
        kbArticles: prev.kbArticles.map((k) => (k.id === id ? updated : k)),
      }));
    } catch {
      // Non-blocking telemetry view increment
    }
  };

  const voteKBArticle = async (id: string, helpful: boolean) => {
    try {
      const updated = await apiClient.voteKbArticle(id, helpful);
      setState((prev) => ({
        ...prev,
        kbArticles: prev.kbArticles.map((k) => (k.id === id ? updated : k)),
      }));
      showToast("Feedback recorded");
    } catch (err) {
      handleApiError(err, "Unable to submit article vote.");
    }
  };

  const saveUser = async (
    user: Omit<User, "id" | "lastActiveAt"> & { id?: string; newPassword?: string }
  ): Promise<boolean> => {
    try {
      const payload: Record<string, unknown> = {
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
        departmentId: user.departmentId,
        status: user.status,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
      };
      if (user.newPassword && user.newPassword.trim().length >= 8) {
        payload.newPassword = user.newPassword.trim();
      }
      if (user.id) {
        const updated = await apiClient.updateUser(user.id, payload);
        setState((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.id === user.id ? updated : u)),
          currentUser: prev.currentUser?.id === user.id ? updated : prev.currentUser,
        }));
      } else {
        const created = await apiClient.createUser(payload);
        setState((prev) => ({
          ...prev,
          users: [created, ...prev.users],
        }));
      }
      showToast(user.id ? "User profile updated" : "User added to directory");
      return true;
    } catch (err) {
      handleApiError(err, "Unable to save user profile.");
      return false;
    }
  };

  const toggleUserStatus = async (id: string) => {
    try {
      const updated = await apiClient.toggleUserStatus(id);
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === id ? updated : u)),
      }));
      showToast("User status updated");
    } catch (err) {
      handleApiError(err, "Unable to change user status.");
    }
  };

  const saveDepartment = async (
    dept: Omit<Department, "id"> & { id?: string }
  ): Promise<boolean> => {
    try {
      const payload: Omit<Department, "id"> = {
        name: dept.name,
        code: dept.code,
        leadId: dept.leadId,
        emailAlias: dept.emailAlias,
        slaTier: dept.slaTier,
        costCenter: dept.costCenter,
        description: dept.description,
      };
      if (dept.id) {
        const updated = await apiClient.updateDepartment(dept.id, payload);
        setState((prev) => ({
          ...prev,
          departments: prev.departments.map((d) => (d.id === dept.id ? updated : d)),
        }));
      } else {
        const created = await apiClient.createDepartment(payload);
        setState((prev) => ({
          ...prev,
          departments: [created, ...prev.departments],
        }));
      }
      showToast(dept.id ? "Department updated" : "Department created");
      return true;
    } catch (err) {
      handleApiError(err, "Unable to save department.");
      return false;
    }
  };

  const deleteDepartment = async (id: string) => {
    try {
      await apiClient.deleteDepartment(id);
      setState((prev) => ({
        ...prev,
        departments: prev.departments.filter((d) => d.id !== id),
      }));
      showToast("Department removed");
    } catch (err) {
      handleApiError(err, "Unable to remove department.");
    }
  };

  const markNotificationRead = async (id: string, read = true) => {
    try {
      const updated = await apiClient.setNotificationRead(id, read);
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? updated : n)),
      }));
    } catch (err) {
      handleApiError(err, "Unable to update notification.");
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await apiClient.markAllNotificationsRead();
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      }));
      showToast("All notifications marked as read");
    } catch (err) {
      handleApiError(err, "Unable to mark notifications read.");
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await apiClient.deleteNotification(id);
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.filter((n) => n.id !== id),
      }));
    } catch (err) {
      handleApiError(err, "Unable to delete notification.");
    }
  };

  const updateSettings = async (patch: Partial<WorkspaceSettings>) => {
    const nextSettings: WorkspaceSettings = { ...state.settings, ...patch };
    setState((prev) => ({ ...prev, settings: nextSettings }));
    if (!canManageSettings(state.currentUser?.role)) {
      showToast("Display preference updated for current session", "info");
      return;
    }
    try {
      const saved = await apiClient.updateSettings(nextSettings);
      setState((prev) => ({ ...prev, settings: saved }));
      showToast("Settings saved");
    } catch (err) {
      handleApiError(err, "Unable to save workspace settings.");
    }
  };

  const setAiMessages: React.Dispatch<React.SetStateAction<AIChatMessage[]>> = (updater) => {
    setState((prev) => ({
      ...prev,
      aiMessages: typeof updater === "function" ? updater(prev.aiMessages) : updater,
    }));
  };

  const resetWorkspaceData = async () => {
    try {
      await apiClient.resetWorkspace();
      await hydrateWorkspace();
      setState((prev) => ({ ...prev, aiMessages: [] }));
      showToast("Workspace restored to default dataset", "info");
    } catch (err) {
      handleApiError(err, "Only Admin accounts can reset the workspace.");
    }
  };

  return (
    <SmartITContext.Provider
      value={{
        currentUser: state.currentUser,
        authLoading,
        bootstrapLoading,
        demoLoginEnabled,
        demoUsers,
        activePage,
        selectedIncidentId,
        incidentFilterPreset,
        globalSearchQuery,
        incidents: state.incidents,
        slaPolicies: state.slaPolicies,
        kbArticles: state.kbArticles,
        users: state.users,
        departments: state.departments,
        notifications: state.notifications,
        settings: state.settings,
        aiMessages: state.aiMessages,
        toastMessage,
        navigate,
        setGlobalSearchQuery,
        showToast,
        dismissToast,
        loginWithCredentials,
        loginWithGoogle,
        registerAccount,
        loginAsUser,
        logout,
        refreshWorkspace,
        createIncident,
        updateIncident,
        bulkUpdateIncidents,
        addIncidentComment,
        saveSLAPolicy,
        toggleSLAPolicy,
        deleteSLAPolicy,
        saveKBArticle,
        deleteKBArticle,
        recordKBView,
        voteKBArticle,
        saveUser,
        toggleUserStatus,
        saveDepartment,
        deleteDepartment,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        updateSettings,
        setAiMessages,
        resetWorkspaceData,
      }}
    >
      {children}
    </SmartITContext.Provider>
  );
}

export function useSmartIT() {
  const ctx = useContext(SmartITContext);
  if (!ctx) {
    throw new Error("useSmartIT must be used within SmartITProvider");
  }
  return ctx;
}
