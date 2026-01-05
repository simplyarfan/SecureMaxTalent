/**
 * Logger Module
 *
 * Configures structured logging for the NestJS application
 * - Provides PinoLoggerService globally
 * - Sets up HTTP request logging middleware
 * - Configures different log levels for dev vs production
 */

import { Global, Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { PinoLoggerService } from './logger.service';
import { ConditionalHttpLoggerMiddleware } from './http-logger.middleware';

@Global()
@Module({
  providers: [PinoLoggerService],
  exports: [PinoLoggerService],
})
export class LoggerModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Apply HTTP logging middleware to all routes
    consumer.apply(ConditionalHttpLoggerMiddleware).forRoutes('*');
  }
}
