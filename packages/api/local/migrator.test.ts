import {
  type MigrationEntry,
  Migrator,
  type MigratorClient,
} from "@packages/api/local/migrator";

const migration = (
  versionNumber: number,
  tag: string,
  sqlContent: string
): MigrationEntry => ({
  idx: versionNumber,
  tag,
  versionNumber,
  sqlContent,
  statements: sqlContent.split(";").filter(Boolean),
});

const createTransactionalClient = () => {
  const committedQueries: string[] = [];
  let pendingQueries: string[] = [];
  let failOnQuery: string | null = null;
  let reportedVersion: number | null = null;
  let persistedVersion = 0;

  const client: MigratorClient = {
    transaction: async operation => {
      pendingQueries = [];
      let pendingVersion = persistedVersion;
      const transaction = {
        run: async (query: string) => {
          if (query === failOnQuery) throw new Error("migration failed");
          pendingQueries.push(query);
          const versionAssignment = query.match(
            /^PRAGMA user_version = (\d+)$/
          );
          if (versionAssignment) {
            pendingVersion = Number(versionAssignment[1]);
            return [];
          }
          if (query === "PRAGMA user_version") {
            return [{ user_version: reportedVersion ?? pendingVersion }];
          }
        },
      };

      try {
        const result = await operation(transaction);
        committedQueries.push(...pendingQueries);
        persistedVersion = pendingVersion;
        return result;
      } catch (error) {
        pendingQueries = [];
        throw error;
      }
    },
  };

  return {
    client,
    committedQueries,
    failOnQuery: (query: string | null) => {
      failOnQuery = query;
    },
    reportVersion: (version: number | null) => {
      reportedVersion = version;
    },
    startVersion: (version: number) => {
      persistedVersion = version;
    },
  };
};

describe("Migrator", () => {
  it("rolls back one version and its schema changes atomically", async () => {
    const database = createTransactionalClient();
    database.startVersion(3);
    const latest = migration(
      2,
      "0002_routine_execution",
      "ALTER TABLE Routine ADD timeout;"
    );
    latest.downStatements = ["ALTER TABLE Routine DROP COLUMN timeout"];
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE Routine;"),
      migration(1, "0001_next", "ALTER TABLE Routine ADD title;"),
      latest,
    ]);

    await expect(migrator.down(3)).resolves.toEqual({
      appliedTags: ["0002_routine_execution"],
      finalVersion: 2,
    });
    expect(database.committedQueries).toEqual([
      "PRAGMA user_version",
      "ALTER TABLE Routine DROP COLUMN timeout",
      "PRAGMA user_version = 2",
      "PRAGMA user_version",
    ]);
  });

  it("does not roll back a schema at an unexpected version", async () => {
    const database = createTransactionalClient();
    database.startVersion(2);
    const latest = migration(
      2,
      "0002_routine_execution",
      "ALTER TABLE Routine ADD timeout;"
    );
    latest.downStatements = ["ALTER TABLE Routine DROP COLUMN timeout"];
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE Routine;"),
      migration(1, "0001_next", "ALTER TABLE Routine ADD title;"),
      latest,
    ]);

    await expect(migrator.down(3)).rejects.toThrow(
      "local database version 2 does not match expected version 3"
    );
    expect(database.committedQueries).toEqual([]);
  });

  it("commits each migration and its version flag together", async () => {
    const database = createTransactionalClient();
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
      migration(1, "0001_next", "ALTER TABLE initial ADD COLUMN name;"),
    ]);

    await expect(
      migrator.ensure({ currentVersion: 0, targetVersion: 2 })
    ).resolves.toEqual({
      appliedTags: ["0000_initial", "0001_next"],
      finalVersion: 2,
    });

    expect(database.committedQueries).toEqual([
      "CREATE TABLE initial",
      "PRAGMA user_version = 1",
      "PRAGMA user_version",
      "ALTER TABLE initial ADD COLUMN name",
      "PRAGMA user_version = 2",
      "PRAGMA user_version",
    ]);
  });

  it("does not commit the failed migration or its version flag", async () => {
    const database = createTransactionalClient();
    database.failOnQuery("ALTER TABLE initial ADD COLUMN name");
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
      migration(1, "0001_next", "ALTER TABLE initial ADD COLUMN name;"),
    ]);

    await expect(
      migrator.ensure({ currentVersion: 0, targetVersion: 2 })
    ).rejects.toThrow("migration failed");

    expect(database.committedQueries).toEqual([
      "CREATE TABLE initial",
      "PRAGMA user_version = 1",
      "PRAGMA user_version",
    ]);
  });

  it("can retry a failed migration from the unchanged version", async () => {
    const database = createTransactionalClient();
    database.failOnQuery("ALTER TABLE initial ADD COLUMN name");
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
      migration(1, "0001_next", "ALTER TABLE initial ADD COLUMN name;"),
    ]);

    await expect(
      migrator.ensure({ currentVersion: 0, targetVersion: 2 })
    ).rejects.toThrow("migration failed");

    database.failOnQuery(null);
    await expect(
      migrator.ensure({ currentVersion: 1, targetVersion: 2 })
    ).resolves.toEqual({
      appliedTags: ["0001_next"],
      finalVersion: 2,
    });
    expect(database.committedQueries).toEqual([
      "CREATE TABLE initial",
      "PRAGMA user_version = 1",
      "PRAGMA user_version",
      "ALTER TABLE initial ADD COLUMN name",
      "PRAGMA user_version = 2",
      "PRAGMA user_version",
    ]);
  });

  it("bootstraps a fresh database directly to the current version", async () => {
    const database = createTransactionalClient();
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
      migration(1, "0001_next", "ALTER TABLE initial ADD COLUMN name;"),
    ]);

    await expect(
      migrator.bootstrapCurrentSchema(
        "CREATE TABLE initial; CREATE TABLE current;",
        2
      )
    ).resolves.toEqual({
      appliedTags: ["bootstrap-current"],
      finalVersion: 2,
    });

    expect(database.committedQueries).toEqual([
      "CREATE TABLE initial",
      "CREATE TABLE current",
      "PRAGMA user_version = 2",
      "PRAGMA user_version",
    ]);
  });

  it("rolls back when the version flag does not persist", async () => {
    const database = createTransactionalClient();
    database.reportVersion(0);
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
    ]);

    await expect(
      migrator.bootstrapCurrentSchema("CREATE TABLE initial;", 1)
    ).rejects.toThrow("local database migration stopped at version 0");
    expect(database.committedQueries).toEqual([]);
  });

  it("splits bootstrap SQL without splitting semicolons inside quoted values", () => {
    expect(
      Migrator.splitSqlStatements(
        "CREATE TABLE example (value TEXT DEFAULT 'a;b'); CREATE INDEX example_idx ON example(value);"
      )
    ).toEqual([
      "CREATE TABLE example (value TEXT DEFAULT 'a;b')",
      "CREATE INDEX example_idx ON example(value)",
    ]);
  });

  it("rejects a database version newer than the migration target", async () => {
    const database = createTransactionalClient();
    const migrator = new Migrator(database.client, [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
    ]);

    await expect(
      migrator.ensure({ currentVersion: 2, targetVersion: 1 })
    ).rejects.toThrow("newer than target version");
    expect(database.committedQueries).toEqual([]);
  });

  it("stops at the cap and continues in order when the cap is raised", async () => {
    const database = createTransactionalClient();
    const migrations = [
      migration(0, "0000_initial", "CREATE TABLE initial;"),
      migration(1, "0001_next", "ALTER TABLE initial ADD COLUMN name;"),
      migration(2, "0002_later", "ALTER TABLE initial ADD COLUMN note;"),
    ];
    const migrator = new Migrator(database.client, migrations);

    await expect(
      migrator.ensure({ currentVersion: 0, targetVersion: 1 })
    ).resolves.toEqual({
      appliedTags: ["0000_initial"],
      finalVersion: 1,
    });
    await expect(
      migrator.ensure({ currentVersion: 1, targetVersion: 3 })
    ).resolves.toEqual({
      appliedTags: ["0001_next", "0002_later"],
      finalVersion: 3,
    });
  });
});
