import { Body, Controller, Get, Put } from '@nestjs/common';
import { Reads, Writes } from '../../platform/route-access.js';
import { PreferencesResponse, SavePreferencesBody } from '../models/http.js';
import { PreferencesService } from '../service.js';

@Controller('preferences')
export class PreferencesController {
  readonly #preferences: PreferencesService;

  constructor(preferences: PreferencesService) {
    this.#preferences = preferences;
  }

  @Get()
  @Reads()
  async read(): Promise<PreferencesResponse> {
    return new PreferencesResponse(await this.#preferences.read());
  }

  @Put()
  @Writes()
  async write(@Body() body: SavePreferencesBody): Promise<PreferencesResponse> {
    return new PreferencesResponse(await this.#preferences.write(body));
  }
}
