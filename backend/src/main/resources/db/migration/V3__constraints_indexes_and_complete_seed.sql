-- SmartIT PostgreSQL Constraints, Composite Indexes & Complete Seed Parity (Flyway V3)

-- 1. Schema parity: Firebase Auth UID linkage & circular FK for department lead
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS uid VARCHAR(128) UNIQUE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_departments_lead'
    ) THEN
        ALTER TABLE departments
            ADD CONSTRAINT fk_departments_lead
            FOREIGN KEY (lead_id) REFERENCES users(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 2. Domain CHECK constraints matching Drizzle / PostgreSQL definitions
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_departments_sla_tier') THEN
        ALTER TABLE departments ADD CONSTRAINT chk_departments_sla_tier
            CHECK (sla_tier IN ('Platinum', 'Gold', 'Standard'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_role') THEN
        ALTER TABLE users ADD CONSTRAINT chk_users_role
            CHECK (role IN ('Admin', 'Manager', 'Engineer', 'Analyst', 'Requester'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_status') THEN
        ALTER TABLE users ADD CONSTRAINT chk_users_status
            CHECK (status IN ('Active', 'Away', 'Deactivated'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sla_priority') THEN
        ALTER TABLE sla_policies ADD CONSTRAINT chk_sla_priority
            CHECK (priority IN ('P1', 'P2', 'P3', 'P4'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sla_resolution_gt_response') THEN
        ALTER TABLE sla_policies ADD CONSTRAINT chk_sla_resolution_gt_response
            CHECK (resolution_target_mins > response_target_mins);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_sla_escalate_role') THEN
        ALTER TABLE sla_policies ADD CONSTRAINT chk_sla_escalate_role
            CHECK (escalate_to_role IN ('Admin', 'Manager', 'Engineer', 'Analyst', 'Requester'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidents_status') THEN
        ALTER TABLE incidents ADD CONSTRAINT chk_incidents_status
            CHECK (status IN ('New', 'In Progress', 'Pending', 'Resolved', 'Closed'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidents_priority') THEN
        ALTER TABLE incidents ADD CONSTRAINT chk_incidents_priority
            CHECK (priority IN ('P1', 'P2', 'P3', 'P4'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidents_impact') THEN
        ALTER TABLE incidents ADD CONSTRAINT chk_incidents_impact
            CHECK (impact IN ('High', 'Medium', 'Low'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidents_urgency') THEN
        ALTER TABLE incidents ADD CONSTRAINT chk_incidents_urgency
            CHECK (urgency IN ('High', 'Medium', 'Low'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_incidents_due_order') THEN
        ALTER TABLE incidents ADD CONSTRAINT chk_incidents_due_order
            CHECK (resolution_due_at >= response_due_at);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_kb_status') THEN
        ALTER TABLE kb_articles ADD CONSTRAINT chk_kb_status
            CHECK (status IN ('Published', 'Draft'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_kb_read_time_pos') THEN
        ALTER TABLE kb_articles ADD CONSTRAINT chk_kb_read_time_pos
            CHECK (read_time_mins >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_notifications_category') THEN
        ALTER TABLE notifications ADD CONSTRAINT chk_notifications_category
            CHECK (category IN ('sla', 'assignment', 'incident', 'system'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_settings_priority') THEN
        ALTER TABLE workspace_settings ADD CONSTRAINT chk_settings_priority
            CHECK (default_priority IN ('P1', 'P2', 'P3', 'P4'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_settings_digest') THEN
        ALTER TABLE workspace_settings ADD CONSTRAINT chk_settings_digest
            CHECK (digest_frequency IN ('Realtime', 'Hourly', 'Daily'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_settings_theme') THEN
        ALTER TABLE workspace_settings ADD CONSTRAINT chk_settings_theme
            CHECK (theme IN ('light', 'dark'));
    END IF;
END $$;

-- 3. Additional operational indexes
CREATE INDEX IF NOT EXISTS idx_departments_lead ON departments(lead_id);
CREATE INDEX IF NOT EXISTS idx_incidents_requester ON incidents(requester_id);
CREATE INDEX IF NOT EXISTS idx_incidents_updated ON incidents(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_status_priority ON incidents(status, priority);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id, is_read);

-- 4. Complete seed parity for INC-1037..INC-1041, KB-200, comments, activity, notifications, and audit log
INSERT INTO incidents (id, title, description, status, priority, impact, urgency, category, department_id, requester_id, assignee_id, affected_service, response_due_at, resolution_due_at, first_responded_at, resolved_at, sla_paused, sla_paused_reason, created_at, updated_at) VALUES
('INC-1041', 'Phishing simulation report button missing in Outlook Web for EMEA', 'Users in London and Berlin offices report the Report Suspicious Email add-in missing from Outlook Web toolbar.', 'Resolved', 'P3', 'Low', 'Medium', 'Security & Compliance', 'dept-sec', 'usr-nina', 'usr-priya', 'Microsoft 365 Exchange', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', FALSE, NULL, NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day'),
('INC-1040', 'Branch office SD-WAN secondary LTE failover test failure in Austin', 'Scheduled failover drill in Austin Branch 02 did not promote cellular uplink within the 30-second BGP hold timer.', 'Closed', 'P2', 'Medium', 'Medium', 'Network & VPN', 'dept-net', 'usr-david', 'usr-david', 'Branch SD-WAN', NOW() - INTERVAL '4 days', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days', NOW() - INTERVAL '3 days', FALSE, NULL, NOW() - INTERVAL '4 days', NOW() - INTERVAL '3 days'),
('INC-1039', 'Request for Tableau Creator license provisioning for FP&A intern cohort', 'Provision 4 temporary Tableau Creator seats and read-only Snowflake finance schema roles for Q4 FP&A interns.', 'Closed', 'P4', 'Low', 'Low', 'Identity & Access', 'dept-euc', 'usr-owen', 'usr-nina', 'Tableau Cloud', NOW() - INTERVAL '5 days', NOW() - INTERVAL '2 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days', FALSE, NULL, NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days'),
('INC-1038', 'CI/CD GitHub Actions self-hosted runner macOS build cache corruption', 'iOS release pipeline jobs on runner-mac-07 fail on Xcode derived data checksum mismatch.', 'Resolved', 'P3', 'Medium', 'Medium', 'Cloud Infrastructure', 'dept-infra', 'usr-marcus', 'usr-marcus', 'CI/CD Build Fleet', NOW() - INTERVAL '6 days', NOW() - INTERVAL '5 days', NOW() - INTERVAL '6 days', NOW() - INTERVAL '5 days', FALSE, NULL, NOW() - INTERVAL '6 days', NOW() - INTERVAL '5 days'),
('INC-1037', 'Workday payroll export SFTP certificate expiration warning', 'Automated monitoring flagged SFTP host key rotation scheduled in 48 hours for Workday payroll transfer endpoint.', 'In Progress', 'P3', 'Medium', 'Medium', 'Enterprise Apps', 'dept-apps', 'usr-elena', 'usr-elena', 'Workday Payroll SFTP', NOW() - INTERVAL '6 hours', NOW() + INTERVAL '960 minutes', NOW() - INTERVAL '7 hours', NULL, FALSE, NULL, NOW() - INTERVAL '8 hours', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

INSERT INTO incident_comments (id, incident_id, author_id, body, is_internal, attachment_name, created_at) VALUES
('cmt-1048-1', 'INC-1048', 'usr-david', 'Captured packet traces on edge-gw-02; seeing asymmetric BGP path flapping from ISP transit peer B. Engaging carrier NOC and shifting primary traffic to us-west-01.', FALSE, NULL, NOW() - INTERVAL '90 minutes'),
('cmt-1048-2', 'INC-1048', 'usr-marcus', 'Confirmed egress NAT pool utilization peaked at 91% during failover. Scaling secondary gateway nodes.', TRUE, 'edge-gw-02-nat.pcap', NOW() - INTERVAL '25 minutes'),
('cmt-1047-1', 'INC-1047', 'usr-priya', 'Identified NTP drift of +42 seconds on ADFS/IdP proxy node idp-relay-03. Resyncing chronyd and validating SAML NotBefore tolerance.', FALSE, NULL, NOW() - INTERVAL '40 minutes'),
('cmt-1045-1', 'INC-1045', 'usr-elena', 'Consumer pod memory limit reached during batch replay. Increased worker concurrency from 4 to 12 and draining backlog.', FALSE, NULL, NOW() - INTERVAL '52 minutes'),
('cmt-1044-1', 'INC-1044', 'usr-nina', 'Vendor confirmed bug in Jamf agent 11.9.1; awaiting hotfix package release before resuming rollout.', TRUE, NULL, NOW() - INTERVAL '2 hours'),
('cmt-1042-1', 'INC-1042', 'usr-marcus', 'Throttled bulk vacuum concurrency and added dedicated WAL streaming bandwidth. Replication lag stabilized under 400ms.', FALSE, NULL, NOW() - INTERVAL '18 hours'),
('cmt-1041-1', 'INC-1041', 'usr-priya', 'Re-deployed centralized Exchange manifest to EMEA security group; verified icon visibility across OWA clients.', FALSE, NULL, NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO incident_activity (id, incident_id, actor_id, action, detail, created_at) VALUES
('act-1048-1', 'INC-1048', 'usr-owen', 'Incident Created', 'Logged with priority P1 against Network & VPN', NOW() - INTERVAL '195 minutes'),
('act-1048-2', 'INC-1048', 'usr-sarah', 'Assigned', 'Assigned to David Kim (Network Engineering)', NOW() - INTERVAL '190 minutes'),
('act-1048-3', 'INC-1048', 'usr-david', 'Status Changed', 'New -> In Progress', NOW() - INTERVAL '188 minutes'),
('act-1047-1', 'INC-1047', 'usr-owen', 'Incident Created', 'Priority P1 · Identity & Access', NOW() - INTERVAL '265 minutes'),
('act-1047-2', 'INC-1047', 'usr-priya', 'SLA Escalation Triggered', 'Resolution target breached; escalated to Cybersecurity Operations Lead', NOW() - INTERVAL '25 minutes'),
('act-1046-1', 'INC-1046', 'usr-marcus', 'Incident Created', 'Automated cluster alert converted to INC-1046', NOW() - INTERVAL '110 minutes'),
('act-1045-1', 'INC-1045', 'usr-owen', 'Incident Created', 'Priority P2 · Enterprise Apps', NOW() - INTERVAL '6 hours'),
('act-1044-1', 'INC-1044', 'usr-nina', 'SLA Paused', 'Paused pending Jamf vendor hotfix', NOW() - INTERVAL '2 hours'),
('act-1043-1', 'INC-1043', 'usr-owen', 'Incident Created', 'Queued in End-User Computing unassigned queue', NOW() - INTERVAL '3 hours'),
('act-1042-1', 'INC-1042', 'usr-marcus', 'Resolved', 'Met resolution target ahead of SLA deadline', NOW() - INTERVAL '18 hours'),
('act-1041-1', 'INC-1041', 'usr-priya', 'Resolved', 'Manifest re-sync completed', NOW() - INTERVAL '1 day'),
('act-1040-1', 'INC-1040', 'usr-david', 'Closed', 'Adjusted BFD timers to 3x300ms and verified failover.', NOW() - INTERVAL '3 days'),
('act-1039-1', 'INC-1039', 'usr-nina', 'Closed', 'Licenses assigned via Okta group membership.', NOW() - INTERVAL '4 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO kb_articles (id, title, category, summary, content, author_id, status, views, helpful_count, not_helpful_count, read_time_mins) VALUES
('KB-200', 'Jamf Pro FileVault Key Escrow Troubleshooting on macOS 15+', 'Endpoint & MDM', 'Draft runbook covering bootstrap token verification and secure token re-issuance for M4 workstations.', E'## Draft Notes\nVerify bootstrap token status using profiles status -type bootstraptoken before triggering MDM FileVault reissue command.', 'usr-nina', 'Draft', 64, 7, 1, 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO notifications (id, recipient_id, title, message, category, is_read, target_page, target_id, created_at) VALUES
('notif-5', NULL, 'Quarterly SLA Policy Audit Active', 'All 4 priority SLA policies were reviewed and synced across 5 support departments.', 'system', TRUE, 'sla', NULL, NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, ip_address) VALUES
('aud-seed-v3', NULL, 'system@smartit.corp', 'SYSTEM_BOOTSTRAP', 'Workspace', 'default', 'Initialized PostgreSQL SmartIT schema constraints and seed dataset', '127.0.0.1')
ON CONFLICT (id) DO NOTHING;
