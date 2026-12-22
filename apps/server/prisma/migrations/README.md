# SQLite migration history

| Migration file | Purpose |
| --- | --- |
| `20260812220505_add_person_and_visited_state/migration.sql` | Creates Person records and US visits with one row per Person and state. |
| `20260916173026_add_visited_country/migration.sql` | Creates country visits with one row per Person and country. |
| `20261019212746_add_user_and_session/migration.sql` | Adds Users, their original provider identities, and browser sessions. |
| `20261020153324_add_person_owner/migration.sql` | Adds ownership to People and leaves existing People available for legacy adoption. |
| `20261020172320_add_primary_person/migration.sql` | Adds a unique Primary Person reference for each User. |
| `20261120144524_add_sign_in_methods/migration.sql` | Backfills provider methods, adds passkeys, and removes obsolete identity columns from User. |
| `migration_lock.toml` | Records SQLite as the migration provider. |

Prisma records migration checksums. Keep applied migration files byte-for-byte stable and document historical migrations here.
