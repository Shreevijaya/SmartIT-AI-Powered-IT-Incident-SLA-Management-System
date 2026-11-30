package com.smartit.platform.entity;

import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.entity.enums.UserRole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "sla_policies")
public class SlaPolicy extends BaseAuditEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 160)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private IncidentPriority priority;

    @Column(name = "response_target_mins", nullable = false)
    private int responseTargetMins;

    @Column(name = "resolution_target_mins", nullable = false)
    private int resolutionTargetMins;

    @Column(name = "business_hours_only", nullable = false)
    private boolean businessHoursOnly;

    @Column(name = "escalation_threshold_pct", nullable = false)
    private int escalationThresholdPct;

    @Enumerated(EnumType.STRING)
    @Column(name = "escalate_to_role", nullable = false, length = 32)
    private UserRole escalateToRole;

    @Column(nullable = false)
    private boolean active = true;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description = "";

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public IncidentPriority getPriority() { return priority; }
    public void setPriority(IncidentPriority priority) { this.priority = priority; }
    public int getResponseTargetMins() { return responseTargetMins; }
    public void setResponseTargetMins(int responseTargetMins) { this.responseTargetMins = responseTargetMins; }
    public int getResolutionTargetMins() { return resolutionTargetMins; }
    public void setResolutionTargetMins(int resolutionTargetMins) { this.resolutionTargetMins = resolutionTargetMins; }
    public boolean isBusinessHoursOnly() { return businessHoursOnly; }
    public void setBusinessHoursOnly(boolean businessHoursOnly) { this.businessHoursOnly = businessHoursOnly; }
    public int getEscalationThresholdPct() { return escalationThresholdPct; }
    public void setEscalationThresholdPct(int escalationThresholdPct) { this.escalationThresholdPct = escalationThresholdPct; }
    public UserRole getEscalateToRole() { return escalateToRole; }
    public void setEscalateToRole(UserRole escalateToRole) { this.escalateToRole = escalateToRole; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}
