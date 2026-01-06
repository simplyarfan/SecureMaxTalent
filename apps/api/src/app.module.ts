import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { JobsModule } from "./jobs/jobs.module";
import { CandidatesModule } from "./candidates/candidates.module";
import { ApplicationsModule } from "./applications/applications.module";
import { AdminModule } from "./admin/admin.module";
import { PrismaModule } from "./prisma/prisma.module";
import { LoggerModule } from "./common/logger";
import { HealthController } from "./health.controller";
import { CustomThrottlerGuard } from "./common/guards/custom-throttler.guard";

/**
 * Application Module
 *
 * Enterprise-grade NestJS module configuration with:
 * - Global configuration management
 * - Structured logging with Pino
 * - Rate limiting protection (100 req/min default)
 * - Modular architecture
 * - Database integration
 *
 * Rate Limiting Strategy:
 * - Default: 100 requests per minute per user
 * - Auth endpoints: 5 requests per 15 minutes per IP
 * - Heavy operations: 10 requests per minute per user
 * - Uses IP-based limiting for unauthenticated routes
 * - Uses user-based limiting for authenticated routes
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env"],
    }),
    // Global rate limiting configuration
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000, // 60 seconds (1 minute)
        limit: 100, // 100 requests per minute
      },
    ]),
    LoggerModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    JobsModule,
    CandidatesModule,
    ApplicationsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Global rate limiting guard with custom IP/user-based tracking
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
  ],
})
export class AppModule {}
