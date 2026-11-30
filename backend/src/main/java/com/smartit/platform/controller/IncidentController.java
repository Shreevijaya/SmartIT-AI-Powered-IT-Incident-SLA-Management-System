package com.smartit.platform.controller;

import com.smartit.platform.dto.common.PagedResponse;
import com.smartit.platform.dto.incident.IncidentDtos.*;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.service.IncidentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/incidents")
@Tag(name = "Incidents", description = "Incident lifecycle, filtering, pagination, bulk triage, and comments")
public class IncidentController {

    private final IncidentService incidentService;

    public IncidentController(IncidentService incidentService) {
        this.incidentService = incidentService;
    }

    @GetMapping
    @Operation(summary = "List incidents with search, filtering, sorting, and pagination")
    public ResponseEntity<PagedResponse<IncidentResponse>> list(
        @RequestParam(required = false) String search,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) IncidentPriority priority,
        @RequestParam(required = false) String departmentId,
        @RequestParam(required = false) String assigneeId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "25") int size,
        @RequestParam(defaultValue = "updatedAt") String sortBy,
        @RequestParam(defaultValue = "desc") String sortDir
    ) {
        return ResponseEntity.ok(
            incidentService.list(search, status, priority, departmentId, assigneeId, page, size, sortBy, sortDir)
        );
    }

    @GetMapping("/{id}")
    @Operation(summary = "Fetch single incident with comments and audit activity log")
    public ResponseEntity<IncidentResponse> getById(@PathVariable String id) {
        return ResponseEntity.ok(incidentService.getById(id));
    }

    @PostMapping
    @Operation(summary = "Create a new incident and calculate SLA deadlines")
    public ResponseEntity<IncidentResponse> create(@Valid @RequestBody IncidentCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(incidentService.create(request));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ENGINEER','ANALYST')")
    @Operation(summary = "Update incident properties, status, assignment, or SLA pause state")
    public ResponseEntity<IncidentResponse> update(
        @PathVariable String id,
        @Valid @RequestBody IncidentUpdateRequest request
    ) {
        return ResponseEntity.ok(incidentService.update(id, request));
    }

    @PatchMapping("/bulk")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ENGINEER','ANALYST')")
    @Operation(summary = "Bulk assign or update status for multiple incidents")
    public ResponseEntity<List<IncidentResponse>> bulkUpdate(
        @Valid @RequestBody IncidentBulkUpdateRequest request
    ) {
        return ResponseEntity.ok(incidentService.bulkUpdate(request));
    }

    @PostMapping("/{id}/comments")
    @Operation(summary = "Post a public reply or internal work note on an incident")
    public ResponseEntity<IncidentResponse> addComment(
        @PathVariable String id,
        @Valid @RequestBody IncidentCommentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(incidentService.addComment(id, request));
    }
}
