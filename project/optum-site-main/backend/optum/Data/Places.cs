using Npgsql;

namespace Optum.Data;

public sealed record Place(int Id, int CreatorId, string CreatorName, string Name, string Description,
    DateTime CreatedAt, DateTime UpdatedAt, long Visits, int MaxPlayers, int UpVotes, int DownVotes, int Favorites);

public sealed record Friend(int Id, string Username, DateTime LastOnline);

// Places, votes, favorites, recent plays and friends.
public sealed class Places
{
    private readonly Db db;
    public Places(Db db) => this.db = db;

    private const string PlaceSelect = """
        SELECT p.id, p.creator_id, u.username, p.name, p.description, p.created_at, p.updated_at, p.visits, p.max_players,
               (SELECT count(*) FROM votes v WHERE v.place_id = p.id AND v.up)::int,
               (SELECT count(*) FROM votes v WHERE v.place_id = p.id AND NOT v.up)::int,
               (SELECT count(*) FROM favorites f WHERE f.place_id = p.id)::int
        FROM places p JOIN users u ON u.id = p.creator_id
        """;

    private static Place Read(NpgsqlDataReader r) => new(r.GetInt32(0), r.GetInt32(1), r.GetString(2), r.GetString(3),
        r.GetString(4), r.GetDateTime(5), r.GetDateTime(6), r.GetInt64(7), r.GetInt32(8), r.GetInt32(9), r.GetInt32(10), r.GetInt32(11));

    private async Task<List<Place>> QueryAsync(string where, Action<NpgsqlParameterCollection> bind)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand(PlaceSelect + " " + where, conn);
        bind(cmd.Parameters);
        var list = new List<Place>();
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync()) list.Add(Read(r));
        return list;
    }

    public async Task<Place?> GetAsync(int id) =>
        (await QueryAsync("WHERE p.id = @id", p => p.AddWithValue("id", id))).FirstOrDefault();

    // sort: popular (visits), recent (newest), top rated (up votes).
    public Task<List<Place>> ListAsync(string sort, int start, int count, string? keyword = null)
    {
        var order = sort switch
        {
            "new" => "p.created_at DESC",
            "rated" => "11 DESC, p.visits DESC",
            "favorites" => "12 DESC, p.visits DESC",
            _ => "p.visits DESC, p.id",
        };
        return QueryAsync($"WHERE p.is_public {(string.IsNullOrEmpty(keyword) ? "" : "AND p.name ILIKE @k")} ORDER BY {order} OFFSET @s LIMIT @c", ps =>
        {
            if (!string.IsNullOrEmpty(keyword)) ps.AddWithValue("k", "%" + keyword.Replace("%", "").Replace("_", "") + "%");
            ps.AddWithValue("s", Math.Max(0, start));
            ps.AddWithValue("c", Math.Clamp(count, 1, 100));
        });
    }

    public Task<List<Place>> ByCreatorAsync(int userId, int start, int count) =>
        QueryAsync("WHERE p.creator_id = @u ORDER BY p.updated_at DESC OFFSET @s LIMIT @c", ps =>
        {
            ps.AddWithValue("u", userId); ps.AddWithValue("s", Math.Max(0, start)); ps.AddWithValue("c", Math.Clamp(count, 1, 100));
        });

    public Task<List<Place>> FavoritesAsync(int userId, int start, int count) =>
        QueryAsync("WHERE p.id IN (SELECT place_id FROM favorites WHERE user_id = @u) ORDER BY p.visits DESC OFFSET @s LIMIT @c", ps =>
        {
            ps.AddWithValue("u", userId); ps.AddWithValue("s", Math.Max(0, start)); ps.AddWithValue("c", Math.Clamp(count, 1, 100));
        });

    public Task<List<Place>> RecentAsync(int userId, int start, int count) =>
        QueryAsync("JOIN recent_plays rp ON rp.place_id = p.id AND rp.user_id = @u ORDER BY rp.played_at DESC OFFSET @s LIMIT @c", ps =>
        {
            ps.AddWithValue("u", userId); ps.AddWithValue("s", Math.Max(0, start)); ps.AddWithValue("c", Math.Clamp(count, 1, 100));
        });

    public async Task<bool> IsFavoriteAsync(int userId, int placeId) =>
        await ScalarAsync<long>("SELECT count(*) FROM favorites WHERE user_id = @u AND place_id = @p", userId, placeId) > 0;

    // Returns whether it is now a favorite.
    public async Task<bool> ToggleFavoriteAsync(int userId, int placeId)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("""
            WITH gone AS (DELETE FROM favorites WHERE user_id = @u AND place_id = @p RETURNING 1)
            INSERT INTO favorites (user_id, place_id) SELECT @u, @p WHERE NOT EXISTS (SELECT 1 FROM gone)
            RETURNING 1
            """, conn);
        cmd.Parameters.AddWithValue("u", userId);
        cmd.Parameters.AddWithValue("p", placeId);
        return await cmd.ExecuteScalarAsync() != null;
    }

    // up: true, false, or null to take the vote back.
    public async Task VoteAsync(int userId, int placeId, bool? up)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand(up == null
            ? "DELETE FROM votes WHERE user_id = @u AND place_id = @p"
            : "INSERT INTO votes (user_id, place_id, up) VALUES (@u, @p, @v) ON CONFLICT (user_id, place_id) DO UPDATE SET up = @v", conn);
        cmd.Parameters.AddWithValue("u", userId);
        cmd.Parameters.AddWithValue("p", placeId);
        if (up != null) cmd.Parameters.AddWithValue("v", up.Value);
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<bool?> UserVoteAsync(int userId, int placeId)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("SELECT up FROM votes WHERE user_id = @u AND place_id = @p", conn);
        cmd.Parameters.AddWithValue("u", userId);
        cmd.Parameters.AddWithValue("p", placeId);
        var v = await cmd.ExecuteScalarAsync();
        return v is bool b ? b : null;
    }

    public async Task NoteVisitAsync(int userId, int placeId)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("""
            UPDATE places SET visits = visits + 1 WHERE id = @p;
            INSERT INTO recent_plays (user_id, place_id) VALUES (@u, @p)
            ON CONFLICT (user_id, place_id) DO UPDATE SET played_at = now();
            """, conn);
        cmd.Parameters.AddWithValue("u", userId);
        cmd.Parameters.AddWithValue("p", placeId);
        await cmd.ExecuteNonQueryAsync();
    }

    public async Task<List<Friend>> FriendsAsync(int userId, bool requests = false)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand(requests
            ? """
              SELECT u.id, u.username, u.last_online FROM friendships f
              JOIN users u ON u.id = f.requester_id
              WHERE (f.user_a = @u OR f.user_b = @u) AND NOT f.accepted AND f.requester_id <> @u
              ORDER BY f.created_at DESC
              """
            : """
              SELECT u.id, u.username, u.last_online FROM friendships f
              JOIN users u ON u.id = CASE WHEN f.user_a = @u THEN f.user_b ELSE f.user_a END
              WHERE (f.user_a = @u OR f.user_b = @u) AND f.accepted
              ORDER BY u.last_online DESC
              """, conn);
        cmd.Parameters.AddWithValue("u", userId);
        var list = new List<Friend>();
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync()) list.Add(new Friend(r.GetInt32(0), r.GetString(1), r.GetDateTime(2)));
        return list;
    }

    public async Task<bool> AreFriendsAsync(int a, int b) =>
        await ScalarAsync<long>("SELECT count(*) FROM friendships WHERE user_a = LEAST(@u, @p) AND user_b = GREATEST(@u, @p) AND accepted", a, b) > 0;

    // Sends a request, or accepts the other's. Returns "requested", "accepted" or "friends".
    public async Task<string> AddFriendAsync(int from, int to)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO friendships (user_a, user_b, requester_id) VALUES (LEAST(@f, @t), GREATEST(@f, @t), @f)
            ON CONFLICT (user_a, user_b) DO UPDATE SET accepted = friendships.accepted OR friendships.requester_id <> @f
            RETURNING accepted, requester_id
            """, conn);
        cmd.Parameters.AddWithValue("f", from);
        cmd.Parameters.AddWithValue("t", to);
        await using var r = await cmd.ExecuteReaderAsync();
        await r.ReadAsync();
        return r.GetBoolean(0) ? (r.GetInt32(1) == from ? "friends" : "accepted") : "requested";
    }

    // How two players stand: "self", "friends", "sent" (a asked b), "received" (b asked a) or "none".
    public async Task<string> FriendshipAsync(int a, int b)
    {
        if (a == b) return "self";
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("SELECT accepted, requester_id FROM friendships WHERE user_a = LEAST(@a, @b) AND user_b = GREATEST(@a, @b)", conn);
        cmd.Parameters.AddWithValue("a", a);
        cmd.Parameters.AddWithValue("b", b);
        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync()) return "none";
        return r.GetBoolean(0) ? "friends" : r.GetInt32(1) == a ? "sent" : "received";
    }

    // Place visits of everything a player made, for the profile's stats.
    public async Task<long> VisitsOfCreatorAsync(int userId)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("SELECT COALESCE(SUM(visits), 0) FROM places WHERE creator_id = @u", conn);
        cmd.Parameters.AddWithValue("u", userId);
        return Convert.ToInt64(await cmd.ExecuteScalarAsync());
    }

    public async Task RemoveFriendAsync(int a, int b)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand("DELETE FROM friendships WHERE user_a = LEAST(@u, @p) AND user_b = GREATEST(@u, @p)", conn);
        cmd.Parameters.AddWithValue("u", a);
        cmd.Parameters.AddWithValue("p", b);
        await cmd.ExecuteNonQueryAsync();
    }

    private async Task<T> ScalarAsync<T>(string sql, int u, int p)
    {
        await using var conn = await db.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("u", u);
        cmd.Parameters.AddWithValue("p", p);
        return (T)(await cmd.ExecuteScalarAsync())!;
    }
}
