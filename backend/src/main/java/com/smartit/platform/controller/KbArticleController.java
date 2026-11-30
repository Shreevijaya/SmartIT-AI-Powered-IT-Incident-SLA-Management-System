package com.smartit.platform.controller;

import com.smartit.platform.dto.domain.DomainDtos.KbArticleRequest;
import com.smartit.platform.dto.domain.DomainDtos.KbArticleResponse;
import com.smartit.platform.dto.domain.DomainDtos.KbVoteRequest;
import com.smartit.platform.entity.enums.ArticleStatus;
import com.smartit.platform.service.KbArticleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/kb-articles")
@Tag(name = "Knowledge Base", description = "Runbook articles, search, view counters, and helpfulness voting")
public class KbArticleController {

    private final KbArticleService kbArticleService;

    public KbArticleController(KbArticleService kbArticleService) {
        this.kbArticleService = kbArticleService;
    }

    @GetMapping
    @Operation(summary = "Search and filter Knowledge Base articles")
    public ResponseEntity<List<KbArticleResponse>> list(
        @RequestParam(required = false) String search,
        @RequestParam(required = false) String category,
        @RequestParam(required = false) ArticleStatus status
    ) {
        return ResponseEntity.ok(kbArticleService.list(search, category, status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ENGINEER','ANALYST')")
    @Operation(summary = "Create a Knowledge Base article")
    public ResponseEntity<KbArticleResponse> create(@Valid @RequestBody KbArticleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(kbArticleService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ENGINEER','ANALYST')")
    @Operation(summary = "Update a Knowledge Base article")
    public ResponseEntity<KbArticleResponse> update(
        @PathVariable String id,
        @Valid @RequestBody KbArticleRequest request
    ) {
        return ResponseEntity.ok(kbArticleService.update(id, request));
    }

    @PostMapping("/{id}/view")
    @Operation(summary = "Increment article view counter")
    public ResponseEntity<KbArticleResponse> recordView(@PathVariable String id) {
        return ResponseEntity.ok(kbArticleService.recordView(id));
    }

    @PostMapping("/{id}/vote")
    @Operation(summary = "Record helpful or not-helpful feedback vote")
    public ResponseEntity<KbArticleResponse> vote(
        @PathVariable String id,
        @RequestBody KbVoteRequest request
    ) {
        return ResponseEntity.ok(kbArticleService.vote(id, request.helpful()));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Delete a Knowledge Base article")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        kbArticleService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
