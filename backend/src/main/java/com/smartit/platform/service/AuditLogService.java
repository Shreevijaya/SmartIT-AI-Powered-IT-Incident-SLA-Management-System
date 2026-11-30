package com.smartit.platform.service;

import com.smartit.platform.dto.common.PagedResponse;
import com.smartit.platform.dto.domain.DomainDtos.AuditLogResponse;
import com.smartit.platform.entity.AuditLog;
import com.smartit.platform.repository.AuditLogRepository;
import com.smartit.platform.security.SecurityUtils;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    public AuditLogService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional
    public void record(String action, String entityType, String entityId, String details) {
        AuditLog log = new AuditLog();
        log.setId("aud-" + UUID.randomUUID().toString().substring(0, 12));
        log.setActorId(SecurityUtils.getCurrentUserId());
        log.setActorEmail(SecurityUtils.getCurrentUserEmail());
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setDetails(details);
        log.setCreatedAt(Instant.now());
        auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public PagedResponse<AuditLogResponse> list(String entityType, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));
        Page<AuditLog> result = (entityType != null && !entityType.isBlank())
            ? auditLogRepository.findByEntityTypeIgnoreCaseOrderByCreatedAtDesc(entityType, pageable)
            : auditLogRepository.findAllByOrderByCreatedAtDesc(pageable);

        return PagedResponse.from(result.map(a -> new AuditLogResponse(
            a.getId(),
            a.getActorId(),
            a.getActorEmail(),
            a.getAction(),
            a.getEntityType(),
            a.getEntityId(),
            a.getDetails(),
            a.getIpAddress(),
            a.getCreatedAt()
        )));
    }
}
