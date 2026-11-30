package com.smartit.platform.entity;

import com.smartit.platform.entity.enums.IncidentPriority;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "workspace_settings")
public class WorkspaceSettings {

    @Id
    @Column(length = 64)
    private String id = "default";

    @Column(name = "org_name", nullable = false, length = 160)
    private String orgName;

    @Column(name = "support_email", nullable = false, length = 160)
    private String supportEmail;

    @Column(nullable = false, length = 80)
    private String timezone;

    @Enumerated(EnumType.STRING)
    @Column(name = "default_priority", nullable = false, length = 16)
    private IncidentPriority defaultPriority = IncidentPriority.P3;

    @Column(name = "auto_assign_critical", nullable = false)
    private boolean autoAssignCritical = true;

    @Column(name = "sla_warning_threshold_pct", nullable = false)
    private int slaWarningThresholdPct = 75;

    @Column(name = "digest_frequency", nullable = false, length = 32)
    private String digestFrequency = "Realtime";

    @Column(nullable = false, length = 16)
    private String theme = "light";

    @Column(name = "compact_tables", nullable = false)
    private boolean compactTables = false;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getOrgName() { return orgName; }
    public void setOrgName(String orgName) { this.orgName = orgName; }
    public String getSupportEmail() { return supportEmail; }
    public void setSupportEmail(String supportEmail) { this.supportEmail = supportEmail; }
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    public IncidentPriority getDefaultPriority() { return defaultPriority; }
    public void setDefaultPriority(IncidentPriority defaultPriority) { this.defaultPriority = defaultPriority; }
    public boolean isAutoAssignCritical() { return autoAssignCritical; }
    public void setAutoAssignCritical(boolean autoAssignCritical) { this.autoAssignCritical = autoAssignCritical; }
    public int getSlaWarningThresholdPct() { return slaWarningThresholdPct; }
    public void setSlaWarningThresholdPct(int slaWarningThresholdPct) { this.slaWarningThresholdPct = slaWarningThresholdPct; }
    public String getDigestFrequency() { return digestFrequency; }
    public void setDigestFrequency(String digestFrequency) { this.digestFrequency = digestFrequency; }
    public String getTheme() { return theme; }
    public void setTheme(String theme) { this.theme = theme; }
    public boolean isCompactTables() { return compactTables; }
    public void setCompactTables(boolean compactTables) { this.compactTables = compactTables; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
