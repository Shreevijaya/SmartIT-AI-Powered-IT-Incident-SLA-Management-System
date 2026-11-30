-- SmartIT PostgreSQL Initial Schema (Flyway V1)

CREATE TABLE departments (
    id              VARCHAR(64) PRIMARY KEY,
    name            VARCHAR(120) NOT NULL UNIQUE,
    code            VARCHAR(24)  NOT NULL UNIQUE,
    lead_id         VARCHAR(64),
    email_alias     VARCHAR(160) NOT NULL,
    sla_tier        VARCHAR(32)  NOT NULL DEFAULT 'Gold',
    cost_center     VARCHAR(40)  NOT NULL,
    description     TEXT         NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id              VARCHAR(64) PRIMARY KEY,
    name            VARCHAR(120) NOT NULL,
    email           VARCHAR(160) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(32)  NOT NULL,
    title           VARCHAR(160) NOT NULL,
    department_id   VARCHAR(64)  REFERENCES departments(id) ON DELETE SET NULL,
    status          VARCHAR(32)  NOT NULL DEFAULT 'Active',
    phone           VARCHAR(40)  NOT NULL DEFAULT '',
    avatar_url      VARCHAR(512),
    last_active_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_department ON users(department_id);
CREATE INDEX idx_users_role_status ON users(role, status);

CREATE TABLE sla_policies (
    id                        VARCHAR(64) PRIMARY KEY,
    name                      VARCHAR(160) NOT NULL,
    priority                  VARCHAR(16)  NOT NULL,
    response_target_mins      INTEGER      NOT NULL CHECK (response_target_mins >= 1),
    resolution_target_mins    INTEGER      NOT NULL CHECK (resolution_target_mins >= 5),
    business_hours_only       BOOLEAN      NOT NULL DEFAULT FALSE,
    escalation_threshold_pct  INTEGER      NOT NULL DEFAULT 80 CHECK (escalation_threshold_pct BETWEEN 50 AND 99),
    escalate_to_role          VARCHAR(32)  NOT NULL,
    active                    BOOLEAN      NOT NULL DEFAULT TRUE,
    description               TEXT         NOT NULL DEFAULT '',
    created_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sla_priority_active ON sla_policies(priority, active);

CREATE TABLE incidents (
    id                  VARCHAR(64) PRIMARY KEY,
    title               VARCHAR(240) NOT NULL,
    description         TEXT         NOT NULL,
    status              VARCHAR(32)  NOT NULL DEFAULT 'New',
    priority            VARCHAR(16)  NOT NULL DEFAULT 'P3',
    impact              VARCHAR(16)  NOT NULL DEFAULT 'Medium',
    urgency             VARCHAR(16)  NOT NULL DEFAULT 'Medium',
    category            VARCHAR(80)  NOT NULL,
    department_id       VARCHAR(64)  NOT NULL REFERENCES departments(id),
    requester_id        VARCHAR(64)  NOT NULL REFERENCES users(id),
    assignee_id         VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    affected_service    VARCHAR(160) NOT NULL,
    response_due_at     TIMESTAMPTZ  NOT NULL,
    resolution_due_at   TIMESTAMPTZ  NOT NULL,
    first_responded_at  TIMESTAMPTZ,
    resolved_at         TIMESTAMPTZ,
    sla_paused          BOOLEAN      NOT NULL DEFAULT FALSE,
    sla_paused_reason   VARCHAR(255),
    version             BIGINT       NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_incidents_status ON incidents(status);
CREATE INDEX idx_incidents_priority ON incidents(priority);
CREATE INDEX idx_incidents_department ON incidents(department_id);
CREATE INDEX idx_incidents_assignee ON incidents(assignee_id);
CREATE INDEX idx_incidents_due ON incidents(resolution_due_at);

CREATE TABLE incident_comments (
    id               VARCHAR(64) PRIMARY KEY,
    incident_id      VARCHAR(64) NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    author_id        VARCHAR(64) NOT NULL REFERENCES users(id),
    body             TEXT        NOT NULL,
    is_internal      BOOLEAN     NOT NULL DEFAULT FALSE,
    attachment_name  VARCHAR(255),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_comments_incident ON incident_comments(incident_id, created_at);

CREATE TABLE incident_activity (
    id          VARCHAR(64) PRIMARY KEY,
    incident_id VARCHAR(64)  NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    actor_id    VARCHAR(64)  NOT NULL REFERENCES users(id),
    action      VARCHAR(120) NOT NULL,
    detail      TEXT         NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activity_incident ON incident_activity(incident_id, created_at DESC);

CREATE TABLE kb_articles (
    id                VARCHAR(64) PRIMARY KEY,
    title             VARCHAR(240) NOT NULL,
    category          VARCHAR(80)  NOT NULL,
    summary           TEXT         NOT NULL,
    content           TEXT         NOT NULL,
    author_id         VARCHAR(64)  NOT NULL REFERENCES users(id),
    status            VARCHAR(32)  NOT NULL DEFAULT 'Published',
    views             INTEGER      NOT NULL DEFAULT 0,
    helpful_count     INTEGER      NOT NULL DEFAULT 0,
    not_helpful_count INTEGER      NOT NULL DEFAULT 0,
    read_time_mins    INTEGER      NOT NULL DEFAULT 3,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kb_category_status ON kb_articles(category, status);

CREATE TABLE notifications (
    id           VARCHAR(64) PRIMARY KEY,
    recipient_id VARCHAR(64) REFERENCES users(id) ON DELETE CASCADE,
    title        VARCHAR(200) NOT NULL,
    message      TEXT         NOT NULL,
    category     VARCHAR(32)  NOT NULL,
    is_read      BOOLEAN      NOT NULL DEFAULT FALSE,
    target_page  VARCHAR(64)  NOT NULL DEFAULT 'incidents',
    target_id    VARCHAR(64),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_read ON notifications(is_read, created_at DESC);

CREATE TABLE workspace_settings (
    id                        VARCHAR(64) PRIMARY KEY,
    org_name                  VARCHAR(160) NOT NULL,
    support_email             VARCHAR(160) NOT NULL,
    timezone                  VARCHAR(80)  NOT NULL,
    default_priority          VARCHAR(16)  NOT NULL DEFAULT 'P3',
    auto_assign_critical      BOOLEAN      NOT NULL DEFAULT TRUE,
    sla_warning_threshold_pct INTEGER      NOT NULL DEFAULT 75,
    digest_frequency          VARCHAR(32)  NOT NULL DEFAULT 'Realtime',
    theme                     VARCHAR(16)  NOT NULL DEFAULT 'light',
    compact_tables            BOOLEAN      NOT NULL DEFAULT FALSE,
    updated_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id            VARCHAR(64) PRIMARY KEY,
    actor_id      VARCHAR(64),
    actor_email   VARCHAR(160) NOT NULL,
    action        VARCHAR(120) NOT NULL,
    entity_type   VARCHAR(80)  NOT NULL,
    entity_id     VARCHAR(64)  NOT NULL,
    details       TEXT         NOT NULL,
    ip_address    VARCHAR(64),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);
