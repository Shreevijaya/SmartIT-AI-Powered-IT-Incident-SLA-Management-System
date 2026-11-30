 SmartIT – Enterprise IT Service Management Platform

SmartIT is a full-stack Enterprise IT Service Management (ITSM) platform designed to streamline IT operations, manage incidents, monitor Service Level Agreements (SLAs), organize knowledge resources, and provide AI-powered assistance for IT support teams.

The platform provides a centralized workspace for IT administrators, managers, engineers, analysts, and requesters to manage IT service operations efficiently.

Key Features

# 1. Interactive IT Operations Dashboard
- Centralized IT operations overview.
- Incident statistics and performance metrics.
- Visual charts and operational reports.
- Real-time workspace information.

# 2. Incident Management
- Create, update, and track IT incidents.
- Assign incidents to support engineers.
- Manage incident priorities and statuses.
- Add comments and maintain incident activity history.
- Support bulk incident updates.
- Track incident resolution progress.

#  3. SLA Management
- Configure Service Level Agreement policies.
- Define response and resolution targets.
- Monitor SLA performance.
- Track SLA warnings and potential breaches.
- Manage different SLA service tiers.

# 4. AI-Powered IT Assistant
- Gemini AI integration.
- AI-assisted incident classification.
- Incident priority recommendations.
- Generate incident summaries.
- Suggest troubleshooting steps.
- Generate resolution recommendations.
- Rule-based fallback assistance when AI is unavailable.

AI-generated suggestions require explicit agent approval before applying changes.

# 5. Knowledge Base Management
- Create and manage knowledge base articles.
- Organize technical support information.
- Track article views.
- Collect helpful and not-helpful feedback.
- Manage article publication status.

# 6. User and Department Management
- Manage application users.
- Organize departments.
- Assign user roles and permissions.
- Manage user account status.
- Implement role-based access control.

# 7. Notifications and Audit Logs
- Manage application notifications.
- Track notification read status.
- Maintain operational audit logs.
- Record important workspace activities.

# 8. Authentication and Security
- JWT-based authentication.
- Secure password hashing.
- Firebase Google Sign-In integration.
- Role-based access control (RBAC).
- Protected API endpoints.
- Server-side authentication verification.

#Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Build Tool | Vite |
| Backend Gateway | Node.js, Express.js |
| Enterprise Backend | Java 21, Spring Boot 3.4 |
| Database | PostgreSQL |
| ORM | Drizzle ORM, Spring Data JPA |
| Database Migration | Flyway |
| Authentication | JWT, Firebase Authentication |
| AI Integration | Google Gemini API |
| API Documentation | OpenAPI, Swagger UI |
| Testing | Node.js Test Runner, Spring Boot Test |
| Containerization | Docker, Docker Compose |

## 🏗️ Project Architecture

The project contains a React frontend, a Node.js API gateway, PostgreSQL data access, and an optional Java Spring Boot enterprise backend.

```text
SmartIT/
│
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── ui/
│   │   ├── incidents/
│   │   └── layout/
│   ├── context/
│   ├── pages/
│   ├── services/
│   ├── types/
│   ├── utils/
│   ├── db/
│   └── lib/
│
├── backend/
│   └── src/main/java/com/smartit/platform/
│       ├── config/
│       ├── controller/
│       ├── dto/
│       ├── entity/
│       ├── exception/
│       ├── repository/
│       ├── security/
│       └── service/
│
├── docs/
│   ├── API.md
│   ├── openapi.yaml
│   └── DEPLOYMENT.md
│
├── tests/
│   ├── unit/
│   └── integration/
│
├── server.ts
├── package.json
├── docker-compose.yml
└── README.md
```

## ⚙️ Installation and Setup

### Prerequisites

Install the following tools:

- Node.js and npm
- Java 21
- Maven
- PostgreSQL 16
- Git
- Visual Studio Code or IntelliJ IDEA

### Step 1: Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/SmartIT.git
cd SmartIT
```

### Step 2: Install Frontend Dependencies

```bash
npm install
```

### Step 3: Configure Environment Variables

Copy `.env.example` to `.env`.

Configure the required database, authentication, and AI environment variables according to the application configuration.

Important variables include:

```env
SQL_HOST=localhost
SQL_USER=your_database_user
SQL_PASSWORD=your_database_password
SQL_DB_NAME=smartit

JWT_SECRET=your_secure_secret_key
GEMINI_API_KEY=your_gemini_api_key
```

Do not commit your actual `.env` file or private API credentials.

### Step 4: Configure the Database

Create a PostgreSQL database and configure the connection details.

Apply the Drizzle schema:

```bash
npx drizzle-kit push
```

### Step 5: Start the Application

```bash
npm run dev
```

Open:

http://localhost:3000

### Optional: Run the Java Spring Boot Backend

Navigate to the backend directory:

```bash
cd backend
```

Configure the database and security environment variables, then run:

```bash
mvn spring-boot:run
```

The Spring Boot backend runs on:

http://localhost:8080

To connect the frontend gateway to the Java backend, configure:

```env
SPRING_BOOT_URL=http://localhost:8080
```

### API Documentation

When the Spring Boot backend is running:

- Swagger UI: http://localhost:8080/swagger-ui.html
- OpenAPI JSON: http://localhost:8080/v3/api-docs

## 🧪 Testing

Run unit tests:

```bash
npm run test:unit

Run integration tests:

```bash
npm run test:integration


Run the complete test suite:

```bash
npm test
```

Run TypeScript validation:

```bash
npm run lint
```

Build the frontend:

```bash
npm run build
```

## 📚 Additional Documentation

- [REST API Documentation](docs/API.md)
- [OpenAPI Specification](docs/openapi.yaml)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Spring Boot Backend Documentation](backend/README.md)

## 🎯 Project Objectives

- Simplify IT incident lifecycle management.
- Improve SLA monitoring and service reliability.
- Automate incident analysis using AI.
- Centralize IT knowledge and support information.
- Strengthen access control and operational accountability.
- Provide a scalable architecture for enterprise IT service management.

## 🔮 Future Enhancements

- Advanced predictive SLA breach analytics.
- Automated incident assignment.
- Advanced AI-driven root cause analysis.
- Real-time notification delivery.
- Extended reporting and analytics.
- Cloud deployment and monitoring.

## 👩‍💻 Author

**Shree Vijaya**

Computer Science and Engineering Student

Project: SmartIT – Enterprise IT Service Management Platform

## 📄 License

This project is available for educational and portfolio purposes. Add a formal license before granting broader reuse permissions.
