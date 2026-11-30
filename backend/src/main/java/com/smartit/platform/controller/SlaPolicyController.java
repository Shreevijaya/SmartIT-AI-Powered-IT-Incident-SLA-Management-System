package com.smartit.platform.controller;

import com.smartit.platform.dto.domain.DomainDtos.SlaPolicyRequest;
import com.smartit.platform.dto.domain.DomainDtos.SlaPolicyResponse;
import com.smartit.platform.service.SlaPolicyService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/sla-policies")
@Tag(name = "SLA Policies", description = "Service Level Agreement target management")
public class SlaPolicyController {

    private final SlaPolicyService slaPolicyService;

    public SlaPolicyController(SlaPolicyService slaPolicyService) {
        this.slaPolicyService = slaPolicyService;
    }

    @GetMapping
    @Operation(summary = "List all configured SLA policies")
    public ResponseEntity<List<SlaPolicyResponse>> list() {
        return ResponseEntity.ok(slaPolicyService.listAll());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Create a new SLA policy")
    public ResponseEntity<SlaPolicyResponse> create(@Valid @RequestBody SlaPolicyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(slaPolicyService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Update an existing SLA policy")
    public ResponseEntity<SlaPolicyResponse> update(
        @PathVariable String id,
        @Valid @RequestBody SlaPolicyRequest request
    ) {
        return ResponseEntity.ok(slaPolicyService.update(id, request));
    }

    @PatchMapping("/{id}/toggle")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Enable or disable an SLA policy")
    public ResponseEntity<SlaPolicyResponse> toggle(@PathVariable String id) {
        return ResponseEntity.ok(slaPolicyService.toggle(id));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "Delete an SLA policy")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        slaPolicyService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
