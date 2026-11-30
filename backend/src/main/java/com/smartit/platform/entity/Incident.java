package com.smartit.platform.entity;

import com.smartit.platform.entity.enums.ImpactUrgency;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.entity.enums.IncidentStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "incidents")
public class Incident extends BaseAuditEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 240)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, length = 32)
    private IncidentStatus status = IncidentStatus.New;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private IncidentPriority priority = IncidentPriority.P3;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ImpactUrgency impact = ImpactUrgency.Medium;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ImpactUrgency urgency = ImpactUrgency.Medium;

    @Column(nullable = false, length = 80)
    private String category;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "department_id", nullable = false)
    private Department department;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false)
    private User requester;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_id")
    private User assignee;

    @Column(name = "affected_service", nullable = false, length = 160)
    private String affectedService;

    @Column(name = "response_due_at", nullable = false)
    private Instant responseDueAt;

    @Column(name = "resolution_due_at", nullable = false)
    private Instant resolutionDueAt;

    @Column(name = "first_responded_at")
    private Instant firstRespondedAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "sla_paused", nullable = false)
    private boolean slaPaused = false;

    @Column(name = "sla_paused_reason")
    private String slaPausedReason;

    @Version
    private long version;

    @OneToMany(mappedBy = "incident", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt ASC")
    private List<IncidentComment> comments = new ArrayList<>();

    @OneToMany(mappedBy = "incident", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt DESC")
    private List<IncidentActivity> activityLog = new ArrayList<>();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public IncidentStatus getStatus() { return status; }
    public void setStatus(IncidentStatus status) { this.status = status; }
    public IncidentPriority getPriority() { return priority; }
    public void setPriority(IncidentPriority priority) { this.priority = priority; }
    public ImpactUrgency getImpact() { return impact; }
    public void setImpact(ImpactUrgency impact) { this.impact = impact; }
    public ImpactUrgency getUrgency() { return urgency; }
    public void setUrgency(ImpactUrgency urgency) { this.urgency = urgency; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public Department getDepartment() { return department; }
    public void setDepartment(Department department) { this.department = department; }
    public User getRequester() { return requester; }
    public void setRequester(User requester) { this.requester = requester; }
    public User getAssignee() { return assignee; }
    public void setAssignee(User assignee) { this.assignee = assignee; }
    public String getAffectedService() { return affectedService; }
    public void setAffectedService(String affectedService) { this.affectedService = affectedService; }
    public Instant getResponseDueAt() { return responseDueAt; }
    public void setResponseDueAt(Instant responseDueAt) { this.responseDueAt = responseDueAt; }
    public Instant getResolutionDueAt() { return resolutionDueAt; }
    public void setResolutionDueAt(Instant resolutionDueAt) { this.resolutionDueAt = resolutionDueAt; }
    public Instant getFirstRespondedAt() { return firstRespondedAt; }
    public void setFirstRespondedAt(Instant firstRespondedAt) { this.firstRespondedAt = firstRespondedAt; }
    public Instant getResolvedAt() { return resolvedAt; }
    public void setResolvedAt(Instant resolvedAt) { this.resolvedAt = resolvedAt; }
    public boolean isSlaPaused() { return slaPaused; }
    public void setSlaPaused(boolean slaPaused) { this.slaPaused = slaPaused; }
    public String getSlaPausedReason() { return slaPausedReason; }
    public void setSlaPausedReason(String slaPausedReason) { this.slaPausedReason = slaPausedReason; }
    public long getVersion() { return version; }
    public void setVersion(long version) { this.version = version; }
    public List<IncidentComment> getComments() { return comments; }
    public void setComments(List<IncidentComment> comments) { this.comments = comments; }
    public List<IncidentActivity> getActivityLog() { return activityLog; }
    public void setActivityLog(List<IncidentActivity> activityLog) { this.activityLog = activityLog; }
}
