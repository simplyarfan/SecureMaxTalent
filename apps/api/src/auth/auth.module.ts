import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { JwtStrategy } from "./jwt.strategy";
import { UsersModule } from "../users/users.module";

/**
 * Authentication Module
 *
 * Provides JWT-based authentication with secure configuration.
 * SECURITY: JWT_SECRET must be set in environment - no fallback allowed.
 */
@Module({
  imports: [
    UsersModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>("JWT_SECRET");
        if (!secret) {
          throw new Error(
            "FATAL: JWT_SECRET environment variable is required. " +
            "Please set a secure random string of at least 32 characters."
          );
        }
        if (secret.length < 32) {
          throw new Error(
            "FATAL: JWT_SECRET must be at least 32 characters long for security."
          );
        }
        return {
          secret,
          signOptions: {
            expiresIn: "15m",
            algorithm: "HS256",
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  providers: [AuthService, JwtStrategy],
  controllers: [AuthController],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
