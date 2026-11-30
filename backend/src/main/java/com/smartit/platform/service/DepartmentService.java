package com.smartit.platform.service;

import com.smartit.platform.dto.domain.DomainDtos.DepartmentRequest;
import com.smartit.platform.dto.domain.DomainDtos.DepartmentResponse;
import com.smartit.platform.entity.Department;
import com.smartit.platform.exception.BusinessValidationException;
import com.smartit.platform.exception.DuplicateResourceException;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.DepartmentRepository;
import com.smartit.platform.repository.IncidentRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final IncidentRepository incidentRepository;
    private final AuditLogService auditLogService;

    public DepartmentService(
        DepartmentRepository departmentRepository,
        IncidentRepository incidentRepository,
        AuditLogService auditLogService
    ) {
        this.departmentRepository = departmentRepository;
        this.incidentRepository = incidentRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public List<DepartmentResponse> listAll() {
        return departmentRepository.findAll().stream().map(DepartmentService::toResponse).toList();
    }

    @Transactional
    public DepartmentResponse create(DepartmentRequest req) {
        if (departmentRepository.existsByNameIgnoreCase(req.name().trim())) {
            throw new DuplicateResourceException("Department name already exists.");
        }
        if (departmentRepository.existsByCodeIgnoreCase(req.code().trim())) {
            throw new DuplicateResourceException("Department code already exists.");
        }
        Department d = new Department();
        d.setId("dept-" + UUID.randomUUID().toString().substring(0, 8));
        apply(d, req);
        Department saved = departmentRepository.save(d);
        auditLogService.record("DEPARTMENT_CREATED", "Department", saved.getId(), saved.getName());
        return toResponse(saved);
    }

    @Transactional
    public DepartmentResponse update(String id, DepartmentRequest req) {
        Department d = departmentRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + id));
        apply(d, req);
        Department saved = departmentRepository.save(d);
        auditLogService.record("DEPARTMENT_UPDATED", "Department", saved.getId(), saved.getName());
        return toResponse(saved);
    }

    @Transactional
    public void delete(String id) {
        if (!departmentRepository.existsById(id)) {
            throw new ResourceNotFoundException("Department not found: " + id);
        }
        if (departmentRepository.count() <= 1) {
            throw new BusinessValidationException("At least one support department must remain active.");
        }
        long linked = incidentRepository.countByDepartmentIdAndStatusNotIn(id, List.of());
        if (linked > 0) {
            throw new BusinessValidationException("Reassign existing incidents before deleting this department.");
        }
        departmentRepository.deleteById(id);
        auditLogService.record("DEPARTMENT_DELETED", "Department", id, "Removed support department");
    }

    private void apply(Department d, DepartmentRequest req) {
        d.setName(req.name().trim());
        d.setCode(req.code().trim().toUpperCase());
        d.setLeadId(req.leadId());
        d.setEmailAlias(req.emailAlias().trim());
        d.setSlaTier(req.slaTier());
        d.setCostCenter(req.costCenter().trim());
        d.setDescription(req.description() != null ? req.description().trim() : "");
    }

    public static DepartmentResponse toResponse(Department d) {
        return new DepartmentResponse(
            d.getId(),
            d.getName(),
            d.getCode(),
            d.getLeadId(),
            d.getEmailAlias(),
            d.getSlaTier(),
            d.getCostCenter(),
            d.getDescription()
        );
    }
}
