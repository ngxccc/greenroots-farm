import { Module } from "@nestjs/common";
import { MediaModule } from "@/modules/media/media.module";
import { ComplaintsController } from "./complaints.controller";
import { ComplaintsStaffController } from "./complaints-staff.controller";
import { ComplaintsService } from "./complaints.service";

@Module({
  imports: [MediaModule],
  controllers: [ComplaintsController, ComplaintsStaffController],
  providers: [ComplaintsService],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
