import { Global, Module } from '@nestjs/common';
import { clockToken } from '../../ports/clock.js';
import { SystemClock } from './clock.js';

@Global()
@Module({
  providers: [{ provide: clockToken, useValue: new SystemClock() }],
  exports: [clockToken],
})
export class SystemClockModule {}
