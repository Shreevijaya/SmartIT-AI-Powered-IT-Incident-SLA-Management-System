package com.smartit.platform.dto.auth;

import com.smartit.platform.dto.domain.DomainDtos.UserResponse;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {}

    public record LoginRequest(
        @NotBlank(message = "Corporate email is required")
        @Email(message = "Valid email format required")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 6, message = "Password must be at least 6 characters")
        String password
    ) {}

    public record RegisterRequest(
        @NotBlank(message = "Full name is required")
        @Size(min = 2, max = 120)
        String name,

        @NotBlank(message = "Corporate email is required")
        @Email(message = "Valid email format required")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 128, message = "Password must be 8 to 128 characters")
        String password,

        @Size(max = 160)
        String title,

        String departmentId
    ) {}

    public record DemoLoginRequest(
        @NotBlank(message = "User ID is required")
        String userId
    ) {}

    public record AuthResponse(
        String token,
        String tokenType,
        UserResponse user
    ) {}
}
