import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { GlobalExceptionFilter } from "./common/filters";
import { PinoLoggerService, createLogger } from "./common/logger";

/**
 * Application Bootstrap
 *
 * Initializes the NestJS application with enterprise-grade configuration:
 * - Structured logging with Pino
 * - Security headers (Helmet)
 * - CORS configuration
 * - Global validation pipe
 * - Global exception filter
 * - HTTP request/response logging
 */
async function bootstrap() {
  // Create logger for bootstrap
  const logger = createLogger("Bootstrap");

  try {
    // Create app with Pino logger
    const app = await NestFactory.create(AppModule, {
      bufferLogs: true,
    });

    // Use Pino logger globally
    const pinoLogger = app.get(PinoLoggerService);
    pinoLogger.setContext("NestApplication");
    app.useLogger(pinoLogger);

    // Security headers
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https:"],
            scriptSrc: ["'self'"],
          },
        },
        hsts: {
          maxAge: 31536000, // 1 year
          includeSubDomains: true,
          preload: true,
        },
        frameguard: { action: "deny" },
        noSniff: true,
        xssFilter: true,
      })
    );

    // CORS configuration
    const allowedOrigins = [
      "http://localhost:3000",
      "http://localhost:3001",
      process.env.WEB_URL,
      process.env.CAREERS_URL,
    ].filter(Boolean) as string[];

    app.enableCors({
      origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, etc.)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        logger.warn(`CORS blocked request from origin`, { origin });
        callback(new Error("Not allowed by CORS"));
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "X-Request-Id",
      ],
      exposedHeaders: ["X-Request-Id", "X-RateLimit-Remaining"],
      maxAge: 86400, // 24 hours
    });

    // Global validation pipe with enterprise settings
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true, // Strip properties not in DTO
        forbidNonWhitelisted: true, // Throw error for unknown properties
        transform: true, // Transform payloads to DTO instances
        transformOptions: {
          enableImplicitConversion: true,
        },
        disableErrorMessages: process.env.NODE_ENV === "production",
        validationError: {
          target: false, // Don't expose target object
          value: false, // Don't expose value that failed
        },
      })
    );

    // Global exception filter
    app.useGlobalFilters(new GlobalExceptionFilter());

    // Global prefix for all routes
    app.setGlobalPrefix("api/v1");

    // Swagger API Documentation (disabled in production for security)
    if (process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true") {
      const swaggerConfig = new DocumentBuilder()
        .setTitle("SecureMax Talent API")
        .setDescription(`
## SecureMax Talent ATS API

Enterprise-grade Applicant Tracking System API with:

- **Authentication**: JWT-based authentication with role-based access control
- **Jobs**: Create, manage, and publish job postings
- **Candidates**: Manage candidate profiles and resumes
- **Applications**: Track application status through hiring pipeline
- **Company Isolation**: Multi-tenant architecture with data isolation

### Authentication

All endpoints (except /health) require a valid JWT token in the Authorization header:

\`\`\`
Authorization: Bearer <your-jwt-token>
\`\`\`

### Rate Limiting

API requests are rate-limited to prevent abuse:
- General endpoints: 100 requests per minute
- Authentication endpoints: 5 requests per minute

### Error Responses

All errors follow a consistent format:
\`\`\`json
{
  "success": false,
  "error": "Error message",
  "code": "ERROR_CODE"
}
\`\`\`
        `)
        .setVersion("1.0")
        .addBearerAuth(
          {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
            description: "Enter your JWT token",
          },
          "JWT-auth"
        )
        .addTag("Health", "Health check endpoints")
        .addTag("Auth", "Authentication and authorization")
        .addTag("Jobs", "Job posting management")
        .addTag("Candidates", "Candidate profile management")
        .addTag("Applications", "Application tracking and management")
        .addTag("Users", "User management (admin only)")
        .setContact(
          "SecureMax Talent Support",
          "https://securemaxtalent.com",
          "support@securemaxtalent.com"
        )
        .setLicense("Proprietary", "https://securemaxtalent.com/license")
        .addServer(`http://localhost:${process.env.PORT || 8001}`, "Local Development")
        .build();

      const document = SwaggerModule.createDocument(app, swaggerConfig);
      SwaggerModule.setup("api/docs", app, document, {
        swaggerOptions: {
          persistAuthorization: true,
          docExpansion: "none",
          filter: true,
          showRequestDuration: true,
        },
        customSiteTitle: "SecureMax Talent API Docs",
      });
    }

    // Graceful shutdown
    app.enableShutdownHooks();

    const port = process.env.PORT || 8001;
    await app.listen(port);

    logger.info(`===========================================`);
    logger.info(`SecureMax Talent API`);
    logger.info(`===========================================`);
    logger.info(`Application started successfully`, {
      environment: process.env.NODE_ENV || "development",
      port,
      apiUrl: `http://localhost:${port}/api/v1`,
      healthUrl: `http://localhost:${port}/api/v1/health`,
      swaggerEnabled: process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true",
      ...(process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true"
        ? { swaggerUrl: `http://localhost:${port}/api/docs` }
        : {}),
    });
    logger.info(`===========================================`);
  } catch (error) {
    logger.error("Failed to start application", error as Error);
    process.exit(1);
  }
}

bootstrap();
