package com.smartit.platform.service;

import com.smartit.platform.dto.common.PagedResponse;
import com.smartit.platform.dto.incident.IncidentDtos.*;
import com.smartit.platform.entity.*;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.entity.enums.IncidentStatus;
import com.smartit.platform.entity.enums.NotificationCategory;
import com.smartit.platform.entity.enums.UserRole;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.*;
import com.smartit.platform.security.SecurityUtils;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IncidentService {

    private final IncidentRepository incidentRepository;
    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final SlaPolicyRepository slaPolicyRepository;
    private final WorkspaceSettingsRepository settingsRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public IncidentService(
        IncidentRepository incidentRepository,
        DepartmentRepository departmentRepository,
        UserRepository userRepository,
        SlaPolicyRepository slaPolicyRepository,
        WorkspaceSettingsRepository settingsRepository,
        NotificationService notificationService,
        AuditLogService auditLogService
    ) {
        this.incidentRepository = incidentRepository;
        this.departmentRepository = departmentRepository;
        this.userRepository = userRepository;
        this.slaPolicyRepository = slaPolicyRepository;
        this.settingsRepository = settingsRepository;
        this.notificationService = notificationService;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public PagedResponse<IncidentResponse> list(
        String search,
        String status,
        IncidentPriority priority,
        String departmentId,
        String assigneeId,
        int page,
        int size,
        String sortBy,
        String sortDir
    ) {
        Sort.Direction dir = "asc".equalsIgnoreCase(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        String safeSort = switch (sortBy == null ? "" : sortBy) {
            case "id", "priority", "resolutionDueAt", "createdAt", "updatedAt" -> sortBy;
            default -> "updatedAt";
        };
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by(dir, safeSort));

        Specification<Incident> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null && !status.isBlank() && !"All".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(root.get("status"), IncidentStatus.fromLabel(status)));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("priority"), priority));
            }
            if (departmentId != null && !departmentId.isBlank() && !"All".equalsIgnoreCase(departmentId)) {
                predicates.add(cb.equal(root.get("department").get("id"), departmentId));
            }
            if (assigneeId != null && !assigneeId.isBlank() && !"All".equalsIgnoreCase(assigneeId)) {
                if ("UNASSIGNED".equalsIgnoreCase(assigneeId)) {
                    predicates.add(cb.isNull(root.get("assignee")));
                } else {
                    predicates.add(cb.equal(root.get("assignee").get("id"), assigneeId));
                }
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                    cb.like(cb.lower(root.get("id")), pattern),
                    cb.like(cb.lower(root.get("title")), pattern),
                    cb.like(cb.lower(root.get("category")), pattern),
                    cb.like(cb.lower(root.get("affectedService")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Incident> result = incidentRepository.findAll(spec, pageable);
        return PagedResponse.from(result.map(IncidentService::toResponse));
    }

    @Transactional(readOnly = true)
    public IncidentResponse getById(String id) {
        Incident inc = incidentRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Incident not found: " + id));
        return toResponse(inc);
    }

    @Transactional
    public IncidentResponse create(IncidentCreateRequest req) {
        Department dept = departmentRepository.findById(req.departmentId())
            .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + req.departmentId()));

        String requesterId = SecurityUtils.getCurrentUserId();
        User requester = userRepository.findById(requesterId)
            .orElseGet(() -> userRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("No users exist in database")));

        User assignee = null;
        if (req.assigneeId() != null && !req.assigneeId().isBlank()) {
            assignee = userRepository.findById(req.assigneeId())
                .orElseThrow(() -> new ResourceNotFoundException("Assignee not found: " + req.assigneeId()));
        } else {
            boolean autoAssignP1 = settingsRepository.findById("default")
                .map(WorkspaceSettings::isAutoAssignCritical)
                .orElse(true);
            if (autoAssignP1 && req.priority() == IncidentPriority.P1) {
                if (dept.getLeadId() != null) {
                    assignee = userRepository.findById(dept.getLeadId()).orElse(null);
                }
                if (assignee == null) {
                    assignee = userRepository.findFirstByRole(UserRole.Engineer).orElse(null);
                }
            }
        }

        SlaPolicy policy = slaPolicyRepository.findFirstByPriorityAndActiveTrue(req.priority()).orElse(null);
        int responseMins = policy != null ? policy.getResponseTargetMins() : 120;
        int resolutionMins = policy != null ? policy.getResolutionTargetMins() : 1440;

        Instant now = Instant.now();
        String newId = generateNextIncidentId();

        Incident inc = new Incident();
        inc.setId(newId);
        inc.setTitle(req.title().trim());
        inc.setDescription(req.description().trim());
        inc.setStatus(IncidentStatus.New);
        inc.setPriority(req.priority());
        inc.setImpact(req.impact());
        inc.setUrgency(req.urgency());
        inc.setCategory(req.category().trim());
        inc.setDepartment(dept);
        inc.setRequester(requester);
        inc.setAssignee(assignee);
        inc.setAffectedService(
            req.affectedService() != null && !req.affectedService().isBlank()
                ? req.affectedService().trim()
                : req.category().trim()
        );
        inc.setResponseDueAt(now.plus(responseMins, ChronoUnit.MINUTES));
        inc.setResolutionDueAt(now.plus(resolutionMins, ChronoUnit.MINUTES));

        IncidentActivity createdAct = new IncidentActivity();
        createdAct.setId("act-" + UUID.randomUUID().toString().substring(0, 8));
        createdAct.setIncident(inc);
        createdAct.setActor(requester);
        createdAct.setAction("Incident Created");
        createdAct.setDetail("Logged as " + req.priority() + " under " + req.category());
        createdAct.setCreatedAt(now);
        inc.getActivityLog().add(createdAct);

        Incident saved = incidentRepository.save(inc);

        notificationService.create(
            "New " + saved.getPriority() + " Incident: " + saved.getId(),
            saved.getTitle(),
            saved.getPriority() == IncidentPriority.P1 ? NotificationCategory.sla : NotificationCategory.incident,
            "incident-details",
            saved.getId()
        );
        auditLogService.record("INCIDENT_CREATED", "Incident", saved.getId(), saved.getTitle());

        return toResponse(saved);
    }

    @Transactional
    public IncidentResponse update(String id, IncidentUpdateRequest req) {
        Incident inc = incidentRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Incident not found: " + id));

        Instant now = Instant.now();
        if (req.title() != null) inc.setTitle(req.title().trim());
        if (req.description() != null) inc.setDescription(req.description().trim());
        if (req.priority() != null) inc.setPriority(req.priority());
        if (req.impact() != null) inc.setImpact(req.impact());
        if (req.urgency() != null) inc.setUrgency(req.urgency());
        if (req.category() != null) inc.setCategory(req.category().trim());

        if (req.departmentId() != null) {
            Department dept = departmentRepository.findById(req.departmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + req.departmentId()));
            inc.setDepartment(dept);
        }
        if (Boolean.TRUE.equals(req.clearAssignee())) {
            inc.setAssignee(null);
        } else if (req.assigneeId() != null && !req.assigneeId().isBlank()) {
            User assignee = userRepository.findById(req.assigneeId())
                .orElseThrow(() -> new ResourceNotFoundException("Assignee not found: " + req.assigneeId()));
            inc.setAssignee(assignee);
        }

        if (req.status() != null) {
            IncidentStatus nextStatus = IncidentStatus.fromLabel(req.status());
            boolean becomingResolved =
                (nextStatus == IncidentStatus.Resolved || nextStatus == IncidentStatus.Closed) &&
                inc.getStatus() != IncidentStatus.Resolved &&
                inc.getStatus() != IncidentStatus.Closed;
            inc.setStatus(nextStatus);
            if (becomingResolved) {
                inc.setResolvedAt(now);
            }
            if (inc.getFirstRespondedAt() == null && nextStatus != IncidentStatus.New) {
                inc.setFirstRespondedAt(now);
            }
        }

        if (req.slaPaused() != null) {
            inc.setSlaPaused(req.slaPaused());
            inc.setSlaPausedReason(Boolean.TRUE.equals(req.slaPaused()) ? req.slaPausedReason() : null);
        }

        String summary = (req.auditSummary() != null && !req.auditSummary().isBlank())
            ? req.auditSummary()
            : "Incident properties updated";

        User actor = resolveCurrentActor();
        IncidentActivity act = new IncidentActivity();
        act.setId("act-" + UUID.randomUUID().toString().substring(0, 8));
        act.setIncident(inc);
        act.setActor(actor);
        act.setAction("Updated");
        act.setDetail(summary);
        act.setCreatedAt(now);
        inc.getActivityLog().add(0, act);

        Incident saved = incidentRepository.save(inc);
        auditLogService.record("INCIDENT_UPDATED", "Incident", saved.getId(), summary);
        return toResponse(saved);
    }

    @Transactional
    public List<IncidentResponse> bulkUpdate(IncidentBulkUpdateRequest req) {
        List<Incident> list = incidentRepository.findAllById(req.ids());
        User actor = resolveCurrentActor();
        User assignee = (req.assigneeId() != null && !req.assigneeId().isBlank())
            ? userRepository.findById(req.assigneeId())
                .orElseThrow(() -> new ResourceNotFoundException("Assignee not found: " + req.assigneeId()))
            : null;
        IncidentStatus nextStatus = (req.status() != null && !req.status().isBlank())
            ? IncidentStatus.fromLabel(req.status())
            : null;

        Instant now = Instant.now();
        for (Incident inc : list) {
            if (assignee != null) inc.setAssignee(assignee);
            if (nextStatus != null) {
                if ((nextStatus == IncidentStatus.Resolved || nextStatus == IncidentStatus.Closed)
                    && inc.getResolvedAt() == null) {
                    inc.setResolvedAt(now);
                }
                inc.setStatus(nextStatus);
            }
            IncidentActivity act = new IncidentActivity();
            act.setId("act-" + UUID.randomUUID().toString().substring(0, 8));
            act.setIncident(inc);
            act.setActor(actor);
            act.setAction("Bulk Update");
            act.setDetail(req.auditSummary());
            act.setCreatedAt(now);
            inc.getActivityLog().add(0, act);
        }
        List<Incident> saved = incidentRepository.saveAll(list);
        auditLogService.record("INCIDENT_BULK_UPDATE", "Incident", String.join(",", req.ids()), req.auditSummary());
        return saved.stream().map(IncidentService::toResponse).toList();
    }

    @Transactional
    public IncidentResponse addComment(String incidentId, IncidentCommentRequest req) {
        Incident inc = incidentRepository.findById(incidentId)
            .orElseThrow(() -> new ResourceNotFoundException("Incident not found: " + incidentId));

        User author = resolveCurrentActor();
        Instant now = Instant.now();

        IncidentComment comment = new IncidentComment();
        comment.setId("cmt-" + UUID.randomUUID().toString().substring(0, 8));
        comment.setIncident(inc);
        comment.setAuthor(author);
        comment.setBody(req.body().trim());
        comment.setInternal(req.isInternal());
        comment.setAttachmentName(req.attachmentName());
        comment.setCreatedAt(now);
        inc.getComments().add(comment);

        if (inc.getFirstRespondedAt() == null) {
            inc.setFirstRespondedAt(now);
        }

        IncidentActivity act = new IncidentActivity();
        act.setId("act-" + UUID.randomUUID().toString().substring(0, 8));
        act.setIncident(inc);
        act.setActor(author);
        act.setAction(req.isInternal() ? "Internal Work Note" : "Public Reply");
        act.setDetail(req.body().trim().substring(0, Math.min(80, req.body().trim().length())));
        act.setCreatedAt(now);
        inc.getActivityLog().add(0, act);

        Incident saved = incidentRepository.save(inc);
        auditLogService.record("INCIDENT_COMMENT", "Incident", saved.getId(), act.getAction());
        return toResponse(saved);
    }

    private User resolveCurrentActor() {
        return userRepository.findById(SecurityUtils.getCurrentUserId())
            .orElseGet(() -> userRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("No active user found")));
    }

    private String generateNextIncidentId() {
        int max = incidentRepository.findAll().stream()
            .mapToInt(i -> {
                try {
                    return Integer.parseInt(i.getId().replaceAll("\\D", ""));
                } catch (NumberFormatException ex) {
                    return 1000;
                }
            })
            .max()
            .orElse(1048);
        return "INC-" + (Math.max(1048, max) + 1);
    }

    public static IncidentResponse toResponse(Incident inc) {
        return new IncidentResponse(
            inc.getId(),
            inc.getTitle(),
            inc.getDescription(),
            inc.getStatus().getDisplayValue(),
            inc.getPriority(),
            inc.getImpact(),
            inc.getUrgency(),
            inc.getCategory(),
            inc.getDepartment().getId(),
            inc.getRequester().getId(),
            inc.getAssignee() != null ? inc.getAssignee().getId() : null,
            inc.getCreatedAt(),
            inc.getUpdatedAt(),
            inc.getResponseDueAt(),
            inc.getResolutionDueAt(),
            inc.getFirstRespondedAt(),
            inc.getResolvedAt(),
            inc.isSlaPaused(),
            inc.getSlaPausedReason(),
            inc.getAffectedService(),
            inc.getComments().stream().map(c -> new IncidentCommentResponse(
                c.getId(),
                c.getAuthor().getId(),
                c.getBody(),
                c.isInternal(),
                c.getCreatedAt(),
                c.getAttachmentName()
            )).toList(),
            inc.getActivityLog().stream().map(a -> new IncidentActivityResponse(
                a.getId(),
                a.getActor().getId(),
                a.getAction(),
                a.getDetail(),
                a.getCreatedAt()
            )).toList()
        );
    }
}
