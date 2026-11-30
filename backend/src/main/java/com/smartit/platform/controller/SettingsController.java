package com.smartit.platform.controller;

import com.smartit.platform.dto.domain.DomainDtos.WorkspaceSettingsRequest;
import com.smartit.platform.dto.domain.DomainDtos.WorkspaceSettingsResponse;
import com.smartit.platform.service.WorkspaceSettingsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/settings")
@Tag(name = "Settings", description = "Organization, routing, and UI defaults")
public class SettingsController {

    private final WorkspaceSettingsService settingsService;

    public SettingsController(WorkspaceSettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    @Operation(summary = "Retrieve workspace settings")
    public ResponseEntity<WorkspaceSettingsResponse> get() {
        return ResponseEntity.ok(settingsService.getSettings());
    }

    @PutMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Update workspace settings")
    public ResponseEntity<WorkspaceSettingsResponse> update(
        @Valid @RequestBody WorkspaceSettingsRequest request
    ) {
        return ResponseEntity.ok(settingsService.updateSettings(request));
    }
}
