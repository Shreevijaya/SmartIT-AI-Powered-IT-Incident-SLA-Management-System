package com.smartit.platform.controller;

import com.smartit.platform.dto.auth.AuthDtos.*;
import com.smartit.platform.dto.domain.DomainDtos.UserResponse;
import com.smartit.platform.security.SecurityUtils;
import com.smartit.platform.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "JWT login, registration, and authenticated profile endpoints")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate with corporate email and password")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new corporate service desk account")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/demo-session")
    @Operation(summary = "Issue a signed JWT for an enabled demo workspace role")
    public ResponseEntity<AuthResponse> demoSession(@Valid @RequestBody DemoLoginRequest request) {
        return ResponseEntity.ok(authService.demoLogin(request));
    }

    @GetMapping("/me")
    @Operation(summary = "Get the currently authenticated operator profile")
    public ResponseEntity<UserResponse> me() {
        return ResponseEntity.ok(authService.currentProfile(SecurityUtils.getCurrentUserEmail()));
    }
}
