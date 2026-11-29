using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Optum.Data;
using Optum.Services;

namespace Optum.Controllers;

// What the engine itself asks the site for: settings, a game server (PlaceLauncher), the join script,
// presence pings, social and badge questions, and the reports it sends back.
[ApiController]
public sealed class GameController : ControllerBase
{
    private sealed record Ticket(int UserId, string UserName, int PlaceId, string JobId, DateTime Expires);

    // Join tickets: made by PlaceLauncher, spent by Join.ashx. A minute is plenty.
    private static readonly ConcurrentDictionary<string, Ticket> Tickets = new();

    private readonly Places places;
    private readonly Accounts accounts;
    private readonly Arbiter arbiter;
    private readonly Signer signer;
    private readonly OptumOptions options;
    private readonly ILogger<GameController> logger;

    public GameController(Places places, Accounts accounts, Arbiter arbiter, Signer signer, IOptions<OptumOptions> options, ILogger<GameController> logger)
    {
        this.places = places;
        this.accounts = accounts;
        this.arbiter = arbiter;
        this.signer = signer;
        this.options = options.Value;
        this.logger = logger;
    }

    // ---------------- settings ----------------

    // The engine's flag groups (ClientAppSettings, Xbox360AppSettings, ...): a file
    // Data/settings/<group>.json when there is one, else no overrides.
    [HttpGet("Setting/QuietGet/{group}")]
    public IActionResult Settings(string group)
    {
        var file = Path.Combine(AppContext.BaseDirectory, "Data", "settings", Path.GetFileName(group) + ".json");
        var local = Path.Combine("Data", "settings", Path.GetFileName(group) + ".json");
        if (System.IO.File.Exists(local)) return PhysicalFile(Path.GetFullPath(local), "application/json");
        if (System.IO.File.Exists(file)) return PhysicalFile(file, "application/json");
        return Content("{}", "application/json");
    }

    // ---------------- joining a game ----------------

    // Waiting = 0, Loading = 1, Joining = 2, Disabled = 3, Error = 4, GameEnded = 5, GameFull = 6,
    // UserLeft = 10, Restricted = 11 (Linux/LinuxApp.cpp requestPlaceInfo).
    [HttpGet("Game/PlaceLauncher.ashx"), HttpPost("Game/PlaceLauncher.ashx")]
    public async Task<IActionResult> PlaceLauncher([FromQuery] string? request, [FromQuery] int placeId, [FromQuery] int userId)
    {
        var user = await HttpContext.UserAsync();
        if (user == null) return Ok(new { status = 4, message = "Sign in before joining." });

        if (string.Equals(request, "RequestFollowUser", StringComparison.OrdinalIgnoreCase))
        {
            var followed = arbiter.GameOf(userId);
            if (followed == null) return Ok(new { status = 10, message = "That player is not in a game." });
            placeId = followed.PlaceId;
        }

        var place = await places.GetAsync(placeId);
        if (place == null) return Ok(new { status = 4, message = "This game does not exist." });
        if (!arbiter.Enabled) return Ok(new { status = 4, message = "Game servers are not available right now." });

        var job = arbiter.FindOrStart(place.Id, place.MaxPlayers);
        if (job == null) return Ok(new { status = 6, message = "All servers are busy. Try again soon." });
        if (job.Failed) return Ok(new { status = 4, message = "The game server could not start." });
        if (!job.Ready) return Ok(new { jobId = job.Id, status = 0, message = "Waiting for a server" });

        var ticket = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        Tickets[ticket] = new Ticket(user.Id, user.Username, place.Id, job.Id, DateTime.UtcNow.AddMinutes(2));
        foreach (var old in Tickets.Where(t => t.Value.Expires < DateTime.UtcNow)) Tickets.TryRemove(old.Key, out _);

        return Ok(new
        {
            jobId = job.Id, status = 2,
            joinScriptUrl = $"{options.Base}/Game/Join.ashx?ticket={ticket}",
            authenticationUrl = $"{options.Base}/Login/Negotiate.ashx",
            authenticationTicket = ticket,
            message = (string?)null,
        });
    }

    [HttpGet("Game/Join.ashx")]
    public async Task<IActionResult> Join([FromQuery] string? ticket)
    {
        if (ticket == null || !Tickets.TryRemove(ticket, out var t) || t.Expires < DateTime.UtcNow)
            return NotFound("Invalid or expired ticket.");
        var job = arbiter.Get(t.JobId);
        var place = await places.GetAsync(t.PlaceId);
        if (job == null || !job.Ready || place == null) return Conflict("The game server is not ready.");

        var appearance = $"{options.Base}/Asset/CharacterFetch.ashx?userId={t.UserId}&placeId={place.Id}";
        var script = new Dictionary<string, object?>
        {
            ["ClientPort"] = 0,
            ["MachineAddress"] = arbiter.MachineAddress,
            ["ServerPort"] = job.GamePort,
            ["PingUrl"] = $"{options.Base}/Game/ClientPresence.ashx?placeID={place.Id}&userID={t.UserId}",
            ["PingInterval"] = 30,
            ["UserName"] = t.UserName,
            ["SeleniumTestMode"] = false,
            ["UserId"] = t.UserId,
            ["SuperSafeChat"] = false,
            ["CharacterAppearance"] = appearance,
            ["PlaceId"] = place.Id,
            ["MeasurementUrl"] = "",
            ["WaitingForCharacterGuid"] = Guid.NewGuid().ToString(),
            ["BaseUrl"] = options.Base + "/",
            ["ChatStyle"] = "ClassicAndBubble",
            ["VendorId"] = 0,
            ["ScreenShotInfo"] = "",
            ["VideoInfo"] = "",
            ["CreatorId"] = place.CreatorId,
            ["CreatorTypeEnum"] = "User",
            ["MembershipType"] = "None",
            ["AccountAge"] = 365,
            ["CookieStoreFirstTimePlayKey"] = "rbx_evt_ftp",
            ["CookieStoreFiveMinutePlayKey"] = "rbx_evt_fmp",
            ["CookieStoreEnabled"] = false,
            ["IsRobloxPlace"] = true,
            ["GenerateTeleportJoin"] = false,
            ["IsUnknownOrUnder13"] = false,
            ["SessionId"] = Guid.NewGuid().ToString(),
            ["DataCenterId"] = 0,
            ["FollowUserId"] = 0,
            ["CharacterAppearanceId"] = t.UserId,
            ["UniverseId"] = place.Id,
            ["GameId"] = place.Id.ToString(),
            ["ClientTicket"] = signer.ClientTicket(t.UserId, t.UserName, appearance, job.Id),
        };

        await places.NoteVisitAsync(t.UserId, place.Id);
        logger.LogInformation("join: {User} -> place {Place} job {Job} ({Host}:{Port})", t.UserName, place.Id, job.Id[..8], arbiter.MachineAddress, job.GamePort);
        return Content(signer.SignJoinScript(JsonSerializer.Serialize(script)), "text/plain");
    }

    // The console signs in with the session cookie; the PC player trades its ticket here.
    [HttpGet("Login/Negotiate.ashx"), HttpPost("Login/Negotiate.ashx")]
    public async Task<IActionResult> Negotiate() => await HttpContext.UserAsync() == null ? Unauthorized() : Ok();

    [HttpGet("Game/ClientPresence.ashx"), HttpPost("Game/ClientPresence.ashx")]
    public async Task<IActionResult> ClientPresence()
    {
        await HttpContext.UserAsync(); // marks the account online
        return Ok();
    }

    [HttpGet("Game/GetCurrentUser.ashx")]
    public async Task<IActionResult> CurrentUser()
    {
        var user = await HttpContext.UserAsync();
        return Content(user == null ? "0" : user.Id.ToString(), "text/plain");
    }

    // RCC's place info: the place's id and creator, as a signed script (skipped when unsigned).
    [HttpGet("Game/LoadPlaceInfo.ashx")]
    public async Task<IActionResult> LoadPlaceInfo([FromQuery(Name = "PlaceId")] int placeId)
    {
        var place = await places.GetAsync(placeId);
        if (place == null) return NotFound();
        var script = string.Join("\n",
            "-- Loaded by StartGameSharedScript --",
            $"pcall(function() game:SetPlaceID({place.Id}, false) end)",
            $"pcall(function() game:SetUniverseId({place.Id}) end)",
            $"pcall(function() game:SetCreatorID({place.CreatorId}, Enum.CreatorType.User) end)",
            "");
        return Content(signer.SignScript(script), "text/plain");
    }

    [HttpGet("Game/PlaceSpecificScript.ashx")]
    public IActionResult PlaceSpecificScript() => Content(signer.SignScript("\n"), "text/plain");

    // ---------------- what game scripts ask ----------------

    private static ContentResult XmlValue(string type, string value) =>
        new() { Content = $"<Value Type=\"{type}\">{value}</Value>", ContentType = "text/xml" };

    [HttpGet("Game/LuaWebService/HandleSocialRequest.ashx")]
    public async Task<IActionResult> Social([FromQuery] string? method, [FromQuery] int playerid, [FromQuery] int userid)
    {
        switch (method?.ToLowerInvariant())
        {
            case "isfriendswith": return XmlValue("boolean", (await places.AreFriendsAsync(playerid, userid)).ToString().ToLowerInvariant());
            case "isbestfriendswith": return XmlValue("boolean", "false");
            case "isingroup": return XmlValue("boolean", "false");
            case "getgrouprank": return XmlValue("integer", "0");
            case "getgrouprole": return XmlValue("string", "Guest");
            default: return BadRequest();
        }
    }

    [HttpGet("Game/AreFriends")]
    public async Task<IActionResult> AreFriends([FromQuery] int userId)
    {
        // Answered with the ids (comma separated) of the given players who are friends of userId.
        var others = Request.Query["otherUserIds"].ToString().Split(',', StringSplitOptions.RemoveEmptyEntries)
            .Select(s => int.TryParse(s, out var n) ? n : 0).Where(n => n > 0);
        var friends = new List<int>();
        foreach (var o in others) if (await places.AreFriendsAsync(userId, o)) friends.Add(o);
        return Content(string.Join(",", friends), "text/plain");
    }

    [HttpPost("Game/CreateFriend"), HttpGet("Game/CreateFriend")]
    public async Task<IActionResult> CreateFriend([FromQuery] int firstUserId, [FromQuery] int secondUserId)
    {
        if (firstUserId > 0 && secondUserId > 0 && firstUserId != secondUserId)
        {
            await places.AddFriendAsync(firstUserId, secondUserId);
            await places.AddFriendAsync(secondUserId, firstUserId);
        }
        return Ok();
    }

    [HttpPost("Game/BreakFriend"), HttpGet("Game/BreakFriend")]
    public async Task<IActionResult> BreakFriend([FromQuery] int firstUserId, [FromQuery] int secondUserId)
    {
        await places.RemoveFriendAsync(firstUserId, secondUserId);
        return Ok();
    }

    [HttpPost("Game/CreateFriendRequest"), HttpGet("Game/CreateFriendRequest")]
    public async Task<IActionResult> FriendRequest([FromQuery] int requesterUserId, [FromQuery] int targetUserId)
    {
        if (requesterUserId > 0 && targetUserId > 0 && requesterUserId != targetUserId)
            await places.AddFriendAsync(requesterUserId, targetUserId);
        return Ok();
    }

    [HttpPost("Game/DeleteFriendRequest"), HttpGet("Game/DeleteFriendRequest")]
    public async Task<IActionResult> DeleteFriendRequest([FromQuery] int requesterUserId, [FromQuery] int targetUserId)
    {
        await places.RemoveFriendAsync(requesterUserId, targetUserId);
        return Ok();
    }

    [HttpGet("Game/GamePass/GamePassHandler.ashx")]
    public IActionResult GamePass() => XmlValue("boolean", "false");

    [HttpGet("Game/Badge/HasBadge.ashx")]
    public IActionResult HasBadge() => Content("Failure", "text/plain");

    [HttpGet("Game/Badge/IsBadgeDisabled.ashx")]
    public IActionResult BadgeDisabled() => Content("1", "text/plain");

    [HttpPost("Game/Badge/AwardBadge.ashx")]
    public IActionResult AwardBadge() => Content("0", "text/plain");

    [HttpGet("marketplace/productinfo")]
    public async Task<IActionResult> ProductInfo([FromQuery] int assetId)
    {
        var place = await places.GetAsync(assetId);
        return Ok(new
        {
            AssetId = assetId, ProductId = 0, Name = place?.Name ?? "Asset", Description = place?.Description ?? "",
            AssetTypeId = place != null ? 9 : 0, Creator = new { Id = place?.CreatorId ?? 1, Name = place?.CreatorName ?? "Optum" },
            IconImageAssetId = 0, Created = DateTime.UtcNow.ToString("o"), Updated = DateTime.UtcNow.ToString("o"),
            PriceInRobux = (int?)null, PriceInTickets = (int?)null, Sales = 0, IsNew = false, IsForSale = false,
            IsPublicDomain = false, IsLimited = false, IsLimitedUnique = false, Remaining = (int?)null, MinimumMembershipLevel = 0,
        });
    }

    [HttpGet("marketplace/productDetails")]
    public IActionResult ProductDetails() => Ok(new { ProductId = 0, IsForSale = false });

    // The chat's filter: the engine reads ChatFilter and data.white / data.black.
    [HttpGet("Game/Players/{userId:int}")]
    public IActionResult ChatInfo() => Ok(new { ChatFilter = "blacklist" });

    [HttpPost("moderation/filtertext")]
    public IActionResult FilterText([FromForm] string? text) => Ok(new { success = true, data = new { white = text ?? "", black = text ?? "" } });

    [HttpPost("Game/ChatFilter.ashx")]
    public IActionResult ChatFilter() => Ok(new { success = true });

    [HttpGet("game/validate-machine"), HttpPost("game/validate-machine")]
    public IActionResult ValidateMachine() => Ok(new { success = true });

    [HttpGet("game/GetAllowedExperimentalFeatures")]
    public IActionResult ExperimentalFeatures() => Ok(new { AllowedFeatures = Array.Empty<string>() });

    [HttpGet("GetAllowedSecurityVersions")]
    public IActionResult SecurityVersions() => Ok(new { data = Array.Empty<string>() });

    [HttpGet("GetAllowedMD5Hashes")]
    public IActionResult Md5Hashes() => Ok(new { data = Array.Empty<string>() });

    // Reports the engine sends and nobody reads yet: accepted so it does not retry.
    [HttpGet("game/report-stats"), HttpPost("game/report-stats"), HttpPost("game/report-event"), HttpGet("game/report-event"),
     HttpGet("Game/JoinRate.ashx"), HttpPost("Game/JoinRate.ashx"), HttpPost("Analytics/LogFile.ashx"),
     HttpGet("Analytics/Measurement.ashx"), HttpPost("Analytics/Measurement.ashx"), HttpPost("Error/Grid.ashx"),
     HttpPost("Error/Dmp.ashx"), HttpPost("Error/Breakpad.ashx"), HttpPost("game/updateplayerping"), HttpGet("game/updateplayerping"),
     HttpPost("game/log"), HttpGet("Game/MachineConfiguration.ashx"), HttpPost("Game/MachineConfiguration.ashx")]
    public IActionResult Report() => Ok();
}
