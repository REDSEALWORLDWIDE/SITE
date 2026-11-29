using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Identity;
using Npgsql;

namespace Optum.Data;

public sealed record User(int Id, string Username, DateTime CreatedAt, int Robux, int Tickets, string Blurb,
    bool IsBanned, bool IsAdmin, string BodyColors, DateTime LastOnline);

public enum SignUpResult { Ok, BadUsername, BadPassword, Taken }
public enum LogInResult { Ok, Wrong, Banned }

// Accounts and sessions. Passwords are hashed with ASP.NET's PasswordHasher (PBKDF2, salted);
// a session is a random token in the .ROBLOSECURITY cookie, of which only the SHA-256 is stored.
public sealed partial class Accounts
{
    public const string CookieName = ".ROBLOSECURITY";
    public static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(30);

    private readonly Db db;
    private readonly PasswordHasher<string> hasher = new();

    public Accounts(Db db) => this.db = db;

    [GeneratedRegex("^[A-Za-z0-9_]{3,20}$")]
    private static partial Regex UsernamePattern();

    public static string? UsernameProblem(string username)
    {
        if (!UsernamePattern().IsMatch(username))
            return "Usernames are 3 to 20 letters, digits or underscores.";
        if (username.StartsWith('_') || username.EndsWith('_') || username.Count(c => c == '_') > 1)
            return "A username may have one underscore, and not at the start or end.";
        return null;
    }

    public static string? PasswordProblem(string password, string username)
    {
        if (password.Length < 8)
            return "Passwords are at least 8 characters.";
        if (password.Length > 200)
            return "That password is too long.";
        if (password.Contains(username, StringComparison.OrdinalIgnoreCase))
            return "Your password cannot contain your username.";
        return null;
    }

    private const string UserColumns = "id, username, created_at, robux, tickets, blurb, is_banned, is_admin, body_colors, last_online";

    private static User ReadUser(NpgsqlDataReader r) => new(
        r.GetInt32(0), r.GetString(1), r.GetDateTime(2), r.GetInt32(3), r.GetInt32(4), r.GetString(5),
        r.GetBoolean(6), r.GetBoolean(7), r.GetString(8), r.GetDateTime(9));

    public async Task<(SignUpResult Result, User? User)> SignUpAsync(string username, string password)
    {
        username = username.Trim();
        if (UsernameProblem(username) != null) return (SignUpResult.BadUsername, null);
        if (PasswordProblem(password, username) != null) return (SignUpResult.BadPassword, null);

        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand($"""
            INSERT INTO users (username, username_lower, password_hash) VALUES (@u, @l, @h)
            ON CONFLICT (username_lower) DO NOTHING
            RETURNING {UserColumns}
            """, conn);
        cmd.Parameters.AddWithValue("u", username);
        cmd.Parameters.AddWithValue("l", username.ToLowerInvariant());
        cmd.Parameters.AddWithValue("h", hasher.HashPassword(username, password));
        await using var r = await cmd.ExecuteReaderAsync();
        return await r.ReadAsync() ? (SignUpResult.Ok, ReadUser(r)) : (SignUpResult.Taken, null);
    }

    public async Task<(LogInResult Result, User? User)> LogInAsync(string username, string password)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand($"SELECT {UserColumns}, password_hash FROM users WHERE username_lower = @l", conn);
        cmd.Parameters.AddWithValue("l", username.Trim().ToLowerInvariant());
        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync())
        {
            // The same work as a real check, so the time taken does not tell which names exist.
            hasher.VerifyHashedPassword(username, DummyHash.Value, password);
            return (LogInResult.Wrong, null);
        }

        var user = ReadUser(r);
        var hash = r.GetString(10);
        var verdict = hash == "!" ? PasswordVerificationResult.Failed : hasher.VerifyHashedPassword(user.Username, hash, password);
        if (verdict == PasswordVerificationResult.Failed) return (LogInResult.Wrong, null);
        if (user.IsBanned) return (LogInResult.Banned, null);

        if (verdict == PasswordVerificationResult.SuccessRehashNeeded)
        {
            await r.CloseAsync();
            await using var up = new NpgsqlCommand("UPDATE users SET password_hash = @h WHERE id = @id", conn);
            up.Parameters.AddWithValue("h", hasher.HashPassword(user.Username, password));
            up.Parameters.AddWithValue("id", user.Id);
            await up.ExecuteNonQueryAsync();
        }
        return (LogInResult.Ok, user);
    }

    // Settings: the "About" text on the profile, the avatar's body colours, the password.
    public const int MaxBlurb = 1000;

    public async Task SetBlurbAsync(int userId, string blurb) =>
        await ExecAsync("UPDATE users SET blurb = @v WHERE id = @id", userId, blurb.Length > MaxBlurb ? blurb[..MaxBlurb] : blurb);

    public async Task SetBodyColorsAsync(int userId, int[] colors) =>
        await ExecAsync("UPDATE users SET body_colors = @v WHERE id = @id", userId, string.Join(",", colors));

    // Wrong when the current password does not match; the new one is checked as at sign-up.
    // Every other session ends: whoever had the old password is signed out.
    public async Task<(bool Ok, string? Error)> ChangePasswordAsync(User user, string current, string next, string? keepTokenHashOf)
    {
        var problem = PasswordProblem(next, user.Username);
        if (problem != null) return (false, problem);
        await using var conn = await db.OpenAsync();
        string hash;
        await using (var get = new NpgsqlCommand("SELECT password_hash FROM users WHERE id = @id", conn))
        {
            get.Parameters.AddWithValue("id", user.Id);
            hash = (string)(await get.ExecuteScalarAsync())!;
        }
        if (hash == "!" || hasher.VerifyHashedPassword(user.Username, hash, current) == PasswordVerificationResult.Failed)
            return (false, "Your current password is wrong.");
        await using var set = new NpgsqlCommand("""
            UPDATE users SET password_hash = @h WHERE id = @id;
            DELETE FROM sessions WHERE user_id = @id AND token_hash <> @keep;
            """, conn);
        set.Parameters.AddWithValue("h", hasher.HashPassword(user.Username, next));
        set.Parameters.AddWithValue("id", user.Id);
        set.Parameters.AddWithValue("keep", keepTokenHashOf == null ? Array.Empty<byte>() : Hash(keepTokenHashOf));
        await set.ExecuteNonQueryAsync();
        return (true, null);
    }

    private async Task ExecAsync(string sql, int id, string value)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("v", value);
        await cmd.ExecuteNonQueryAsync();
    }

    private static readonly Lazy<string> DummyHash = new(() => new PasswordHasher<string>().HashPassword("", Guid.NewGuid().ToString()));

    public async Task<string> CreateSessionAsync(int userId, string client)
    {
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO sessions (token_hash, user_id, expires_at, client) VALUES (@t, @u, @e, @c);
            UPDATE users SET last_online = now() WHERE id = @u;
            """, conn);
        cmd.Parameters.AddWithValue("t", Hash(token));
        cmd.Parameters.AddWithValue("u", userId);
        cmd.Parameters.AddWithValue("e", DateTime.UtcNow + SessionLifetime);
        cmd.Parameters.AddWithValue("c", client.Length > 200 ? client[..200] : client);
        await cmd.ExecuteNonQueryAsync();
        return token;
    }

    public async Task<User?> UserForSessionAsync(string? token)
    {
        if (string.IsNullOrEmpty(token) || token.Length > 200) return null;
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand($"""
            UPDATE users SET last_online = now()
            FROM sessions s
            WHERE s.token_hash = @t AND s.expires_at > now() AND s.user_id = users.id AND NOT users.is_banned
            RETURNING users.{UserColumns.Replace(", ", ", users.")}
            """, conn);
        cmd.Parameters.AddWithValue("t", Hash(token));
        await using var r = await cmd.ExecuteReaderAsync();
        return await r.ReadAsync() ? ReadUser(r) : null;
    }

    public async Task EndSessionAsync(string? token)
    {
        if (string.IsNullOrEmpty(token)) return;
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("DELETE FROM sessions WHERE token_hash = @t OR expires_at < now()", conn);
        cmd.Parameters.AddWithValue("t", Hash(token));
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<User?> GetAsync(int id)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand($"SELECT {UserColumns} FROM users WHERE id = @id", conn);
        cmd.Parameters.AddWithValue("id", id);
        await using var r = await cmd.ExecuteReaderAsync();
        return await r.ReadAsync() ? ReadUser(r) : null;
    }

    public async Task<User?> GetByNameAsync(string name)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand($"SELECT {UserColumns} FROM users WHERE username_lower = @l", conn);
        cmd.Parameters.AddWithValue("l", name.Trim().ToLowerInvariant());
        await using var r = await cmd.ExecuteReaderAsync();
        return await r.ReadAsync() ? ReadUser(r) : null;
    }

    private static byte[] Hash(string token) => SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token));
}
