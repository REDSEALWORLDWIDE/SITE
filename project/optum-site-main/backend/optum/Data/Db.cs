using Npgsql;

namespace Optum.Data;

// The database: one Npgsql data source, and the schema made (or brought up to date) on startup.
public sealed class Db
{
    public NpgsqlDataSource Source { get; }

    public Db(IConfiguration configuration)
    {
        var connectionString = configuration["Postgres"]
            ?? throw new InvalidOperationException("No \"Postgres\" connection string in appsettings.json.");
        Source = NpgsqlDataSource.Create(connectionString);
    }

    public ValueTask<NpgsqlConnection> OpenAsync(CancellationToken ct = default) => Source.OpenConnectionAsync(ct);

    // Every statement is idempotent, so this runs on every start.
    private const string Schema = """
        CREATE TABLE IF NOT EXISTS users (
            id              serial PRIMARY KEY,
            username        text NOT NULL,
            username_lower  text NOT NULL UNIQUE,
            password_hash   text NOT NULL,
            created_at      timestamptz NOT NULL DEFAULT now(),
            last_online     timestamptz NOT NULL DEFAULT now(),
            robux           integer NOT NULL DEFAULT 0,
            tickets         integer NOT NULL DEFAULT 0,
            blurb           text NOT NULL DEFAULT '',
            is_banned       boolean NOT NULL DEFAULT false,
            is_admin        boolean NOT NULL DEFAULT false,
            body_colors     text NOT NULL DEFAULT '24,23,24,24,119,119'
        );

        -- Only a hash of each session token is kept: a copy of this table signs nobody in.
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash  bytea PRIMARY KEY,
            user_id     integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at  timestamptz NOT NULL DEFAULT now(),
            expires_at  timestamptz NOT NULL,
            client      text NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

        CREATE TABLE IF NOT EXISTS places (
            id           serial PRIMARY KEY,
            creator_id   integer NOT NULL REFERENCES users(id),
            name         text NOT NULL,
            description  text NOT NULL DEFAULT '',
            created_at   timestamptz NOT NULL DEFAULT now(),
            updated_at   timestamptz NOT NULL DEFAULT now(),
            visits       bigint NOT NULL DEFAULT 0,
            max_players  integer NOT NULL DEFAULT 12,
            is_public    boolean NOT NULL DEFAULT true
        );

        CREATE TABLE IF NOT EXISTS favorites (
            user_id   integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            place_id  integer NOT NULL REFERENCES places(id) ON DELETE CASCADE,
            PRIMARY KEY (user_id, place_id)
        );

        CREATE TABLE IF NOT EXISTS votes (
            user_id   integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            place_id  integer NOT NULL REFERENCES places(id) ON DELETE CASCADE,
            up        boolean NOT NULL,
            PRIMARY KEY (user_id, place_id)
        );

        -- user_a < user_b; accepted, or a request from requester_id waiting on the other.
        CREATE TABLE IF NOT EXISTS friendships (
            user_a        integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            user_b        integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            requester_id  integer NOT NULL,
            accepted      boolean NOT NULL DEFAULT false,
            created_at    timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (user_a, user_b)
        );

        CREATE TABLE IF NOT EXISTS recent_plays (
            user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            place_id   integer NOT NULL REFERENCES places(id) ON DELETE CASCADE,
            played_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (user_id, place_id)
        );
        """;

    public async Task EnsureSchemaAsync(ILogger logger)
    {
        await using var conn = await OpenAsync();
        await using (var cmd = new NpgsqlCommand(Schema, conn))
            await cmd.ExecuteNonQueryAsync();

        // The site's own account owns the starter places. Its password hash is no hash at all,
        // so nobody can sign in as it.
        await using (var cmd = new NpgsqlCommand("""
            INSERT INTO users (username, username_lower, password_hash, is_admin)
            SELECT 'Optum', 'optum', '!', true
            WHERE NOT EXISTS (SELECT 1 FROM users WHERE username_lower = 'optum');
            INSERT INTO places (creator_id, name, description)
            SELECT u.id, 'Baseplate', 'A plain baseplate to start from.'
            FROM users u WHERE u.username_lower = 'optum' AND NOT EXISTS (SELECT 1 FROM places);
            """, conn))
            await cmd.ExecuteNonQueryAsync();

        logger.LogInformation("Database schema ready");
    }
}
