package com.smartit.platform.dto.domain;

import com.smartit.platform.entity.enums.ArticleStatus;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.entity.enums.NotificationCategory;
import com.smartit.platform.entity.enums.SlaTier;
import com.smartit.platform.entity.enums.UserRole;
import com.smartit.platform.entity.enums.UserStatus;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class DomainDtos {
    private DomainDtos() {}

    public record SlaPolicyRequest(
        @NotBlank @Size(min = 4, max = 160) String name,
        @NotNull IncidentPriority priority,
        @Min(5) int responseTargetMins,
        @Min(15) int resolutionTargetMins,
        boolean businessHoursOnly,
        @Min(50) @Max(99) int escalationThresholdPct,
        @NotNull UserRole escalateToRole,
        Boolean active,
        @Size(max = 1000) String description
    ) {}

    public record SlaPolicyResponse(
        String id,
        String name,
        IncidentPriority priority,
        int responseTargetMins,
        int resolutionTargetMins,
        boolean businessHoursOnly,
        int escalationThresholdPct,
        UserRole escalateToRole,
        boolean active,
        String description
    ) {}

    public record KbArticleRequest(
        @NotBlank @Size(min = 6, max = 240) String title,
        @NotBlank String category,
        @NotBlank @Size(min = 10, max = 1000) String summary,
        @NotBlank @Size(min = 20) String content,
        @NotNull ArticleStatus status,
        @Min(1) int readTimeMins
    ) {}

    public record KbArticleResponse(
        String id,
        String title,
        String category,
        String summary,
        String content,
        String authorId,
        ArticleStatus status,
        int views,
        int helpfulCount,
        int notHelpfulCount,
        Instant updatedAt,
        int readTimeMins
    ) {}

    public record KbVoteRequest(boolean helpful) {}

    public record UserRequest(
        @NotBlank @Size(min = 2, max = 120) String name,
        @NotBlank @Email String email,
        @NotNull UserRole role,
        @NotBlank @Size(min = 2, max = 160) String title,
        String departmentId,
        @NotNull UserStatus status,
        @Size(max = 40) String phone,
        String avatarUrl,
        @Size(min = 8, max = 128) String newPassword
    ) {}

    public record UserResponse(
        String id,
        String name,
        String email,
        UserRole role,
        String title,
        String departmentId,
        UserStatus status,
        String phone,
        String avatarUrl,
        Instant lastActiveAt
    ) {}

    public record DepartmentRequest(
        @NotBlank @Size(min = 3, max = 120) String name,
        @NotBlank @Size(min = 2, max = 24) String code,
        String leadId,
        @NotBlank @Email String emailAlias,
        @NotNull SlaTier slaTier,
        @NotBlank @Size(max = 40) String costCenter,
        @Size(max = 1000) String description
    ) {}

    public record DepartmentResponse(
        String id,
        String name,
        String code,
        String leadId,
        String emailAlias,
        SlaTier slaTier,
        String costCenter,
        String description
    ) {}

    public record NotificationResponse(
        String id,
        String title,
        String message,
        NotificationCategory category,
        boolean read,
        Instant createdAt,
        String targetPage,
        String targetId
    ) {}

    public record NotificationReadRequest(boolean read) {}

    public record WorkspaceSettingsRequest(
        @NotBlank @Size(min = 2, max = 160) String orgName,
        @NotBlank @Email String supportEmail,
        @NotBlank String timezone,
        @NotNull IncidentPriority defaultPriority,
        boolean autoAssignCritical,
        @Min(50) @Max(99) int slaWarningThresholdPct,
        @NotBlank String digestFrequency,
        @NotBlank String theme,
        boolean compactTables
    ) {}

    public record WorkspaceSettingsResponse(
        String orgName,
        String supportEmail,
        String timezone,
        IncidentPriority defaultPriority,
        boolean autoAssignCritical,
        int slaWarningThresholdPct,
        String digestFrequency,
        String theme,
        boolean compactTables
    ) {}

    public record AuditLogResponse(
        String id,
        String actorId,
        String actorEmail,
        String action,
        String entityType,
        String entityId,
        String details,
        String ipAddress,
        Instant createdAt
    ) {}
}
