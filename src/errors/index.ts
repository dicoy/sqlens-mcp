export class DevDbError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = this.constructor.name;
  }
}

export class ConnectionNotFoundError extends DevDbError {
  constructor(name: string) {
    super(`No connection named "${name}" found. Check your DEVDB_CONNECTIONS config.`);
  }
}

export class ConnectionFailedError extends DevDbError {
  constructor(name: string, detail: string) {
    super(`Failed to connect to "${name}": ${detail}`);
  }
}

export class QueryError extends DevDbError {
  constructor(detail: string) {
    super(`Query error: ${detail}`);
  }
}

export class ReadOnlyViolationError extends DevDbError {
  constructor() {
    super("Only SELECT statements are allowed. Use a read-only connection for safety.");
  }
}

export class TableNotFoundError extends DevDbError {
  constructor(table: string) {
    super(`Table or view "${table}" not found.`);
  }
}

export class UnsupportedDialectError extends DevDbError {
  constructor(dialect: string) {
    super(`Unsupported dialect: "${dialect}". Supported: postgres, mysql, sqlite.`);
  }
}
