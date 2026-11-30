import crypto from "node:crypto";
import { count, eq } from "drizzle-orm";
import { db } from "./index.ts";
import {
  auditLogs,
  departments,
  incidentActivity,
  incidentComments,
  incidents,
  kbArticles,
  notifications,
  slaPolicies,
  users,
  workspaceSettings,
} from "./schema.ts";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const existing = Buffer.from(hashHex, "hex");
  if (candidate.length !== existing.length) return false;
  return crypto.timingSafeEqual(candidate, existing);
}

function buildSeedTimestamps() {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000);
  const minsFromNow = (m: number) => new Date(now + m * 60_000);
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);
  const daysAgo = (d: number) => new Date(now - d * 86_400_000);
  return { now: new Date(now), minsAgo, minsFromNow, hoursAgo, daysAgo };
}

export async function runSeedTransaction(wipeExisting: boolean): Promise<void> {
  const { now, minsAgo, minsFromNow, hoursAgo, daysAgo } = buildSeedTimestamps();

  const deptRows = [
    {
      id: "dept-infra",
      name: "Infrastructure & Cloud",
      code: "INFRA",
      leadId: "usr-marcus",
      emailAlias: "cloud-ops@smartit.corp",
      slaTier: "Platinum",
      costCenter: "CC-4100",
      description:
        "Kubernetes clusters, multi-region cloud networking, core storage, and CI/CD runners.",
    },
    {
      id: "dept-sec",
      name: "Security Operations",
      code: "SECOPS",
      leadId: "usr-priya",
      emailAlias: "secops@smartit.corp",
      slaTier: "Platinum",
      costCenter: "CC-4200",
      description:
        "Identity governance, SSO/MFA, endpoint detection, and vulnerability remediation.",
    },
    {
      id: "dept-euc",
      name: "End-User Computing",
      code: "EUC",
      leadId: "usr-sarah",
      emailAlias: "servicedesk@smartit.corp",
      slaTier: "Gold",
      costCenter: "CC-4300",
      description:
        "Workstation provisioning, VPN client support, SaaS access, and conference room AV.",
    },
    {
      id: "dept-apps",
      name: "Enterprise Applications",
      code: "ENTAPP",
      leadId: "usr-elena",
      emailAlias: "erp-support@smartit.corp",
      slaTier: "Gold",
      costCenter: "CC-4400",
      description:
        "ERP billing pipelines, CRM integrations, HRIS workflows, and internal portals.",
    },
    {
      id: "dept-net",
      name: "Network Engineering",
      code: "NETENG",
      leadId: "usr-david",
      emailAlias: "noc@smartit.corp",
      slaTier: "Platinum",
      costCenter: "CC-4150",
      description:
        "Core firewalls, SD-WAN branch links, DNS/DHCP, and campus wireless backbone.",
    },
  ];

  const userRows = [
    {
      id: "usr-sarah",
      name: "Sarah Chen",
      email: "sarah.chen@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Admin",
      title: "Director of IT Service Operations",
      departmentId: "dept-euc",
      status: "Active",
      phone: "+1 (415) 555-0142",
      avatarUrl: "/src/assets/images/avatar_sarah_chen_1795838039811.jpg",
      lastActiveAt: minsAgo(4),
    },
    {
      id: "usr-marcus",
      name: "Marcus Vance",
      email: "marcus.vance@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Engineer",
      title: "Principal Site Reliability Engineer",
      departmentId: "dept-infra",
      status: "Active",
      phone: "+1 (415) 555-0188",
      avatarUrl: "/src/assets/images/avatar_marcus_vance_1795838039403.jpg",
      lastActiveAt: minsAgo(9),
    },
    {
      id: "usr-priya",
      name: "Priya Patel",
      email: "priya.patel@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Manager",
      title: "Cybersecurity Operations Lead",
      departmentId: "dept-sec",
      status: "Active",
      phone: "+1 (415) 555-0165",
      avatarUrl: "/src/assets/images/avatar_priya_patel_1795838040807.jpg",
      lastActiveAt: minsAgo(16),
    },
    {
      id: "usr-elena",
      name: "Elena Rostova",
      email: "elena.rostova@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Engineer",
      title: "Senior Enterprise Systems Analyst",
      departmentId: "dept-apps",
      status: "Active",
      phone: "+1 (415) 555-0129",
      avatarUrl: null,
      lastActiveAt: minsAgo(35),
    },
    {
      id: "usr-david",
      name: "David Kim",
      email: "david.kim@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Engineer",
      title: "Staff Network Architect",
      departmentId: "dept-net",
      status: "Active",
      phone: "+1 (415) 555-0194",
      avatarUrl: null,
      lastActiveAt: hoursAgo(1),
    },
    {
      id: "usr-nina",
      name: "Nina Alvarez",
      email: "nina.alvarez@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Analyst",
      title: "Tier-2 Service Desk Analyst",
      departmentId: "dept-euc",
      status: "Away",
      phone: "+1 (415) 555-0117",
      avatarUrl: null,
      lastActiveAt: hoursAgo(3),
    },
    {
      id: "usr-owen",
      name: "Owen Brooks",
      email: "owen.brooks@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Requester",
      title: "VP of Revenue Operations",
      departmentId: "dept-apps",
      status: "Active",
      phone: "+1 (415) 555-0173",
      avatarUrl: null,
      lastActiveAt: hoursAgo(2),
    },
    {
      id: "usr-hana",
      name: "Hana Takahashi",
      email: "hana.takahashi@smartit.corp",
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      role: "Analyst",
      title: "Cloud Governance Specialist",
      departmentId: "dept-infra",
      status: "Deactivated",
      phone: "+1 (415) 555-0150",
      avatarUrl: null,
      lastActiveAt: daysAgo(12),
    },
  ];

  const slaRows = [
    {
      id: "sla-p1",
      name: "Critical Business Impact (P1)",
      priority: "P1",
      responseTargetMins: 15,
      resolutionTargetMins: 240,
      businessHoursOnly: false,
      escalationThresholdPct: 75,
      escalateToRole: "Manager",
      active: true,
      description:
        "24/7 response for production outages, security breaches, or enterprise-wide authentication failures.",
    },
    {
      id: "sla-p2",
      name: "High Priority Service Degradation (P2)",
      priority: "P2",
      responseTargetMins: 30,
      resolutionTargetMins: 480,
      businessHoursOnly: false,
      escalationThresholdPct: 80,
      escalateToRole: "Manager",
      active: true,
      description:
        "Severe performance degradation impacting a department or critical business workflow.",
    },
    {
      id: "sla-p3",
      name: "Standard Operational Request (P3)",
      priority: "P3",
      responseTargetMins: 120,
      resolutionTargetMins: 1440,
      businessHoursOnly: true,
      escalationThresholdPct: 80,
      escalateToRole: "Engineer",
      active: true,
      description:
        "Single-user disruption or non-blocking application defect during standard business hours.",
    },
    {
      id: "sla-p4",
      name: "Low Priority & Advisory (P4)",
      priority: "P4",
      responseTargetMins: 240,
      resolutionTargetMins: 4320,
      businessHoursOnly: true,
      escalationThresholdPct: 85,
      escalateToRole: "Analyst",
      active: true,
      description:
        "General hardware inquiries, software guidance, and scheduled maintenance requests.",
    },
  ];

  const incidentRows = [
    {
      id: "INC-1048",
      title: "US-West VPN concentrator TLS handshake timeouts",
      description:
        "Remote engineering teams connecting via the us-west-02 WireGuard/IKEv2 gateway are experiencing intermittent TLS handshake timeouts and dropped sessions every 12 minutes.",
      status: "In Progress",
      priority: "P1",
      impact: "High",
      urgency: "High",
      category: "Network & VPN",
      departmentId: "dept-net",
      requesterId: "usr-owen",
      assigneeId: "usr-david",
      affectedService: "Global Corporate VPN",
      createdAt: minsAgo(195),
      updatedAt: minsAgo(14),
      responseDueAt: minsAgo(180),
      resolutionDueAt: minsFromNow(45),
      firstRespondedAt: minsAgo(188),
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1047",
      title: "Okta SAML assertion clock skew blocking Finance ERP login",
      description:
        "18 users in Finance Operations receive 'Invalid SAML Assertion Timestamp' when authenticating into NetSuite ERP via enterprise SSO.",
      status: "In Progress",
      priority: "P1",
      impact: "High",
      urgency: "High",
      category: "Identity & Access",
      departmentId: "dept-sec",
      requesterId: "usr-owen",
      assigneeId: "usr-priya",
      affectedService: "Enterprise SSO / NetSuite",
      createdAt: minsAgo(265),
      updatedAt: minsAgo(8),
      responseDueAt: minsAgo(250),
      resolutionDueAt: minsAgo(25),
      firstRespondedAt: minsAgo(256),
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1046",
      title: "Production Kubernetes worker node disk pressure on prod-eks-04",
      description:
        "Three worker nodes in prod-eks-04 report EphemeralStorage pressure above 86% due to unpruned container image layers from nightly builds.",
      status: "New",
      priority: "P2",
      impact: "Medium",
      urgency: "High",
      category: "Cloud Infrastructure",
      departmentId: "dept-infra",
      requesterId: "usr-marcus",
      assigneeId: "usr-marcus",
      affectedService: "Production Kubernetes Cluster",
      createdAt: minsAgo(110),
      updatedAt: minsAgo(45),
      responseDueAt: minsAgo(80),
      resolutionDueAt: minsFromNow(370),
      firstRespondedAt: minsAgo(95),
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1045",
      title: "Salesforce webhook queue latency delaying billing sync",
      description:
        "Order-to-cash webhook events from Salesforce are queuing in RabbitMQ with a 35-minute delay before reaching the invoicing microservice.",
      status: "In Progress",
      priority: "P2",
      impact: "Medium",
      urgency: "High",
      category: "Enterprise Apps",
      departmentId: "dept-apps",
      requesterId: "usr-owen",
      assigneeId: "usr-elena",
      affectedService: "Revenue Billing Pipeline",
      createdAt: hoursAgo(6),
      updatedAt: minsAgo(52),
      responseDueAt: hoursAgo(5.5),
      resolutionDueAt: minsFromNow(120),
      firstRespondedAt: hoursAgo(5.7),
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1044",
      title: "MacBook Pro MDM FileVault escrow key rotation failing on macOS 15.2",
      description:
        "Newly enrolled M4 MacBook Pros fail automated FileVault recovery key escrow during Jamf onboarding policy execution.",
      status: "Pending",
      priority: "P3",
      impact: "Low",
      urgency: "Medium",
      category: "Endpoint & MDM",
      departmentId: "dept-euc",
      requesterId: "usr-nina",
      assigneeId: "usr-nina",
      affectedService: "Jamf Pro MDM",
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(2),
      responseDueAt: hoursAgo(12),
      resolutionDueAt: minsFromNow(600),
      firstRespondedAt: hoursAgo(13),
      resolvedAt: null,
      slaPaused: true,
      slaPausedReason: "Awaiting vendor MDM patch",
    },
    {
      id: "INC-1043",
      title: "Boardroom A/V Crestron touch panel unresponsive after firmware push",
      description:
        "Executive Boardroom 4B wireless presentation console shows blank standby screen following overnight firmware schedule.",
      status: "New",
      priority: "P3",
      impact: "Medium",
      urgency: "Low",
      category: "Hardware & AV",
      departmentId: "dept-euc",
      requesterId: "usr-owen",
      assigneeId: null,
      affectedService: "HQ Conference AV",
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(3),
      responseDueAt: hoursAgo(1),
      resolutionDueAt: minsFromNow(1260),
      firstRespondedAt: null,
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1042",
      title: "PostgreSQL read-replica replication lag spike in EU-Central",
      description:
        "Analytics read replica eu-pg-ro-02 lagged 180 seconds behind primary during end-of-day warehouse ETL sync.",
      status: "Resolved",
      priority: "P2",
      impact: "Medium",
      urgency: "Medium",
      category: "Database & Storage",
      departmentId: "dept-infra",
      requesterId: "usr-elena",
      assigneeId: "usr-marcus",
      affectedService: "EU Analytics Warehouse",
      createdAt: daysAgo(1),
      updatedAt: hoursAgo(18),
      responseDueAt: daysAgo(1),
      resolutionDueAt: hoursAgo(16),
      firstRespondedAt: daysAgo(1),
      resolvedAt: hoursAgo(18),
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1041",
      title: "Phishing simulation report button missing in Outlook Web for EMEA",
      description:
        "Users in London and Berlin offices report the 'Report Suspicious Email' add-in missing from Outlook Web toolbar.",
      status: "Resolved",
      priority: "P3",
      impact: "Low",
      urgency: "Medium",
      category: "Security & Compliance",
      departmentId: "dept-sec",
      requesterId: "usr-nina",
      assigneeId: "usr-priya",
      affectedService: "Microsoft 365 Exchange",
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
      responseDueAt: daysAgo(2),
      resolutionDueAt: daysAgo(1),
      firstRespondedAt: daysAgo(2),
      resolvedAt: daysAgo(1),
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1040",
      title: "Branch office SD-WAN secondary LTE failover test failure in Austin",
      description:
        "Scheduled failover drill in Austin Branch 02 did not promote cellular uplink within the 30-second BGP hold timer.",
      status: "Closed",
      priority: "P2",
      impact: "Medium",
      urgency: "Medium",
      category: "Network & VPN",
      departmentId: "dept-net",
      requesterId: "usr-david",
      assigneeId: "usr-david",
      affectedService: "Branch SD-WAN",
      createdAt: daysAgo(4),
      updatedAt: daysAgo(3),
      responseDueAt: daysAgo(4),
      resolutionDueAt: daysAgo(3),
      firstRespondedAt: daysAgo(4),
      resolvedAt: daysAgo(3),
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1039",
      title: "Request for Tableau Creator license provisioning for FP&A intern cohort",
      description:
        "Provision 4 temporary Tableau Creator seats and read-only Snowflake finance schema roles for Q4 FP&A interns.",
      status: "Closed",
      priority: "P4",
      impact: "Low",
      urgency: "Low",
      category: "Identity & Access",
      departmentId: "dept-euc",
      requesterId: "usr-owen",
      assigneeId: "usr-nina",
      affectedService: "Tableau Cloud",
      createdAt: daysAgo(5),
      updatedAt: daysAgo(4),
      responseDueAt: daysAgo(5),
      resolutionDueAt: daysAgo(2),
      firstRespondedAt: daysAgo(5),
      resolvedAt: daysAgo(4),
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1038",
      title: "CI/CD GitHub Actions self-hosted runner macOS build cache corruption",
      description:
        "iOS release pipeline jobs on runner-mac-07 fail on Xcode derived data checksum mismatch.",
      status: "Resolved",
      priority: "P3",
      impact: "Medium",
      urgency: "Medium",
      category: "Cloud Infrastructure",
      departmentId: "dept-infra",
      requesterId: "usr-marcus",
      assigneeId: "usr-marcus",
      affectedService: "CI/CD Build Fleet",
      createdAt: daysAgo(6),
      updatedAt: daysAgo(5),
      responseDueAt: daysAgo(6),
      resolutionDueAt: daysAgo(5),
      firstRespondedAt: daysAgo(6),
      resolvedAt: daysAgo(5),
      slaPaused: false,
      slaPausedReason: null,
    },
    {
      id: "INC-1037",
      title: "Workday payroll export SFTP certificate expiration warning",
      description:
        "Automated monitoring flagged SFTP host key rotation scheduled in 48 hours for Workday payroll transfer endpoint.",
      status: "In Progress",
      priority: "P3",
      impact: "Medium",
      urgency: "Medium",
      category: "Enterprise Apps",
      departmentId: "dept-apps",
      requesterId: "usr-elena",
      assigneeId: "usr-elena",
      affectedService: "Workday Payroll SFTP",
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(1),
      responseDueAt: hoursAgo(6),
      resolutionDueAt: minsFromNow(960),
      firstRespondedAt: hoursAgo(7),
      resolvedAt: null,
      slaPaused: false,
      slaPausedReason: null,
    },
  ];

  const commentRows = [
    {
      id: "cmt-1048-1",
      incidentId: "INC-1048",
      authorId: "usr-david",
      body: "Captured packet traces on edge-gw-02; seeing asymmetric BGP path flapping from ISP transit peer B. Engaging carrier NOC and shifting primary traffic to us-west-01.",
      isInternal: false,
      attachmentName: null,
      createdAt: minsAgo(90),
    },
    {
      id: "cmt-1048-2",
      incidentId: "INC-1048",
      authorId: "usr-marcus",
      body: "Confirmed egress NAT pool utilization peaked at 91% during failover. Scaling secondary gateway nodes.",
      isInternal: true,
      attachmentName: "edge-gw-02-nat.pcap",
      createdAt: minsAgo(25),
    },
    {
      id: "cmt-1047-1",
      incidentId: "INC-1047",
      authorId: "usr-priya",
      body: "Identified NTP drift of +42 seconds on ADFS/IdP proxy node idp-relay-03. Resyncing chronyd and validating SAML NotBefore tolerance.",
      isInternal: false,
      attachmentName: null,
      createdAt: minsAgo(40),
    },
    {
      id: "cmt-1045-1",
      incidentId: "INC-1045",
      authorId: "usr-elena",
      body: "Consumer pod memory limit reached during batch replay. Increased worker concurrency from 4 to 12 and draining backlog.",
      isInternal: false,
      attachmentName: null,
      createdAt: minsAgo(52),
    },
    {
      id: "cmt-1044-1",
      incidentId: "INC-1044",
      authorId: "usr-nina",
      body: "Vendor confirmed bug in Jamf agent 11.9.1; awaiting hotfix package release before resuming rollout.",
      isInternal: true,
      attachmentName: null,
      createdAt: hoursAgo(2),
    },
    {
      id: "cmt-1042-1",
      incidentId: "INC-1042",
      authorId: "usr-marcus",
      body: "Throttled bulk vacuum concurrency and added dedicated WAL streaming bandwidth. Replication lag stabilized under 400ms.",
      isInternal: false,
      attachmentName: null,
      createdAt: hoursAgo(18),
    },
    {
      id: "cmt-1041-1",
      incidentId: "INC-1041",
      authorId: "usr-priya",
      body: "Re-deployed centralized Exchange manifest to EMEA security group; verified icon visibility across OWA clients.",
      isInternal: false,
      attachmentName: null,
      createdAt: daysAgo(1),
    },
  ];

  const activityRows = [
    {
      id: "act-1048-1",
      incidentId: "INC-1048",
      actorId: "usr-owen",
      action: "Incident Created",
      detail: "Logged with priority P1 against Network & VPN",
      createdAt: minsAgo(195),
    },
    {
      id: "act-1048-2",
      incidentId: "INC-1048",
      actorId: "usr-sarah",
      action: "Assigned",
      detail: "Assigned to David Kim (Network Engineering)",
      createdAt: minsAgo(190),
    },
    {
      id: "act-1048-3",
      incidentId: "INC-1048",
      actorId: "usr-david",
      action: "Status Changed",
      detail: "New -> In Progress",
      createdAt: minsAgo(188),
    },
    {
      id: "act-1047-1",
      incidentId: "INC-1047",
      actorId: "usr-owen",
      action: "Incident Created",
      detail: "Priority P1 · Identity & Access",
      createdAt: minsAgo(265),
    },
    {
      id: "act-1047-2",
      incidentId: "INC-1047",
      actorId: "usr-priya",
      action: "SLA Escalation Triggered",
      detail: "Resolution target breached; escalated to Cybersecurity Operations Lead",
      createdAt: minsAgo(25),
    },
    {
      id: "act-1046-1",
      incidentId: "INC-1046",
      actorId: "usr-marcus",
      action: "Incident Created",
      detail: "Automated cluster alert converted to INC-1046",
      createdAt: minsAgo(110),
    },
    {
      id: "act-1045-1",
      incidentId: "INC-1045",
      actorId: "usr-owen",
      action: "Incident Created",
      detail: "Priority P2 · Enterprise Apps",
      createdAt: hoursAgo(6),
    },
    {
      id: "act-1044-1",
      incidentId: "INC-1044",
      actorId: "usr-nina",
      action: "SLA Paused",
      detail: "Paused pending Jamf vendor hotfix",
      createdAt: hoursAgo(2),
    },
    {
      id: "act-1043-1",
      incidentId: "INC-1043",
      actorId: "usr-owen",
      action: "Incident Created",
      detail: "Queued in End-User Computing unassigned queue",
      createdAt: hoursAgo(3),
    },
    {
      id: "act-1042-1",
      incidentId: "INC-1042",
      actorId: "usr-marcus",
      action: "Resolved",
      detail: "Met resolution target ahead of SLA deadline",
      createdAt: hoursAgo(18),
    },
    {
      id: "act-1041-1",
      incidentId: "INC-1041",
      actorId: "usr-priya",
      action: "Resolved",
      detail: "Manifest re-sync completed",
      createdAt: daysAgo(1),
    },
    {
      id: "act-1040-1",
      incidentId: "INC-1040",
      actorId: "usr-david",
      action: "Closed",
      detail: "Adjusted BFD timers to 3x300ms and verified failover.",
      createdAt: daysAgo(3),
    },
    {
      id: "act-1039-1",
      incidentId: "INC-1039",
      actorId: "usr-nina",
      action: "Closed",
      detail: "Licenses assigned via Okta group membership.",
      createdAt: daysAgo(4),
    },
  ];

  const kbRows = [
    {
      id: "KB-204",
      title: "Diagnosing WireGuard & IKEv2 VPN TLS Handshake Timeouts",
      category: "Network & VPN",
      summary:
        "Step-by-step runbook for packet capture, MTU clamping, and BGP transit failover on corporate VPN gateways.",
      content: `## Symptoms
Remote clients fail TLS negotiation or disconnect every 10–15 minutes on regional VPN concentrators.

## Diagnostic Checklist
1. Check active BGP session state and packet loss on edge-gw-01 / edge-gw-02 using \`show bgp summary\`.
2. Inspect NAT egress pool saturation in Cloud Monitoring (threshold > 85%).
3. Verify MTU path discovery (\`ping -M do -s 1380 <gateway-ip>\`) to rule out ISP fragmentation.

## Remediation
- Shift DNS weighted routing away from degraded transit peer.
- Scale secondary concentrator group by +2 nodes if NAT pool exceeds 80%.
- Notify #noc-alerts and update status page banner.`,
      authorId: "usr-david",
      status: "Published",
      views: 412,
      helpfulCount: 38,
      notHelpfulCount: 2,
      updatedAt: daysAgo(3),
      readTimeMins: 4,
    },
    {
      id: "KB-203",
      title: "Resolving Okta / SAML 2.0 Assertion Timestamp Skew Errors",
      category: "Identity & Access",
      summary:
        "How to verify NTP synchronization across IdP relay nodes and adjust SAML clock skew tolerance safely.",
      content: `## Root Cause
SAML 2.0 assertions enforce strict \`NotBefore\` and \`NotOnOrAfter\` windows. Clock drift > 30 seconds on an ADFS or IdP relay causes immediate rejection by NetSuite, Workday, and Salesforce.

## Resolution Steps
1. SSH to affected IdP proxy and run \`chronyc tracking\` to inspect system offset.
2. Force immediate step sync during maintenance or slew correction: \`sudo chronyc makestep\`.
3. Confirm service provider metadata clock skew tolerance is set to 60 seconds maximum for compliance.
4. Have affected users clear SP session cookies and re-authenticate.`,
      authorId: "usr-priya",
      status: "Published",
      views: 589,
      helpfulCount: 61,
      notHelpfulCount: 1,
      updatedAt: daysAgo(5),
      readTimeMins: 3,
    },
    {
      id: "KB-202",
      title: "Kubernetes EphemeralStorage Node Pressure & Image Garbage Collection",
      category: "Cloud Infrastructure",
      summary:
        "Mitigating kubelet DiskPressure taints on EKS/GKE worker nodes without evicting stateful pods.",
      content: `## Overview
When worker node \`/var/lib/containerd\` exceeds 85% disk usage, kubelet applies \`node.kubernetes.io/disk-pressure\` and stops scheduling new pods.

## Mitigation
1. Identify top disk consumers via \`crictl images\` and \`du -sh /var/log/pods/*\`.
2. Trigger safe image garbage collection or cordon and drain affected node for AMI recycle.
3. Verify \`imageGCHighThresholdPercent\` is tuned to 75% in kubelet config.`,
      authorId: "usr-marcus",
      status: "Published",
      views: 344,
      helpfulCount: 29,
      notHelpfulCount: 3,
      updatedAt: daysAgo(7),
      readTimeMins: 5,
    },
    {
      id: "KB-201",
      title: "Enterprise SLA Escalation Matrix & Pause Governance Policy",
      category: "Security & Compliance",
      summary:
        "Standard operating rules for when SLA clocks may be paused and automated escalation paths for P1/P2 incidents.",
      content: `## Approved SLA Pause Reasons
SLA resolution clocks may ONLY be paused when an incident is blocked externally:
- **Awaiting Requester Confirmation**: User requested to schedule troubleshooting outside business hours.
- **Awaiting Vendor Patch**: Confirmed third-party SaaS/hardware defect with active vendor ticket ID.

## Escalation Thresholds
- **P1 Critical**: Auto-escalates to Service Operations Manager at 75% elapsed time (3 hours).
- **P2 High**: Auto-escalates to Department Lead at 80% elapsed time.`,
      authorId: "usr-sarah",
      status: "Published",
      views: 815,
      helpfulCount: 94,
      notHelpfulCount: 0,
      updatedAt: daysAgo(1),
      readTimeMins: 3,
    },
    {
      id: "KB-200",
      title: "Jamf Pro FileVault Key Escrow Troubleshooting on macOS 15+",
      category: "Endpoint & MDM",
      summary:
        "Draft runbook covering bootstrap token verification and secure token re-issuance for M4 workstations.",
      content: `## Draft Notes
Verify bootstrap token status using \`profiles status -type bootstraptoken\` before triggering MDM FileVault reissue command.`,
      authorId: "usr-nina",
      status: "Draft",
      views: 64,
      helpfulCount: 7,
      notHelpfulCount: 1,
      updatedAt: hoursAgo(12),
      readTimeMins: 2,
    },
  ];

  const notifRows = [
    {
      id: "notif-1",
      recipientId: null,
      title: "SLA Breached on INC-1047",
      message:
        "Okta SAML assertion clock skew blocking Finance ERP login exceeded its 4h resolution target.",
      category: "sla",
      isRead: false,
      targetPage: "incident-details",
      targetId: "INC-1047",
      createdAt: minsAgo(25),
    },
    {
      id: "notif-2",
      recipientId: null,
      title: "SLA Warning on INC-1048 (81% Elapsed)",
      message:
        "US-West VPN concentrator TLS handshake timeouts has 45 minutes remaining before P1 breach.",
      category: "sla",
      isRead: false,
      targetPage: "incident-details",
      targetId: "INC-1048",
      createdAt: minsAgo(14),
    },
    {
      id: "notif-3",
      recipientId: null,
      title: "Unassigned P3 Incident in EUC Queue",
      message:
        "INC-1043 (Boardroom A/V Crestron touch panel unresponsive) requires analyst assignment.",
      category: "assignment",
      isRead: false,
      targetPage: "incident-details",
      targetId: "INC-1043",
      createdAt: hoursAgo(3),
    },
    {
      id: "notif-4",
      recipientId: null,
      title: "Incident Resolved: INC-1042",
      message:
        "Marcus Vance resolved PostgreSQL read-replica replication lag spike within SLA.",
      category: "incident",
      isRead: true,
      targetPage: "incident-details",
      targetId: "INC-1042",
      createdAt: hoursAgo(18),
    },
    {
      id: "notif-5",
      recipientId: null,
      title: "Quarterly SLA Policy Audit Active",
      message:
        "All 4 priority SLA policies were reviewed and synced across 5 support departments.",
      category: "system",
      isRead: true,
      targetPage: "sla",
      targetId: null,
      createdAt: daysAgo(1),
    },
  ];

  await db.transaction(async (tx) => {
    if (wipeExisting) {
      await tx.delete(incidentComments);
      await tx.delete(incidentActivity);
      await tx.delete(incidents);
      await tx.delete(kbArticles);
      await tx.delete(notifications);
      await tx.delete(slaPolicies);
      await tx.delete(auditLogs);
      await tx.update(departments).set({ leadId: null });
      await tx.delete(users);
      await tx.delete(departments);
      await tx.delete(workspaceSettings);
    }

    // 1. Insert departments initially with leadId=null to satisfy circular FK with users
    await tx
      .insert(departments)
      .values(deptRows.map(({ leadId: _leadId, ...rest }) => ({ ...rest, leadId: null })))
      .onConflictDoNothing();

    // 2. Insert users referencing departments
    await tx.insert(users).values(userRows).onConflictDoNothing();

    // 3. Assign department leads now that users exist
    for (const d of deptRows) {
      await tx.update(departments).set({ leadId: d.leadId }).where(eq(departments.id, d.id));
    }

    // 4. Insert SLA policies, workspace settings, incidents, comments, activity, KB, notifications
    await tx.insert(slaPolicies).values(slaRows).onConflictDoNothing();

    await tx
      .insert(workspaceSettings)
      .values({
        id: "default",
        orgName: "SmartIT Global Operations",
        supportEmail: "servicedesk@smartit.corp",
        timezone: "America/Los_Angeles (PST)",
        defaultPriority: "P3",
        autoAssignCritical: true,
        slaWarningThresholdPct: 75,
        digestFrequency: "Realtime",
        theme: "light",
        compactTables: false,
        updatedAt: now,
      })
      .onConflictDoNothing();

    await tx.insert(incidents).values(incidentRows).onConflictDoNothing();
    await tx.insert(incidentComments).values(commentRows).onConflictDoNothing();
    await tx.insert(incidentActivity).values(activityRows).onConflictDoNothing();
    await tx.insert(kbArticles).values(kbRows).onConflictDoNothing();
    await tx.insert(notifications).values(notifRows).onConflictDoNothing();

    await tx
      .insert(auditLogs)
      .values({
        id: `aud-seed-${Date.now()}`,
        actorId: null,
        actorEmail: "system@smartit.corp",
        action: wipeExisting ? "WORKSPACE_RESET" : "SYSTEM_BOOTSTRAP",
        entityType: "Workspace",
        entityId: "default",
        details: wipeExisting
          ? "Restored PostgreSQL SmartIT default dataset"
          : "Initialized PostgreSQL SmartIT operational dataset",
        ipAddress: "127.0.0.1",
        createdAt: now,
      })
      .onConflictDoNothing();
  });
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const [{ total }] = await db.select({ total: count() }).from(departments);
      if (Number(total) === 0) {
        await runSeedTransaction(false);
      }
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
