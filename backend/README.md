# SmartIT Enterprise Backend (Java 21 + Spring Boot 3.4)

Layered Spring Boot REST API backing the SmartIT frontend with PostgreSQL, Flyway migrations, Spring Data JPA, Spring Security + stateless JWT, Jakarta Bean Validation, global exception handling, audit logging, and OpenAPI 3 documentation.

## Architecture

- `config/` — `SecurityConfig`, `CorsConfig`, `OpenApiConfig`
- `security/` — `JwtTokenProvider`, `JwtAuthenticationFilter`, `CustomUserDetailsService`, `UserPrincipal`, `SecurityUtils`
- `entity/` — JPA entities (`Incident`, `IncidentComment`, `IncidentActivity`, `SlaPolicy`, `KbArticle`, `User`, `Department`, `Notification`, `WorkspaceSettings`, `AuditLog`) + `IncidentStatusConverter`
- `repository/` — Spring Data JPA + `JpaSpecificationExecutor` repositories
- `dto/` — Java 21 `record` DTOs with Jakarta validation constraints (`PagedResponse`, `AuthDtos`, `IncidentDtos`, `DomainDtos`, `AiDtos`)
- `service/` — Transactional business services (`AuthService`, `IncidentService`, `SlaPolicyService`, `KbArticleService`, `UserService`, `DepartmentService`, `NotificationService`, `WorkspaceSettingsService`, `AuditLogService`, `GeminiAiService`)
- `controller/` — `/api/v1/*` REST controllers with `@PreAuthorize` RBAC and OpenAPI annotations
- `exception/` — `GlobalExceptionHandler` (`@RestControllerAdvice`)

## Running Locally with PostgreSQL

```bash
cd backend
export DB_PASSWORD="your_postgres_password"
export JWT_SECRET="replace-with-a-32-character-minimum-secret"
export GEMINI_API_KEY="your-gemini-api-key"
docker compose up --build
```

Or with Maven & a local PostgreSQL 16 instance:

```bash
export DB_URL="jdbc:postgresql://localhost:5432/smartit"
export DB_USERNAME="smartit_app"
export DB_PASSWORD="your_postgres_password"
export JWT_SECRET="replace-with-a-32-character-minimum-secret"
mvn spring-boot:run
```

## Connecting the React Frontend

Set `SPRING_BOOT_URL=http://localhost:8080` in the root environment before running `npm run dev`. The frontend communicates with `/api/v1/*` using `Authorization: Bearer <jwt>` tokens, and the Node gateway forwards `/api/v1/*` directly to Spring Boot when `SPRING_BOOT_URL` is set.

## API Documentation

- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`
