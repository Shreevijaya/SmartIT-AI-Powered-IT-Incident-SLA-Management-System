package com.smartit.platform.service;

import com.smartit.platform.dto.auth.AuthDtos.AuthResponse;
import com.smartit.platform.dto.auth.AuthDtos.DemoLoginRequest;
import com.smartit.platform.dto.auth.AuthDtos.LoginRequest;
import com.smartit.platform.dto.auth.AuthDtos.RegisterRequest;
import com.smartit.platform.dto.domain.DomainDtos.UserResponse;
import com.smartit.platform.entity.Department;
import com.smartit.platform.entity.User;
import com.smartit.platform.entity.enums.UserRole;
import com.smartit.platform.entity.enums.UserStatus;
import com.smartit.platform.exception.BusinessValidationException;
import com.smartit.platform.exception.DuplicateResourceException;
import com.smartit.platform.exception.ResourceNotFoundException;
import com.smartit.platform.repository.DepartmentRepository;
import com.smartit.platform.repository.UserRepository;
import com.smartit.platform.security.JwtTokenProvider;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final AuditLogService auditLogService;
    private final boolean allowDemoLogin;

    public AuthService(
        UserRepository userRepository,
        DepartmentRepository departmentRepository,
        PasswordEncoder passwordEncoder,
        JwtTokenProvider jwtTokenProvider,
        AuditLogService auditLogService,
        @Value("${smartit.security.allow-demo-login:true}") boolean allowDemoLogin
    ) {
        this.userRepository = userRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.auditLogService = auditLogService;
        this.allowDemoLogin = allowDemoLogin;
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
            .orElseThrow(() -> new BadCredentialsException("Invalid email or password."));

        if (user.getStatus() == UserStatus.Deactivated) {
            throw new BadCredentialsException("This account is deactivated. Contact your administrator.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid email or password.");
        }

        user.setLastActiveAt(Instant.now());
        userRepository.save(user);

        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getRole().name());
        auditLogService.record("USER_LOGIN", "User", user.getId(), "Signed in via password");
        return new AuthResponse(token, "Bearer", UserService.toResponse(user));
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateResourceException("An account with this corporate email already exists.");
        }

        Department dept = null;
        if (request.departmentId() != null && !request.departmentId().isBlank()) {
            dept = departmentRepository.findById(request.departmentId()).orElse(null);
        }
        if (dept == null) {
            dept = departmentRepository.findAll().stream().findFirst().orElse(null);
        }

        User user = new User();
        user.setId("usr-" + UUID.randomUUID().toString().substring(0, 8));
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(UserRole.Analyst);
        user.setTitle(request.title() != null && !request.title().isBlank() ? request.title().trim() : "Service Desk Analyst");
        user.setDepartment(dept);
        user.setStatus(UserStatus.Active);
        user.setLastActiveAt(Instant.now());
        userRepository.save(user);

        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getRole().name());
        auditLogService.record("USER_REGISTERED", "User", user.getId(), "Self-registered corporate account");
        return new AuthResponse(token, "Bearer", UserService.toResponse(user));
    }

    @Transactional
    public AuthResponse demoLogin(DemoLoginRequest request) {
        if (!allowDemoLogin) {
            throw new BusinessValidationException("Demo role sign-in is disabled in this environment.");
        }
        User user = userRepository.findById(request.userId())
            .orElseThrow(() -> new ResourceNotFoundException("User not found: " + request.userId()));

        if (user.getStatus() == UserStatus.Deactivated) {
            throw new BusinessValidationException("Cannot sign in to a deactivated account.");
        }

        user.setLastActiveAt(Instant.now());
        userRepository.save(user);

        String token = jwtTokenProvider.generateToken(user.getId(), user.getEmail(), user.getRole().name());
        auditLogService.record("DEMO_LOGIN", "User", user.getId(), "Signed in via role-switch session");
        return new AuthResponse(token, "Bearer", UserService.toResponse(user));
    }

    @Transactional(readOnly = true)
    public UserResponse currentProfile(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
            .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));
        return UserService.toResponse(user);
    }
}
