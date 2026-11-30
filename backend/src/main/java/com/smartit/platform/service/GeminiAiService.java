package com.smartit.platform.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartit.platform.dto.ai.AiDtos.*;
import com.smartit.platform.exception.BusinessValidationException;
import com.smartit.platform.repository.DepartmentRepository;
import com.smartit.platform.security.SecurityUtils;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class GeminiAiService {

    private static final List<String> VALID_CATEGORIES = List.of(
        "Network & VPN",
        "Identity & Access",
        "Cloud Infrastructure",
        "Enterprise Apps",
        "Endpoint & MDM",
        "Database & Storage",
        "Security & Compliance",
        "Hardware & AV"
    );
    private static final List<String> VALID_PRIORITIES = List.of("P1", "P2", "P3", "P4");
    private static final List<String> VALID_IMPACT_URGENCY = List.of("High", "Medium", "Low");

    private final String apiKey;
    private final String model;
    private final ObjectMapper objectMapper;
    private final DepartmentRepository departmentRepository;
    private final AuditLogService auditLogService;
    private final HttpClient httpClient;

    public GeminiAiService(
        @Value("${smartit.ai.gemini-api-key:}") String apiKey,
        @Value("${smartit.ai.model:gemini-4-hydrogen}") String model,
        ObjectMapper objectMapper,
        DepartmentRepository departmentRepository,
        AuditLogService auditLogService
    ) {
        this.apiKey = apiKey;
        this.model = model;
        this.objectMapper = objectMapper;
        this.departmentRepository = departmentRepository;
        this.auditLogService = auditLogService;
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    public AiChatResponse chat(AiChatRequest req) {
        ensureApiKey();
        String systemPrompt = "You are the SmartIT Enterprise Service Desk Copilot. " +
            "Assist IT managers and SREs with incident classification, priority assessment, summarization, troubleshooting diagnostics, and resolution summaries.\n" +
            (req.workspaceContext() != null ? "\nLIVE WORKSPACE CONTEXT:\n" + req.workspaceContext() : "");

        List<Map<String, Object>> contents = req.messages().stream()
            .filter(m -> m.content() != null && !m.content().isBlank())
            .map(m -> Map.<String, Object>of(
                "role", "assistant".equalsIgnoreCase(m.role()) ? "model" : "user",
                "parts", List.of(Map.of("text", m.content().trim()))
            ))
            .toList();

        Map<String, Object> body = Map.of(
            "system_instruction", Map.of("parts", List.of(Map.of("text", systemPrompt))),
            "contents", contents
        );

        String text = invokeGeminiWithRetry(() -> invokeGemini(body));
        auditLogService.record(
            SecurityUtils.currentUserId(),
            SecurityUtils.currentUserEmail(),
            "AI_COPILOT_QUERY",
            "AiAssistant",
            "chat",
            "Generated operational copilot guidance",
            null
        );
        return new AiChatResponse(text);
    }

    public AiClassificationResponse classify(AiClassifyRequest req) {
        ensureApiKey();
        List<DepartmentSummaryInput> depts = resolveDepartments(req.departments());
        String deptDesc = depts.stream()
            .map(d -> String.format("%s (%s - %s)", d.id(), d.name(), d.code()))
            .reduce((a, b) -> a + "; " + b)
            .orElse("none");

        String prompt = String.format(
            "Classify this IT incident and recommend ITIL Impact, Urgency, Priority, and owning Support Group.%n" +
            "Allowed Categories: %s%nAllowed Departments: %s%nTitle: %s%n%sDescription: %s",
            String.join(", ", VALID_CATEGORIES),
            deptDesc,
            req.title().trim(),
            req.affectedService() != null && !req.affectedService().isBlank()
                ? "Affected Service: " + req.affectedService().trim() + "\n" : "",
            req.description().trim()
        );

        Map<String, Object> body = Map.of(
            "system_instruction", Map.of("parts", List.of(Map.of("text",
                "You are an enterprise ITIL service desk classifier. Return strict JSON matching the schema."))),
            "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
            "generationConfig", Map.of(
                "responseMimeType", "application/json",
                "responseSchema", Map.of(
                    "type", "OBJECT",
                    "properties", Map.of(
                        "suggestedCategory", Map.of("type", "STRING"),
                        "classificationRationale", Map.of("type", "STRING"),
                        "suggestedDepartmentId", Map.of("type", "STRING"),
                        "recommendedPriority", Map.of("type", "STRING"),
                        "recommendedImpact", Map.of("type", "STRING"),
                        "recommendedUrgency", Map.of("type", "STRING"),
                        "priorityRationale", Map.of("type", "STRING"),
                        "confidenceScore", Map.of("type", "INTEGER")
                    ),
                    "required", List.of(
                        "suggestedCategory", "classificationRationale", "recommendedPriority",
                        "recommendedImpact", "recommendedUrgency", "priorityRationale"
                    )
                )
            )
        );

        JsonNode root = invokeGeminiJsonWithRetry(body);
        List<String> warnings = new ArrayList<>();
        String category = normalizeCategory(root.path("suggestedCategory").asText(""), VALID_CATEGORIES.get(0), warnings);
        String impact = normalizeEnum(root.path("recommendedImpact").asText(""), VALID_IMPACT_URGENCY, "Medium", "Impact", warnings);
        String urgency = normalizeEnum(root.path("recommendedUrgency").asText(""), VALID_IMPACT_URGENCY, "Medium", "Urgency", warnings);
        String priority = normalizeEnum(root.path("recommendedPriority").asText(""), VALID_PRIORITIES, "P3", "Priority", warnings);
        String deptId = validateDepartmentId(root.path("suggestedDepartmentId").asText(""), depts, warnings);
        int confidence = clampConfidence(root.path("confidenceScore").asInt(82));

        String classRationale = nonBlankOrFallback(root.path("classificationRationale").asText(""),
            "Matched incident symptoms to " + category + ".", 500);
        String priorityRationale = nonBlankOrFallback(root.path("priorityRationale").asText(""),
            String.format("Assessed as %s (%s impact / %s urgency).", priority, impact, urgency), 500);

        auditLogService.record(
            SecurityUtils.currentUserId(),
            SecurityUtils.currentUserEmail(),
            "AI_CLASSIFICATION_SUGGESTED",
            "AiAssistant",
            "draft",
            category + " / " + priority,
            null
        );

        return new AiClassificationResponse(new AiClassificationResult(
            category, classRationale, deptId, priority, impact, urgency,
            priorityRationale, confidence, warnings.isEmpty(), warnings, "gemini"
        ));
    }

    public AiTriageResponse triage(AiTriageRequest req) {
        ensureApiKey();
        IncidentTriageInput inc = req.incident();
        List<DepartmentSummaryInput> depts = resolveDepartments(req.departments());
        List<KbSummaryInput> kbList = req.kbArticles() != null ? req.kbArticles() : List.of();

        StringBuilder kbPrompt = new StringBuilder();
        for (KbSummaryInput k : kbList) {
            kbPrompt.append(String.format("%s (%s): %s - %s%n", k.id(), k.category(), k.title(), k.summary()));
        }

        StringBuilder commentPrompt = new StringBuilder();
        if (inc.comments() != null) {
            for (CommentSummaryInput c : inc.comments()) {
                commentPrompt.append(String.format("- [%s] %s: %s%n",
                    c.isInternal() ? "Work Note" : "Public Reply", c.author(), c.body()));
            }
        }

        String deptDesc = depts.stream()
            .map(d -> String.format("%s (%s - %s)", d.id(), d.name(), d.code()))
            .reduce((a, b) -> a + "; " + b)
            .orElse("none");

        String prompt = String.format(
            "Perform comprehensive ITSM triage for incident %s:%n" +
            "Title: %s%nStatus: %s | Service: %s%nCurrent Classification: %s | Priority: %s | Impact: %s | Urgency: %s%n" +
            "Allowed Categories: %s%nAllowed Departments: %s%nDescription:%n%s%n%s%s",
            inc.id(), inc.title(),
            inc.status() != null ? inc.status() : "Open",
            inc.affectedService() != null ? inc.affectedService() : inc.category(),
            inc.category(), inc.priority(), inc.impact(), inc.urgency(),
            String.join(", ", VALID_CATEGORIES), deptDesc, inc.description(),
            commentPrompt.isEmpty() ? "" : "\nRecent Timeline Notes:\n" + commentPrompt,
            kbPrompt.isEmpty() ? "" : "\nAvailable KB Articles:\n" + kbPrompt
        );

        Map<String, Object> body = Map.of(
            "system_instruction", Map.of("parts", List.of(Map.of("text",
                "You are a senior IT Service Management triage and resolution engineer. Return concise JSON covering classification, priority recommendation, incident summary, troubleshooting steps, resolution summary, and requester draft reply."))),
            "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
            "generationConfig", Map.of(
                "responseMimeType", "application/json",
                "responseSchema", Map.of(
                    "type", "OBJECT",
                    "properties", Map.ofEntries(
                        Map.entry("suggestedCategory", Map.of("type", "STRING")),
                        Map.entry("classificationRationale", Map.of("type", "STRING")),
                        Map.entry("suggestedDepartmentId", Map.of("type", "STRING")),
                        Map.entry("recommendedPriority", Map.of("type", "STRING")),
                        Map.entry("recommendedImpact", Map.of("type", "STRING")),
                        Map.entry("recommendedUrgency", Map.of("type", "STRING")),
                        Map.entry("priorityRationale", Map.of("type", "STRING")),
                        Map.entry("incidentSummary", Map.of("type", "STRING")),
                        Map.entry("probableCause", Map.of("type", "STRING")),
                        Map.entry("resolutionSteps", Map.of("type", "ARRAY", "items", Map.of("type", "STRING"))),
                        Map.entry("matchedKbId", Map.of("type", "STRING")),
                        Map.entry("resolutionSummary", Map.of("type", "STRING")),
                        Map.entry("draftReply", Map.of("type", "STRING")),
                        Map.entry("confidenceScore", Map.of("type", "INTEGER"))
                    ),
                    "required", List.of(
                        "suggestedCategory", "recommendedPriority", "recommendedImpact",
                        "recommendedUrgency", "incidentSummary", "probableCause",
                        "resolutionSteps", "resolutionSummary", "draftReply"
                    )
                )
            )
        );

        JsonNode root = invokeGeminiJsonWithRetry(body);
        List<String> warnings = new ArrayList<>();

        String fallbackPrio = normalizeEnum(inc.priority(), VALID_PRIORITIES, "P3", "Current Priority", new ArrayList<>());
        String fallbackImp = normalizeEnum(inc.impact(), VALID_IMPACT_URGENCY, "Medium", "Current Impact", new ArrayList<>());
        String fallbackUrg = normalizeEnum(inc.urgency(), VALID_IMPACT_URGENCY, "Medium", "Current Urgency", new ArrayList<>());

        String suggestedCategory = normalizeCategory(root.path("suggestedCategory").asText(""), inc.category(), warnings);
        String recommendedPriority = normalizeEnum(root.path("recommendedPriority").asText(""), VALID_PRIORITIES, fallbackPrio, "Priority", warnings);
        String recommendedImpact = normalizeEnum(root.path("recommendedImpact").asText(""), VALID_IMPACT_URGENCY, fallbackImp, "Impact", warnings);
        String recommendedUrgency = normalizeEnum(root.path("recommendedUrgency").asText(""), VALID_IMPACT_URGENCY, fallbackUrg, "Urgency", warnings);
        String suggestedDeptId = validateDepartmentId(root.path("suggestedDepartmentId").asText(""), depts, warnings);

        String rawKb = root.path("matchedKbId").asText("").trim();
        String matchedKbId = null;
        if (!rawKb.isEmpty()) {
            matchedKbId = kbList.stream()
                .map(KbSummaryInput::id)
                .filter(id -> id.equalsIgnoreCase(rawKb))
                .findFirst()
                .orElse(null);
            if (matchedKbId == null) {
                warnings.add("Unmatched KB reference \"" + rawKb + "\" cleared during validation.");
            }
        }

        List<String> steps = new ArrayList<>();
        if (root.path("resolutionSteps").isArray()) {
            for (JsonNode step : root.path("resolutionSteps")) {
                String text = step.asText("").trim();
                if (!text.isEmpty() && steps.size() < 8) {
                    steps.add(text.length() > 400 ? text.substring(0, 400) : text);
                }
            }
        }
        if (steps.isEmpty()) {
            warnings.add("AI returned no diagnostic steps; supplied baseline verification step.");
            steps.add("Validate service health telemetry and reproduce symptoms with affected requester.");
        }

        String classRationale = nonBlankOrFallback(root.path("classificationRationale").asText(""),
            "Categorized under " + suggestedCategory + " based on affected service and symptoms.", 500);
        String priorityRationale = nonBlankOrFallback(root.path("priorityRationale").asText(""),
            String.format("Recommended %s (%s impact / %s urgency).", recommendedPriority, recommendedImpact, recommendedUrgency), 500);
        String incidentSummary = nonBlankOrFallback(root.path("incidentSummary").asText(""),
            String.format("%s: %s (%s, %s).", inc.id(), inc.title(), suggestedCategory, recommendedPriority), 1200);
        String probableCause = nonBlankOrFallback(root.path("probableCause").asText(""),
            "Pending log correlation and telemetry inspection.", 1000);
        String resolutionSummary = nonBlankOrFallback(root.path("resolutionSummary").asText(""),
            String.format("Investigated %s (%s); verified remediation steps and confirmed service stability prior to closure.", inc.id(), suggestedCategory), 1200);
        String draftReply = nonBlankOrFallback(root.path("draftReply").asText(""),
            String.format("We are actively investigating %s (\"%s\") and will share the next status update shortly.", inc.id(), inc.title()), 1200);
        int confidence = clampConfidence(root.path("confidenceScore").asInt(85));

        auditLogService.record(
            SecurityUtils.currentUserId(),
            SecurityUtils.currentUserEmail(),
            "AI_TRIAGE_SUGGESTED",
            "Incident",
            inc.id(),
            String.format("Pending agent approval (%s, %s)", suggestedCategory, recommendedPriority),
            null
        );

        return new AiTriageResponse(new AiTriageResult(
            suggestedCategory,
            classRationale,
            suggestedDeptId,
            recommendedPriority,
            recommendedImpact,
            recommendedUrgency,
            priorityRationale,
            incidentSummary,
            probableCause,
            steps,
            matchedKbId,
            resolutionSummary,
            draftReply,
            confidence,
            warnings.isEmpty(),
            warnings,
            "gemini"
        ));
    }

    private List<DepartmentSummaryInput> resolveDepartments(List<DepartmentSummaryInput> supplied) {
        if (supplied != null && !supplied.isEmpty()) {
            return supplied;
        }
        return departmentRepository.findAll().stream()
            .map(d -> new DepartmentSummaryInput(d.getId(), d.getName(), d.getCode()))
            .toList();
    }

    private String normalizeEnum(String raw, List<String> allowed, String fallback, String label, List<String> warnings) {
        if (raw != null && !raw.isBlank()) {
            String trimmed = raw.trim();
            for (String candidate : allowed) {
                if (candidate.equalsIgnoreCase(trimmed)) {
                    return candidate;
                }
            }
            for (String candidate : allowed) {
                if (trimmed.toUpperCase(Locale.ROOT).contains(candidate.toUpperCase(Locale.ROOT))) {
                    return candidate;
                }
            }
        }
        warnings.add(label + " normalized to " + fallback + ".");
        return fallback;
    }

    private String normalizeCategory(String raw, String fallback, List<String> warnings) {
        if (raw != null && !raw.isBlank()) {
            String trimmed = raw.trim();
            for (String c : VALID_CATEGORIES) {
                if (c.equalsIgnoreCase(trimmed)) {
                    return c;
                }
            }
            for (String c : VALID_CATEGORIES) {
                String head = c.split(" ")[0].toLowerCase(Locale.ROOT);
                if (trimmed.toLowerCase(Locale.ROOT).contains(head)
                    || c.toLowerCase(Locale.ROOT).contains(trimmed.toLowerCase(Locale.ROOT))) {
                    warnings.add("Mapped suggested category \"" + trimmed + "\" to taxonomy \"" + c + "\".");
                    return c;
                }
            }
        }
        String safe = VALID_CATEGORIES.contains(fallback) ? fallback : VALID_CATEGORIES.get(0);
        warnings.add("Category defaulted to \"" + safe + "\" after taxonomy validation.");
        return safe;
    }

    private String validateDepartmentId(String rawDept, List<DepartmentSummaryInput> depts, List<String> warnings) {
        if (rawDept == null || rawDept.isBlank()) {
            return null;
        }
        String trimmed = rawDept.trim();
        for (DepartmentSummaryInput d : depts) {
            if (d.id().equals(trimmed) || d.code().equalsIgnoreCase(trimmed)) {
                return d.id();
            }
        }
        warnings.add("Ignored unrecognized department suggestion \"" + trimmed + "\".");
        return null;
    }

    private String nonBlankOrFallback(String val, String fallback, int maxLen) {
        String base = (val != null && !val.isBlank()) ? val.trim() : fallback;
        return base.length() > maxLen ? base.substring(0, maxLen) : base;
    }

    private int clampConfidence(int raw) {
        return Math.max(10, Math.min(100, raw));
    }

    private void ensureApiKey() {
        if (apiKey == null || apiKey.isBlank() || "MY_GEMINI_API_KEY".equals(apiKey)) {
            throw new BusinessValidationException("GEMINI_API_KEY is not configured on the backend server.");
        }
    }

    private JsonNode invokeGeminiJsonWithRetry(Map<String, Object> payload) {
        return invokeGeminiWithRetry(() -> {
            String raw = invokeGemini(payload);
            String cleaned = raw.trim()
                .replaceAll("^```(?:json)?\\s*", "")
                .replaceAll("\\s*```$", "")
                .trim();
            try {
                JsonNode node = objectMapper.readTree(cleaned);
                if (!node.isObject()) {
                    throw new BusinessValidationException("AI response failed JSON object validation.");
                }
                return node;
            } catch (Exception ex) {
                throw new BusinessValidationException("Unable to parse structured AI response.");
            }
        });
    }

    private <T> T invokeGeminiWithRetry(Supplier<T> call) {
        RuntimeException last = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                return call.get();
            } catch (RuntimeException ex) {
                last = ex;
                String msg = ex.getMessage() != null ? ex.getMessage() : "";
                boolean nonRetryable = msg.contains("HTTP 400") || msg.contains("HTTP 401")
                    || msg.contains("HTTP 403") || msg.contains("HTTP 404") || msg.contains("HTTP 429")
                    || msg.contains("not configured");
                if (nonRetryable || attempt == 1) {
                    throw ex;
                }
                try {
                    Thread.sleep(600);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw ex;
                }
            }
        }
        throw last != null ? last : new BusinessValidationException("Gemini AI request failed.");
    }

    private String invokeGemini(Map<String, Object> payload) {
        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(45))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .header("User-Agent", "aistudio-build")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 400) {
                throw new BusinessValidationException("Gemini API request failed with HTTP " + response.statusCode());
            }

            JsonNode root = objectMapper.readTree(response.body());
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
            if (text.isBlank()) {
                throw new BusinessValidationException("Empty response received from Gemini model.");
            }
            return text;
        } catch (BusinessValidationException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BusinessValidationException("Failed to contact Gemini API: " + ex.getMessage());
        }
    }
}
