package com.smartit.platform.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class AiDtos {
    private AiDtos() {}

    public record ChatMessageDto(
        @NotBlank String role,
        @NotBlank String content
    ) {}

    public record AiChatRequest(
        @NotEmpty List<ChatMessageDto> messages,
        String workspaceContext
    ) {}

    public record AiChatResponse(String reply) {}

    public record DepartmentSummaryInput(
        String id,
        String name,
        String code
    ) {}

    public record CommentSummaryInput(
        String author,
        boolean isInternal,
        String body
    ) {}

    public record AiClassifyRequest(
        @NotBlank @Size(min = 4, max = 240) String title,
        @NotBlank @Size(min = 8, max = 5000) String description,
        String affectedService,
        List<DepartmentSummaryInput> departments
    ) {}

    public record AiClassificationResult(
        String suggestedCategory,
        String classificationRationale,
        String suggestedDepartmentId,
        String recommendedPriority,
        String recommendedImpact,
        String recommendedUrgency,
        String priorityRationale,
        int confidenceScore,
        boolean validated,
        List<String> validationWarnings,
        String source
    ) {}

    public record AiClassificationResponse(AiClassificationResult classification) {}

    public record IncidentTriageInput(
        @NotBlank String id,
        @NotBlank String title,
        @NotBlank String description,
        String status,
        String category,
        String priority,
        String impact,
        String urgency,
        String affectedService,
        List<CommentSummaryInput> comments
    ) {}

    public record KbSummaryInput(
        String id,
        String title,
        String category,
        String summary
    ) {}

    public record AiTriageRequest(
        @NotNull IncidentTriageInput incident,
        List<DepartmentSummaryInput> departments,
        List<KbSummaryInput> kbArticles
    ) {}

    public record AiTriageResult(
        String suggestedCategory,
        String classificationRationale,
        String suggestedDepartmentId,
        String recommendedPriority,
        String recommendedImpact,
        String recommendedUrgency,
        String priorityRationale,
        String incidentSummary,
        String probableCause,
        List<String> resolutionSteps,
        String matchedKbId,
        String resolutionSummary,
        String draftReply,
        int confidenceScore,
        boolean validated,
        List<String> validationWarnings,
        String source
    ) {}

    public record AiTriageResponse(AiTriageResult triage) {}
}
