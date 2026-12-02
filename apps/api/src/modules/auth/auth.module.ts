import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { TokenCleanupService } from "./token-cleanup.service";

@Module({
  controllers: [AuthController],
  providers: [AuthService, TokenCleanupService],
  exports: [AuthService],
})
export class AuthModule {}
