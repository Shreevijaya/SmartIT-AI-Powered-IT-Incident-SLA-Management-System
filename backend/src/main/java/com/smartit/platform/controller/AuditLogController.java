package com.smartit.platform.controller;

import com.smartit.platform.dto.common.PagedResponse;
import com.smartit.platform.dto.domain.DomainDtos.AuditLogResponse;
import com.smartit.platform.service.AuditLogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/audit-logs")
@Tag(name = "Audit Logs", description = "System-wide compliance and mutation audit trail")
public class AuditLogController {

    private final AuditLogService auditLogService;

    public AuditLogController(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Operation(summary = "List paginated system audit log entries")
    public ResponseEntity<PagedResponse<AuditLogResponse>> list(
        @RequestParam(required = false) String entityType,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "25") int size
    ) {
        return ResponseEntity.ok(auditLogService.list(entityType, page, size));
    }
}
