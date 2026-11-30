package com.smartit.platform.service;

import com.smartit.platform.dto.domain.DomainDtos.SlaPolicyRequest;
import com.smartit.platform.dto.domain.DomainDtos.SlaPolicyResponse;
import com.smartit.platform.entity.SlaPolicy;
import com.smartit.platform.exception.BusinessValidationException;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.SlaPolicyRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SlaPolicyService {

    private final SlaPolicyRepository slaPolicyRepository;
    private final AuditLogService auditLogService;

    public SlaPolicyService(SlaPolicyRepository slaPolicyRepository, AuditLogService auditLogService) {
        this.slaPolicyRepository = slaPolicyRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public List<SlaPolicyResponse> listAll() {
        return slaPolicyRepository.findAll().stream().map(SlaPolicyService::toResponse).toList();
    }

    @Transactional
    public SlaPolicyResponse create(SlaPolicyRequest req) {
        if (req.resolutionTargetMins() <= req.responseTargetMins()) {
            throw new BusinessValidationException("Resolution target must exceed first response target.");
        }
        SlaPolicy policy = new SlaPolicy();
        policy.setId("sla-" + UUID.randomUUID().toString().substring(0, 8));
        applyFields(policy, req);
        policy.setActive(req.active() != null ? req.active() : true);
        SlaPolicy saved = slaPolicyRepository.save(policy);
        auditLogService.record("SLA_CREATED", "SlaPolicy", saved.getId(), saved.getName());
        return toResponse(saved);
    }

    @Transactional
    public SlaPolicyResponse update(String id, SlaPolicyRequest req) {
        if (req.resolutionTargetMins() <= req.responseTargetMins()) {
            throw new BusinessValidationException("Resolution target must exceed first response target.");
        }
        SlaPolicy policy = slaPolicyRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("SLA policy not found: " + id));
        applyFields(policy, req);
        if (req.active() != null) policy.setActive(req.active());
        SlaPolicy saved = slaPolicyRepository.save(policy);
        auditLogService.record("SLA_UPDATED", "SlaPolicy", saved.getId(), saved.getName());
        return toResponse(saved);
    }

    @Transactional
    public SlaPolicyResponse toggle(String id) {
        SlaPolicy policy = slaPolicyRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("SLA policy not found: " + id));
        policy.setActive(!policy.isActive());
        SlaPolicy saved = slaPolicyRepository.save(policy);
        auditLogService.record("SLA_TOGGLED", "SlaPolicy", saved.getId(), "active=" + saved.isActive());
        return toResponse(saved);
    }

    @Transactional
    public void delete(String id) {
        if (!slaPolicyRepository.existsById(id)) {
            throw new ResourceNotFoundException("SLA policy not found: " + id);
        }
        slaPolicyRepository.deleteById(id);
        auditLogService.record("SLA_DELETED", "SlaPolicy", id, "Removed SLA policy");
    }

    private void applyFields(SlaPolicy p, SlaPolicyRequest req) {
        p.setName(req.name().trim());
        p.setPriority(req.priority());
        p.setResponseTargetMins(req.responseTargetMins());
        p.setResolutionTargetMins(req.resolutionTargetMins());
        p.setBusinessHoursOnly(req.businessHoursOnly());
        p.setEscalationThresholdPct(req.escalationThresholdPct());
        p.setEscalateToRole(req.escalateToRole());
        p.setDescription(req.description() != null ? req.description().trim() : "");
    }

    public static SlaPolicyResponse toResponse(SlaPolicy p) {
        return new SlaPolicyResponse(
            p.getId(),
            p.getName(),
            p.getPriority(),
            p.getResponseTargetMins(),
            p.getResolutionTargetMins(),
            p.isBusinessHoursOnly(),
            p.getEscalationThresholdPct(),
            p.getEscalateToRole(),
            p.isActive(),
            p.getDescription()
        );
    }
}
