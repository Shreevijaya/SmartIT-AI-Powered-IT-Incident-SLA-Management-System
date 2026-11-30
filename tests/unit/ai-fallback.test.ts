import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRuleBasedClassificationFallback,
  buildRuleBasedTriageFallback,
} from "../../src/utils/aiFallback.ts";
import type { Department, Incident, KBArticle } from "../../src/types/itsm.ts";

const DEPARTMENTS: Department[] = [
  {
    id: "dept-infra",
    name: "Infrastructure & Cloud",
    code: "INFRA",
    leadId: "usr-marcus",
    emailAlias: "cloud-ops@smartit.corp",
    slaTier: "Platinum",
    costCenter: "CC-4100",
    description: "Cloud & K8s",
  },
  {
    id: "dept-sec",
    name: "Security Operations",
    code: "SECOPS",
    leadId: "usr-priya",
    emailAlias: "secops@smartit.corp",
    slaTier: "Platinum",
    costCenter: "CC-4200",
    description: "IAM & Security",
  },
  {
    id: "dept-net",
    name: "Network Engineering",
    code: "NETENG",
    leadId: "usr-david",
    emailAlias: "noc@smartit.corp",
    slaTier: "Platinum",
    costCenter: "CC-4150",
    description: "VPN & Core Network",
  },
];

const KB_ARTICLES: KBArticle[] = [
  {
    id: "KB-203",
    title: "Resolving Okta / SAML 2.0 Assertion Timestamp Skew Errors",
    category: "Identity & Access",
    summary: "Verify NTP sync on IdP relays.",
    content: "Steps...",
    authorId: "usr-priya",
    status: "Published",
    views: 100,
    helpfulCount: 10,
    notHelpfulCount: 0,
    updatedAt: new Date().toISOString(),
    readTimeMins: 3,
  },
  {
    id: "KB-200",
    title: "Draft Security Internal Draft",
    category: "Network & VPN",
    summary: "Draft only",
    content: "Draft steps...",
    authorId: "usr-david",
    status: "Draft",
    views: 5,
    helpfulCount: 0,
    notHelpfulCount: 0,
    updatedAt: new Date().toISOString(),
    readTimeMins: 2,
  },
];

test("buildRuleBasedClassificationFallback maps Okta SSO outage to Identity & Access P1", () => {
  const result = buildRuleBasedClassificationFallback({
    title: "Production Okta SAML outage blocking login for all users",
    description: "Employees are unable to login via SSO across Finance ERP.",
    affectedService: "Enterprise SSO",
    departments: DEPARTMENTS,
  });

  assert.equal(result.source, "fallback");
  assert.equal(result.suggestedCategory, "Identity & Access");
  assert.equal(result.suggestedDepartmentId, "dept-sec");
  assert.equal(result.recommendedPriority, "P1");
  assert.equal(result.recommendedImpact, "High");
  assert.equal(result.recommendedUrgency, "High");
});

test("buildRuleBasedTriageFallback matches Published KB and ignores Draft KB", () => {
  const ssoIncident: Incident = {
    id: "INC-1047",
    title: "Okta SAML assertion clock skew",
    description: "Timeout and SAML assertion failures on NetSuite",
    status: "In Progress",
    priority: "P2",
    impact: "Medium",
    urgency: "High",
    category: "Identity & Access",
    departmentId: "dept-sec",
    requesterId: "usr-owen",
    assigneeId: "usr-priya",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    responseDueAt: new Date().toISOString(),
    resolutionDueAt: new Date().toISOString(),
    slaPaused: false,
    affectedService: "Okta SSO",
    comments: [],
    activityLog: [],
  };

  const triageSso = buildRuleBasedTriageFallback({
    incident: ssoIncident,
    departments: DEPARTMENTS,
    kbArticles: KB_ARTICLES,
  });
  assert.equal(triageSso.matchedKbId, "KB-203");
  assert.ok(triageSso.resolutionSteps.length >= 4);

  const vpnIncident: Incident = {
    ...ssoIncident,
    id: "INC-1048",
    title: "VPN gateway BGP timeout",
    description: "Packet loss on WireGuard VPN concentrator",
    category: "Network & VPN",
    affectedService: "VPN",
  };
  const triageVpn = buildRuleBasedTriageFallback({
    incident: vpnIncident,
    departments: DEPARTMENTS,
    kbArticles: KB_ARTICLES,
  });
  // Only KB-200 exists for Network & VPN and it's Draft, so must NOT match
  assert.equal(triageVpn.matchedKbId, null);
});
