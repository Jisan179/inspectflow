import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { createDataSource } from "./data-source";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  readonly source = createDataSource();

  get manager() {
    return this.source.manager;
  }

  async onModuleInit() {
    await this.source.initialize();
  }

  async onModuleDestroy() {
    if (this.source.isInitialized) await this.source.destroy();
  }
}
