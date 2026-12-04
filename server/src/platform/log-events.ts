export enum LogEvent {
  BootFailed = 'boot.failed',
  Framework = 'framework',
  MigrationApplied = 'database.migration-applied',
  ServerListening = 'server.listening',
  UnexpectedError = 'server.unexpected-error',
  WebAppNotBuilt = 'web.not-built',
}
