import { Module } from '@nestjs/common';
import { PreferencesController } from './controllers/preferences.controller.js';
import { PreferencesRepository } from './repository.js';
import { PreferencesService } from './service.js';

@Module({
  controllers: [PreferencesController],
  providers: [PreferencesRepository, PreferencesService],
  exports: [PreferencesService],
})
export class PreferencesModule {}
