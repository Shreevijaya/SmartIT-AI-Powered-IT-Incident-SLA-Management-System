export type NavPage =
  | "dashboard"
  | "incidents"
  | "incident-details"
  | "sla"
  | "ai-assistant"
  | "knowledge-base"
  | "reports"
  | "users"
  | "departments"
  | "notifications"
  | "settings";

export type IncidentStatus = "New" | "In Progress" | "Pending" | "Resolved" | "Closed";
export type IncidentPriority = "P1" | "P2" | "P3" | "P4";
export type ImpactUrgency = "High" | "Medium" | "Low";

export type UserRole = "Admin" | "Manager" | "Engineer" | "Analyst" | "Requester";
export type UserStatus = "Active" | "Away" | "Deactivated";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  departmentId: string;
  status: UserStatus;
  phone: string;
  avatarUrl?: string;
  lastActiveAt: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  leadId: string;
  emailAlias: string;
  slaTier: "Platinum" | "Gold" | "Standard";
  costCenter: string;
  description: string;
}

export interface IncidentComment {
  id: string;
  authorId: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  attachmentName?: string;
}

export interface IncidentActivity {
  id: string;
  actorId: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  impact: ImpactUrgency;
  urgency: ImpactUrgency;
  category: string;
  departmentId: string;
  requesterId: string;
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
  responseDueAt: string;
  resolutionDueAt: string;
  firstRespondedAt?: string;
  resolvedAt?: string;
  slaPaused: boolean;
  slaPausedReason?: string;
  affectedService: string;
  comments: IncidentComment[];
  activityLog: IncidentActivity[];
}

export interface SLAPolicy {
  id: string;
  name: string;
  priority: IncidentPriority;
  responseTargetMins: number;
  resolutionTargetMins: number;
  businessHoursOnly: boolean;
  escalationThresholdPct: number;
  escalateToRole: UserRole;
  active: boolean;
  description: string;
}

export interface KBArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  authorId: string;
  status: "Published" | "Draft";
  views: number;
  helpfulCount: number;
  notHelpfulCount: number;
  updatedAt: string;
  readTimeMins: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: "sla" | "assignment" | "incident" | "system";
  read: boolean;
  createdAt: string;
  targetPage: NavPage;
  targetId?: string;
}

export interface WorkspaceSettings {
  orgName: string;
  supportEmail: string;
  timezone: string;
  defaultPriority: IncidentPriority;
  autoAssignCritical: boolean;
  slaWarningThresholdPct: number;
  digestFrequency: "Realtime" | "Hourly" | "Daily";
  theme: "light" | "dark";
  compactTables: boolean;
}

export interface AIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface AiTriageResult {
  suggestedCategory: string;
  classificationRationale: string;
  suggestedDepartmentId?: string | null;
  recommendedPriority: IncidentPriority;
  recommendedImpact: ImpactUrgency;
  recommendedUrgency: ImpactUrgency;
  priorityRationale: string;
  incidentSummary: string;
  probableCause: string;
  resolutionSteps: string[];
  matchedKbId?: string | null;
  resolutionSummary: string;
  draftReply: string;
  confidenceScore: number;
  validated: boolean;
  validationWarnings: string[];
  source: "gemini" | "fallback";
}

export interface AiClassificationResult {
  suggestedCategory: string;
  classificationRationale: string;
  suggestedDepartmentId?: string | null;
  recommendedPriority: IncidentPriority;
  recommendedImpact: ImpactUrgency;
  recommendedUrgency: ImpactUrgency;
  priorityRationale: string;
  confidenceScore: number;
  validated: boolean;
  validationWarnings: string[];
  source: "gemini" | "fallback";
}

