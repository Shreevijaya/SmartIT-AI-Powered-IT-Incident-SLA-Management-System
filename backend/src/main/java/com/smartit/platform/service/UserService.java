package com.smartit.platform.service;

import com.smartit.platform.dto.common.PagedResponse;
import com.smartit.platform.dto.domain.DomainDtos.UserRequest;
import com.smartit.platform.dto.domain.DomainDtos.UserResponse;
import com.smartit.platform.entity.Department;
import com.smartit.platform.entity.User;
import com.smartit.platform.entity.enums.UserRole;
import com.smartit.platform.entity.enums.UserStatus;
import com.smartit.platform.exception.DuplicateResourceException;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.DepartmentRepository;
import com.smartit.platform.repository.UserRepository;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;

    public UserService(
        UserRepository userRepository,
        DepartmentRepository departmentRepository,
        PasswordEncoder passwordEncoder,
        AuditLogService auditLogService
    ) {
        this.userRepository = userRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public PagedResponse<UserResponse> list(
        String search,
        UserRole role,
        UserStatus status,
        int page,
        int size
    ) {
        PageRequest pageable = PageRequest.of(
            Math.max(0, page),
            Math.min(100, Math.max(1, size)),
            Sort.by(Sort.Direction.ASC, "name")
        );

        Specification<User> spec = (root, query, cb) -> {
            List<Predicate> preds = new ArrayList<>();
            if (role != null) preds.add(cb.equal(root.get("role"), role));
            if (status != null) preds.add(cb.equal(root.get("status"), status));
            if (search != null && !search.isBlank()) {
                String pat = "%" + search.trim().toLowerCase() + "%";
                preds.add(cb.or(
                    cb.like(cb.lower(root.get("name")), pat),
                    cb.like(cb.lower(root.get("email")), pat),
                    cb.like(cb.lower(root.get("title")), pat)
                ));
            }
            return cb.and(preds.toArray(new Predicate[0]));
        };

        Page<User> result = userRepository.findAll(spec, pageable);
        return PagedResponse.from(result.map(UserService::toResponse));
    }

    @Transactional
    public UserResponse create(UserRequest req) {
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateResourceException("A user with this email already exists.");
        }
        Department dept = resolveDepartment(req.departmentId());

        User u = new User();
        u.setId("usr-" + UUID.randomUUID().toString().substring(0, 8));
        u.setName(req.name().trim());
        u.setEmail(email);
        String rawPass = req.newPassword() != null && !req.newPassword().isBlank()
            ? req.newPassword()
            : UUID.randomUUID().toString();
        u.setPasswordHash(passwordEncoder.encode(rawPass));
        u.setRole(req.role());
        u.setTitle(req.title().trim());
        u.setDepartment(dept);
        u.setStatus(req.status());
        u.setPhone(req.phone() != null ? req.phone().trim() : "");
        u.setAvatarUrl(req.avatarUrl());
        u.setLastActiveAt(Instant.now());

        User saved = userRepository.save(u);
        auditLogService.record("USER_CREATED", "User", saved.getId(), saved.getEmail());
        return toResponse(saved);
    }

    @Transactional
    public UserResponse update(String id, UserRequest req) {
        User u = userRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("User not found: " + id));
        String email = req.email().trim().toLowerCase();
        userRepository.findByEmailIgnoreCase(email).ifPresent(existing -> {
            if (!existing.getId().equals(id)) {
                throw new DuplicateResourceException("Another user already uses this email.");
            }
        });

        u.setName(req.name().trim());
        u.setEmail(email);
        u.setRole(req.role());
        u.setTitle(req.title().trim());
        u.setDepartment(resolveDepartment(req.departmentId()));
        u.setStatus(req.status());
        if (req.phone() != null) u.setPhone(req.phone().trim());
        if (req.avatarUrl() != null) u.setAvatarUrl(req.avatarUrl());
        if (req.newPassword() != null && !req.newPassword().isBlank()) {
            u.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        }

        User saved = userRepository.save(u);
        auditLogService.record("USER_UPDATED", "User", saved.getId(), saved.getEmail());
        return toResponse(saved);
    }

    @Transactional
    public UserResponse toggleStatus(String id) {
        User u = userRepository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException("User not found: " + id));
        u.setStatus(u.getStatus() == UserStatus.Deactivated ? UserStatus.Active : UserStatus.Deactivated);
        User saved = userRepository.save(u);
        auditLogService.record("USER_STATUS_TOGGLED", "User", saved.getId(), saved.getStatus().name());
        return toResponse(saved);
    }

    private Department resolveDepartment(String departmentId) {
        if (departmentId == null || departmentId.isBlank()) return null;
        return departmentRepository.findById(departmentId)
            .orElseThrow(() -> new ResourceNotFoundException("Department not found: " + departmentId));
    }

    public static UserResponse toResponse(User u) {
        return new UserResponse(
            u.getId(),
            u.getName(),
            u.getEmail(),
            u.getRole(),
            u.getTitle(),
            u.getDepartment() != null ? u.getDepartment().getId() : null,
            u.getStatus(),
            u.getPhone(),
            u.getAvatarUrl(),
            u.getLastActiveAt()
        );
    }
}
