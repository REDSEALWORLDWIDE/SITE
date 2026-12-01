using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Optum.Data;
using Optum.Services;

namespace Optum.Controllers;

// The site's player pages: a profile (anyone's), its friends and games, the avatar pictures,
// and friending from the profile. JSON keys are camelCase here (the site's own pages).
[ApiController]
public sealed class UsersController : ControllerBase
{
    private readonly Accounts accounts;
    private readonly Places places;
    private readonly Arbiter arbiter;
    private readonly Avatars avatars;

    public UsersController(Accounts accounts, Places places, Arbiter arbiter, Avatars avatars)
    {
        this.accounts = accounts;
        this.places = places;
        this.arbiter = arbiter;
        this.avatars = avatars;
    }

    private bool Online(int userId, DateTime lastOnline) =>
        arbiter.GameOf(userId) != null || DateTime.UtcNow - lastOnline.ToUniversalTime() < TimeSpan.FromMinutes(5);

    [HttpGet("api/users/{id:int}")]
    public async Task<IActionResult> Profile(int id)
    {
        var user = await accounts.GetAsync(id);
        if (user == null || user.IsBanned) return NotFound(new { error = "That player does not exist." });
        var me = await HttpContext.UserAsync();
        var friends = await places.FriendsAsync(id);
        var game = arbiter.GameOf(id);
        var place = game == null ? null : await places.GetAsync(game.PlaceId);
        return new JsonResult(new
        {
            id = user.Id,
            username = user.Username,
            blurb = user.Blurb,
            createdAt = user.CreatedAt,
            lastOnline = user.LastOnline,
            online = Online(user.Id, user.LastOnline),
            playing = place == null ? null : new { placeId = place.Id, name = place.Name },
            isAdmin = user.IsAdmin,
            friendCount = friends.Count,
            placeVisits = await places.VisitsOfCreatorAsync(user.Id),
            friendship = me == null ? null : await places.FriendshipAsync(me.Id, user.Id),
            avatar = $"/api/users/{user.Id}/avatar?v={Version(user)}",
            headshot = $"/api/users/{user.Id}/headshot?v={Version(user)}",
        }, CamelCase);
    }

    [HttpGet("api/users/{id:int}/friends")]
    public async Task<IActionResult> Friends(int id)
    {
        var friends = await places.FriendsAsync(id);
        return new JsonResult(friends.Select(f => new
        {
            id = f.Id, username = f.Username, online = Online(f.Id, f.LastOnline),
            headshot = $"/api/users/{f.Id}/headshot",
        }), CamelCase);
    }

    // Requests sent to me, for the friends section of my own profile.
    [HttpGet("api/friends/requests")]
    public async Task<IActionResult> Requests()
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        var list = await places.FriendsAsync(me.Id, requests: true);
        return new JsonResult(list.Select(f => new { id = f.Id, username = f.Username, headshot = $"/api/users/{f.Id}/headshot" }), CamelCase);
    }

    [HttpGet("api/users/{id:int}/games")]
    public async Task<IActionResult> Games(int id)
    {
        var list = await places.ByCreatorAsync(id, 0, 50);
        // The Game shape the site's game cards take (app/api.ts).
        return Ok(list.Select(p => new
        {
            PlaceID = p.Id, Name = p.Name, CreatorID = p.CreatorId, CreatorName = p.CreatorName, Plays = p.Visits,
            PlayerCount = arbiter.PlayerCount(p.Id), TotalUpVotes = p.UpVotes, TotalDownVotes = p.DownVotes,
        }));
    }

    // The pictures. ?v= (the colours' version) lets the browser keep one until the colours change.
    [HttpGet("api/users/{id:int}/avatar")]
    public Task<IActionResult> Avatar(int id) => Picture(id, AvatarKind.Avatar);

    [HttpGet("api/users/{id:int}/headshot")]
    public Task<IActionResult> Headshot(int id) => Picture(id, AvatarKind.Headshot);

    private async Task<IActionResult> Picture(int id, AvatarKind kind)
    {
        var path = await avatars.PathAsync(id, kind);
        Response.Headers.CacheControl = Request.Query.ContainsKey("v") ? "public, max-age=86400" : "public, max-age=60";
        return PhysicalFile(path, "image/png");
    }

    // Add (or accept their request), and remove (unfriend, cancel or decline).
    [HttpPost("api/users/{id:int}/friend"), EnableRateLimiting("auth")]
    public async Task<IActionResult> AddFriend(int id)
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        if (me.Id == id) return BadRequest(new { error = "That is you." });
        if (await accounts.GetAsync(id) == null) return NotFound(new { error = "That player does not exist." });
        await places.AddFriendAsync(me.Id, id);
        return new JsonResult(new { friendship = await places.FriendshipAsync(me.Id, id) }, CamelCase);
    }

    [HttpDelete("api/users/{id:int}/friend")]
    public async Task<IActionResult> RemoveFriend(int id)
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        await places.RemoveFriendAsync(me.Id, id);
        return new JsonResult(new { friendship = "none" }, CamelCase);
    }

    public static string Version(User user) => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
        System.Text.Encoding.UTF8.GetBytes(string.Join(",", Avatars.NormalizeColors(user.BodyColors)))))[..8].ToLowerInvariant();

    public static readonly System.Text.Json.JsonSerializerOptions CamelCase = new(System.Text.Json.JsonSerializerDefaults.Web);
}
