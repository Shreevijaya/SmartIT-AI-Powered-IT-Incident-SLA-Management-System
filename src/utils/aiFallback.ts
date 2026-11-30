import {
  AiClassificationResult,
  AiTriageResult,
  Department,
  ImpactUrgency,
  Incident,
  IncidentPriority,
  KBArticle,
} from "../types/itsm";

const KEYWORD_CATEGORY_RULES: Array<{ category: string; keywords: string[]; deptHints: string[] }> = [
  {
    category: "Identity & Access",
    keywords: ["sso", "saml", "okta", "mfa", "login", "auth", "ldap", "token", "password", "lockout"],
    deptHints: ["IAM", "SEC"],
  },
  {
    category: "Network & VPN",
    keywords: ["vpn", "dns", "dhcp", "firewall", "latency", "packet", "gateway", "wifi", "bgp", "vlan"],
    deptHints: ["NET", "INFRA"],
  },
  {
    category: "Database & Storage",
    keywords: ["postgres", "mysql", "sql", "db", "replica", "iops", "disk", "s3", "storage", "deadlock"],
    deptHints: ["DBA", "INFRA"],
  },
  {
    category: "Cloud Infrastructure",
    keywords: ["kubernetes", "k8s", "pod", "aws", "gcp", "terraform", "node", "autoscal", "ingress", "cdn"],
    deptHints: ["SRE", "INFRA", "CLOUD"],
  },
  {
    category: "Security & Compliance",
    keywords: ["phish", "malware", "edr", "cve", "cert", "tls", "breach", "dlp", "siem", "vulnerability"],
    deptHints: ["SEC", "SOC"],
  },
  {
    category: "Endpoint & MDM",
    keywords: ["intune", "jamf", "laptop", "macos", "windows", "mdm", "printer", "endpoint", "driver"],
    deptHints: ["EUC"],
  },
  {
    category: "Hardware & AV",
    keywords: ["conference", "zoom room", "projector", "dock", "monitor", "badge", "hardware"],
    deptHints: ["EUC", "AV"],
  },
  {
    category: "Enterprise Apps",
    keywords: ["erp", "crm", "salesforce", "sap", "jira", "slack", "workday", "payroll", "email"],
    deptHints: ["APPS", "ENT"],
  },
];

function inferCategoryAndDept(
  text: string,
  departments: Department[],
  fallbackCategory = "Enterprise Apps"
): { category: string; departmentId: string | null } {
  const lower = text.toLowerCase();
  for (const rule of KEYWORD_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const dept = departments.find((d) =>
        rule.deptHints.some((h) => d.code.toUpperCase().includes(h) || d.name.toUpperCase().includes(h))
      );
      return { category: rule.category, departmentId: dept?.id ?? departments[0]?.id ?? null };
    }
  }
  return { category: fallbackCategory, departmentId: departments[0]?.id ?? null };
}

function inferMatrix(text: string): {
  impact: ImpactUrgency;
  urgency: ImpactUrgency;
  priority: IncidentPriority;
} {
  const lower = text.toLowerCase();
  const isCritical = /(outage|down|all users|production|p1|sev1|unusable|breach|corrupt|unable to login)/.test(
    lower
  );
  const isHigh = /(degraded|timeout|slow|multiple|region|intermittent|error rate|certificate)/.test(
    lower
  );
  if (isCritical) return { impact: "High", urgency: "High", priority: "P1" };
  if (isHigh) return { impact: "High", urgency: "Medium", priority: "P2" };
  return { impact: "Medium", urgency: "Medium", priority: "P3" };
}

export function buildRuleBasedClassificationFallback(input: {
  title: string;
  description: string;
  affectedService?: string;
  departments: Department[];
}): AiClassificationResult {
  const combined = `${input.title} ${input.description} ${input.affectedService ?? ""}`;
  const { category, departmentId } = inferCategoryAndDept(combined, input.departments);
  const { impact, urgency, priority } = inferMatrix(combined);

  return {
    suggestedCategory: category,
    classificationRationale: `Rule-based keyword match mapped symptoms to "${category}".`,
    suggestedDepartmentId: departmentId,
    recommendedPriority: priority,
    recommendedImpact: impact,
    recommendedUrgency: urgency,
    priorityRationale: `ITIL fallback matrix evaluated ${impact} impact and ${urgency} urgency -> ${priority}.`,
    confidenceScore: 60,
    validated: true,
    validationWarnings: ["Generated using local rule-based fallback while Gemini AI was unavailable."],
    source: "fallback",
  };
}

export function buildRuleBasedTriageFallback(input: {
  incident: Incident;
  departments: Department[];
  kbArticles: KBArticle[];
}): AiTriageResult {
  const { incident, departments, kbArticles } = input;
  const combined = `${incident.title} ${incident.description} ${incident.affectedService}`;
  const { category, departmentId } = inferCategoryAndDept(
    combined,
    departments,
    incident.category
  );
  const { impact, urgency, priority } = inferMatrix(combined);

  const matchedKb = kbArticles.find(
    (k) =>
      k.status === "Published" &&
      (k.category === category ||
        k.title.toLowerCase().includes(category.split(" ")[0].toLowerCase()))
  );

  return {
    suggestedCategory: category,
    classificationRationale: `Rule-based keyword match mapped symptoms to "${category}".`,
    suggestedDepartmentId: departmentId,
    recommendedPriority: priority,
    recommendedImpact: impact,
    recommendedUrgency: urgency,
    priorityRationale: `ITIL fallback matrix evaluated ${impact} impact and ${urgency} urgency -> ${priority}.`,
    incidentSummary: `${incident.id} (${incident.status}): ${incident.title}. Affecting ${incident.affectedService}; ${incident.comments.length} timeline update(s) recorded.`,
    probableCause: `Suspected ${category} degradation or configuration fault on ${incident.affectedService}; awaiting live telemetry verification.`,
    resolutionSteps: [
      `Verify service availability and error telemetry for ${incident.affectedService}.`,
      "Confirm scope of impact across affected users and recent configuration/deployment changes.",
      matchedKb
        ? `Follow baseline runbook ${matchedKb.id} ("${matchedKb.title}").`
        : `Escalate diagnostics to ${departments.find((d) => d.id === departmentId)?.name ?? "owning support group"} if primary checks fail.`,
      "Validate recovery with requester before transitioning ticket to Resolved.",
    ],
    matchedKbId: matchedKb?.id ?? null,
    resolutionSummary: `Investigated ${incident.id} under ${category} (${incident.affectedService}); completed remediation checklist and verified service restoration.`,
    draftReply: `Hello, we are investigating ${incident.id} ("${incident.title}") affecting ${incident.affectedService}. Our engineering team is verifying service telemetry and will provide an update shortly.`,
    confidenceScore: 60,
    validated: true,
    validationWarnings: ["Generated using local rule-based fallback while Gemini AI was unavailable."],
    source: "fallback",
  };
}
