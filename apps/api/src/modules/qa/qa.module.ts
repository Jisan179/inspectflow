import { Module } from "@nestjs/common";
import { TicketsModule } from "@/modules/tickets/tickets.module";
import { QaController } from "./qa.controller";
import { QaService } from "./qa.service";
import { QaCatalogService } from "./catalog.service";

@Module({
  imports: [TicketsModule],
  controllers: [QaController],
  providers: [QaService, QaCatalogService],
})
export class QaModule {}
