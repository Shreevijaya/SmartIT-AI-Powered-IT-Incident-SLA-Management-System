package com.smartit.platform.dto.incident;

import com.smartit.platform.entity.enums.ImpactUrgency;
import com.smartit.platform.entity.enums.IncidentPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class IncidentDtos {
    private IncidentDtos() {}

    public record IncidentCreateRequest(
        @NotBlank(message = "Incident title is required")
        @Size(min = 6, max = 240, message = "Title must be between 6 and 240 characters")
        String title,

        @NotBlank(message = "Incident description is required")
        @Size(min = 15, max = 5000, message = "Description must be at least 15 characters")
        String description,

        @NotNull(message = "Priority is required")
        IncidentPriority priority,

        @NotNull(message = "Impact is required")
        ImpactUrgency impact,

        @NotNull(message = "Urgency is required")
        ImpactUrgency urgency,

        @NotBlank(message = "Category is required")
        String category,

        @NotBlank(message = "Department ID is required")
        String departmentId,

        String assigneeId,

        @Size(max = 160)
        String affectedService
    ) {}

    public record IncidentUpdateRequest(
        @Size(min = 6, max = 240)
        String title,
        @Size(min = 10, max = 5000)
        String description,
        String status,
        IncidentPriority priority,
        ImpactUrgency impact,
        ImpactUrgency urgency,
        String category,
        String departmentId,
        String assigneeId,
        Boolean clearAssignee,
        Boolean slaPaused,
        String slaPausedReason,
        String auditSummary
    ) {}

    public record IncidentBulkUpdateRequest(
        @NotEmpty(message = "At least one incident ID is required")
        List<String> ids,
        String status,
        String assigneeId,
        @NotBlank(message = "Audit summary is required")
        String auditSummary
    ) {}

    public record IncidentCommentRequest(
        @NotBlank(message = "Comment body cannot be blank")
        @Size(min = 3, max = 4000)
        String body,
        boolean isInternal,
        @Size(max = 255)
        String attachmentName
    ) {}

    public record IncidentCommentResponse(
        String id,
        String authorId,
        String body,
        boolean isInternal,
        Instant createdAt,
        String attachmentName
    ) {}

    public record IncidentActivityResponse(
        String id,
        String actorId,
        String action,
        String detail,
        Instant createdAt
    ) {}

    public record IncidentResponse(
        String id,
        String title,
        String description,
        String status,
        IncidentPriority priority,
        ImpactUrgency impact,
        ImpactUrgency urgency,
        String category,
        String departmentId,
        String requesterId,
        String assigneeId,
        Instant createdAt,
        Instant updatedAt,
        Instant responseDueAt,
        Instant resolutionDueAt,
        Instant firstRespondedAt,
        Instant resolvedAt,
        boolean slaPaused,
        String slaPausedReason,
        String affectedService,
        List<IncidentCommentResponse> comments,
        List<IncidentActivityResponse> activityLog
    ) {}
}
