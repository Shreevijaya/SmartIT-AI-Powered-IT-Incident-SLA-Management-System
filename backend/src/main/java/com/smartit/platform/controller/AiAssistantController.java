package com.smartit.platform.controller;

import com.smartit.platform.dto.ai.AiDtos.*;
import com.smartit.platform.service.GeminiAiService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/ai")
@Tag(name = "AI Assistant", description = "Server-side Gemini service desk copilot, classification, priority, summarization, troubleshooting, and resolution recommendations")
public class AiAssistantController {

    private final GeminiAiService geminiAiService;

    public AiAssistantController(GeminiAiService geminiAiService) {
        this.geminiAiService = geminiAiService;
    }

    @PostMapping("/chat")
    @Operation(summary = "Send multi-turn service desk prompt with optional live context")
    public ResponseEntity<AiChatResponse> chat(@Valid @RequestBody AiChatRequest request) {
        return ResponseEntity.ok(geminiAiService.chat(request));
    }

    @PostMapping("/classify")
    @Operation(summary = "Suggest incident category, support department, and priority for a new ticket (pending agent approval)")
    public ResponseEntity<AiClassificationResponse> classify(@Valid @RequestBody AiClassifyRequest request) {
        return ResponseEntity.ok(geminiAiService.classify(request));
    }

    @PostMapping("/triage")
    @Operation(summary = "Generate validated classification, priority, summary, troubleshooting plan, and resolution summary (pending agent approval)")
    public ResponseEntity<AiTriageResponse> triage(@Valid @RequestBody AiTriageRequest request) {
        return ResponseEntity.ok(geminiAiService.triage(request));
    }
}
