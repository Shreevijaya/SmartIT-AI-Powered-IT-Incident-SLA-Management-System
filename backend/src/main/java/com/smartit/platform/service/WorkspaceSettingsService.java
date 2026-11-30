package com.smartit.platform.service;

import com.smartit.platform.dto.domain.DomainDtos.WorkspaceSettingsRequest;
import com.smartit.platform.dto.domain.DomainDtos.WorkspaceSettingsResponse;
import com.smartit.platform.entity.WorkspaceSettings;
import com.smartit.platform.entity.enums.IncidentPriority;
import com.smartit.platform.repository.WorkspaceSettingsRepository;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkspaceSettingsService {

    private final WorkspaceSettingsRepository settingsRepository;
    private final AuditLogService auditLogService;

    public WorkspaceSettingsService(
        WorkspaceSettingsRepository settingsRepository,
        AuditLogService auditLogService
    ) {
        this.settingsRepository = settingsRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional
    public WorkspaceSettingsResponse getSettings() {
        WorkspaceSettings s = settingsRepository.findById("default").orElseGet(this::createDefaults);
        return toResponse(s);
    }

    @Transactional
    public WorkspaceSettingsResponse updateSettings(WorkspaceSettingsRequest req) {
        WorkspaceSettings s = settingsRepository.findById("default").orElseGet(this::createDefaults);
        s.setOrgName(req.orgName().trim());
        s.setSupportEmail(req.supportEmail().trim());
        s.setTimezone(req.timezone().trim());
        s.setDefaultPriority(req.defaultPriority());
        s.setAutoAssignCritical(req.autoAssignCritical());
        s.setSlaWarningThresholdPct(req.slaWarningThresholdPct());
        s.setDigestFrequency(req.digestFrequency().trim());
        s.setTheme(req.theme().trim());
        s.setCompactTables(req.compactTables());
        s.setUpdatedAt(Instant.now());

        WorkspaceSettings saved = settingsRepository.save(s);
        auditLogService.record("SETTINGS_UPDATED", "WorkspaceSettings", "default", saved.getOrgName());
        return toResponse(saved);
    }

    private WorkspaceSettings createDefaults() {
        WorkspaceSettings s = new WorkspaceSettings();
        s.setId("default");
        s.setOrgName("SmartIT Global Operations");
        s.setSupportEmail("servicedesk@smartit.corp");
        s.setTimezone("America/Los_Angeles (PST)");
        s.setDefaultPriority(IncidentPriority.P3);
        s.setAutoAssignCritical(true);
        s.setSlaWarningThresholdPct(75);
        s.setDigestFrequency("Realtime");
        s.setTheme("light");
        s.setCompactTables(false);
        return settingsRepository.save(s);
    }

    private static WorkspaceSettingsResponse toResponse(WorkspaceSettings s) {
        return new WorkspaceSettingsResponse(
            s.getOrgName(),
            s.getSupportEmail(),
            s.getTimezone(),
            s.getDefaultPriority(),
            s.isAutoAssignCritical(),
            s.getSlaWarningThresholdPct(),
            s.getDigestFrequency(),
            s.getTheme(),
            s.isCompactTables()
        );
    }
}
