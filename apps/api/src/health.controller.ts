import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  check() {
    return {
      success: true,
      data: {
        status: "healthy",
        timestamp: new Date().toISOString(),
        service: "APEX TALENT API",
        version: "1.0.0",
      },
    };
  }
}
