using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Optum.Data;
using Optum.Services;

namespace Optum.Controllers;

// What the Xbox app (PlatformContent/durango/scripts/ui, Modules/Http.lua) asks the site for, in the
// shapes Http.lua documents. Routes are matched without regard to case, as the app mixes them.
[ApiController]
public sealed class ConsoleAppController : ControllerBase
{
    private readonly Places places;
    private readonly Accounts accounts;
    private readonly Arbiter arbiter;
    private readonly OptumOptions options;

    public ConsoleAppController(Places places, Accounts accounts, Arbiter arbiter, IOptions<OptumOptions> options)
    {
        this.places = places;
        this.accounts = accounts;
        this.arbiter = arbiter;
        this.options = options.Value;
    }

    private string Placeholder => options.Base + "/img/placeholder.png";
    private string Avatar => options.Base + "/img/avatar.png";
    private static string Date(DateTime d) => d.ToString("M/d/yyyy", System.Globalization.CultureInfo.InvariantCulture);
    private static string Slug(string name) => string.Join("-", name.Split(' ', StringSplitOptions.RemoveEmptyEntries));

    // ---------------- game lists ----------------

    // The sorts the home and games screens show; list-json?sortFilter=<Id> fills each.
    private static readonly (int Id, string Name, string Key)[] Sorts =
    {
        (1, "Popular", "popular"),
        (2, "Top Rated", "rated"),
        (3, "Recently Updated", "new"),
        (4, "Top Favorite", "favorites"),
    };

    [HttpGet("games/default-sorts")]
    public IActionResult DefaultSorts() => Ok(Sorts.Select(s => new
    {
        Id = s.Id, Name = s.Name, TimeOptionsAvailable = false, DefaultTimeOption = 0, GenresOptionsAvailable = false,
    }));

    private object GameEntry(Place p) => new
    {
        CreatorID = p.CreatorId, CreatorName = p.CreatorName, CreatorUrl = $"/users/{p.CreatorId}/profile",
        Plays = p.Visits, Price = 0, ProductID = 0, IsOwned = false, IsVotingEnabled = true,
        TotalUpVotes = p.UpVotes, TotalDownVotes = p.DownVotes, TotalBought = 0, UniverseID = p.Id,
        HasErrorOcurred = false, Name = p.Name, PlaceID = p.Id, PlayerCount = arbiter.PlayerCount(p.Id),
        ImageId = 0, GameDetailReferralUrl = $"/games/{p.Id}/{Slug(p.Name)}",
    };

    [HttpGet("games/list-json")]
    public async Task<IActionResult> List([FromQuery] string? sortFilter, [FromQuery(Name = "StartRows")] int startRows,
        [FromQuery(Name = "MaxRows")] int maxRows, [FromQuery] string? keyword)
    {
        var key = int.TryParse(sortFilter, out var id) ? Sorts.FirstOrDefault(s => s.Id == id).Key ?? "popular" : "popular";
        var list = await places.ListAsync(key, startRows, maxRows <= 0 ? 40 : maxRows, keyword);
        return Ok(list.Select(GameEntry));
    }

    [HttpGet("games/moreresultsuncached-json")]
    public async Task<IActionResult> MyLists([FromQuery] string? sortFilter, [FromQuery(Name = "StartRows")] int startRows,
        [FromQuery(Name = "MaxRows")] int maxRows)
    {
        var user = await HttpContext.UserAsync();
        if (user == null) return Ok(Array.Empty<object>());
        var count = maxRows <= 0 ? 40 : maxRows;
        var list = string.Equals(sortFilter, "MyFavorite", StringComparison.OrdinalIgnoreCase)
            ? await places.FavoritesAsync(user.Id, startRows, count)
            : await places.RecentAsync(user.Id, startRows, count);
        return Ok(list.Select(GameEntry));
    }

    [HttpGet("games/list-users-games-json")]
    public async Task<IActionResult> UserGames([FromQuery] int userid, [FromQuery] int startIndex, [FromQuery] int pageSize)
    {
        var list = await places.ByCreatorAsync(userid, startIndex, pageSize <= 0 ? 40 : pageSize);
        return Ok(new
        {
            Games = list.Select(p => new
            {
                PlaceID = p.Id, Name = p.Name, Description = p.Description, Visits = p.Visits, Thumbnail = Thumb(p.Id),
                CreatorID = p.CreatorId, CreatorName = p.CreatorName, PlayerCount = arbiter.PlayerCount(p.Id),
            }),
            TotalCount = list.Count,
        });
    }

    [HttpGet("Games/GetRecommendedGamesJson")]
    public async Task<IActionResult> Recommended([FromQuery] int currentPlaceId)
    {
        var list = (await places.ListAsync("popular", 0, 7)).Where(p => p.Id != currentPlaceId).Take(6);
        return Ok(list.Select(p => new
        {
            PlaceId = p.Id, GameName = p.Name, GameSeoUrl = $"/games/{p.Id}/{Slug(p.Name)}",
            Creator = new { CreatorName = p.CreatorName, CreatorTargetId = p.CreatorId, CreatorType = 0 },
            GameThumbnail = Thumb(p.Id), ImageId = 0,
        }));
    }

    // ---------------- one game ----------------

    [HttpGet("places/api-get-details")]
    public async Task<IActionResult> Details([FromQuery] int assetId)
    {
        var p = await places.GetAsync(assetId);
        if (p == null) return NotFound(new { error = "No such game." });
        var user = await HttpContext.UserAsync();
        return Ok(new
        {
            AssetId = p.Id, Name = p.Name, Description = p.Description, Created = Date(p.CreatedAt), Updated = Date(p.UpdatedAt),
            FavoritedCount = p.Favorites, Url = $"/games/{p.Id}/{Slug(p.Name)}", ReportAbuseUrl = $"/abusereport/asset?id={p.Id}",
            IsFavoritedByUser = user != null && await places.IsFavoriteAsync(user.Id, p.Id),
            IsCreatedByUser = user?.Id == p.CreatorId, VisitedCount = p.Visits, MaxPlayers = p.MaxPlayers,
            Builder = p.CreatorName, BuilderId = p.CreatorId, BuilderUrl = $"/users/{p.CreatorId}/profile",
            IsPlayable = true, ReasonProhibited = "None", ReasonProhibitedMessage = "None",
            IsBuildersClubOnly = false, IsCopyLocked = true, IsPersonalServer = false, IsPersonalServerOverlay = false,
            BuildersClubOverlay = (string?)null, PlayButtonType = "Play", AssetGenre = "All",
            AssetGenreViewModel = new { DisplayName = "All", Id = 0 }, OnlineCount = arbiter.PlayerCount(p.Id),
            UniverseId = p.Id, UniverseRootPlaceId = p.Id, TotalUpVotes = p.UpVotes, TotalDownVotes = p.DownVotes,
            UserVote = user == null ? null : await places.UserVoteAsync(user.Id, p.Id), OverridesDefaultAvatar = false,
        });
    }

    [HttpGet("places/icons/json")]
    public IActionResult Icon([FromQuery] int placeId) => Ok(new
    {
        Id = placeId, PlaceId = placeId, ImageId = 0, IconUrl = Placeholder, IconFinal = true, WikiUrl = "",
        ReleaseDate = "", IconUpdateSuccess = true, IconUpdateMessage = "",
    });

    [HttpGet("thumbnail/place-thumbnails")]
    public IActionResult Thumbnails([FromQuery] int placeId) => Ok(new
    {
        IsMobile = false, IsVideoAutoplayedOnReady = false, thumbnailCount = 1, thumbnails = new[] { Thumb(placeId) },
    });

    private object Thumb(int assetId) => new { AssetId = assetId, AssetTypeId = 1, AssetType = 1, Url = Placeholder, IsFinal = true, AssetHash = (string?)null };

    [HttpGet("PlaceItem/GameDetailsVotingPanelJson")]
    public async Task<IActionResult> Votes([FromQuery] int placeId)
    {
        var p = await places.GetAsync(placeId);
        var user = await HttpContext.UserAsync();
        return Ok(new { ShowVotes = true, VotingModel = await VotingModel(p, user) });
    }

    private async Task<object> VotingModel(Place? p, User? user) => new
    {
        ShowVotes = true, UpVotes = p?.UpVotes ?? 0, DownVotes = p?.DownVotes ?? 0, CanVote = user != null && p != null,
        UserVote = user == null || p == null ? null : await places.UserVoteAsync(user.Id, p.Id),
        ReasonForNotVoteable = user == null ? "InvalidAssetOrUser" : "",
    };

    [HttpPost("voting/vote")]
    public async Task<IActionResult> Vote([FromQuery] int assetId, [FromQuery] string? vote)
    {
        var user = await HttpContext.UserAsync();
        var p = await places.GetAsync(assetId);
        if (user == null || p == null) return Ok(new { Success = false, ModalType = "InvalidAssetOrUser" });
        bool? up = vote?.ToLowerInvariant() switch { "true" => true, "false" => false, _ => null };
        await places.VoteAsync(user.Id, p.Id, up);
        return Ok(new { Success = true, Model = await VotingModel(await places.GetAsync(p.Id), user) });
    }

    [HttpPost("favorite/toggle")]
    public async Task<IActionResult> Favorite([FromQuery(Name = "assetID")] int assetId)
    {
        var user = await HttpContext.UserAsync();
        if (user == null || await places.GetAsync(assetId) == null) return Ok(new { success = false, message = "Sign in first." });
        await places.ToggleFavoriteAsync(user.Id, assetId);
        return Ok(new { success = true, message = "" });
    }

    [HttpGet("badges/list-badges-for-place/json")]
    public IActionResult Badges([FromQuery] int placeId) => Ok(new { PlaceId = placeId, GameBadges = Array.Empty<object>() });

    [HttpGet("Games/GetGamePassesPaged")]
    public async Task<IActionResult> Passes([FromQuery] int placeId) => Ok(await NoItems(placeId));

    [HttpGet("Games/GetPlaceProductPromotions")]
    public async Task<IActionResult> Products([FromQuery] int placeId) => Ok(await NoItems(placeId));

    private async Task<object> NoItems(int placeId)
    {
        var p = await places.GetAsync(placeId);
        var user = await HttpContext.UserAsync();
        return new { PlaceId = placeId, totalItems = 0, IsViewerPlaceOwner = p != null && user?.Id == p.CreatorId, data = Array.Empty<object>() };
    }

    [HttpGet("Games/GetGameInstancesJson")]
    public IActionResult Instances([FromQuery] int placeId)
    {
        var jobs = arbiter.JobsFor(placeId);
        return Ok(new
        {
            PlaceId = placeId, TotalCollectionSize = jobs.Count, ShowShutdownAllButton = false,
            Collection = jobs.Select(j => new
            {
                PlaceId = placeId, Capacity = j.MaxPlayers, UserCanJoin = true, ServerIpAddress = "", Fps = 60, Guid = j.Id,
                JoinScript = "", ShowSlowGameMessage = false, Ping = 0,
                CurrentPlayers = j.Players.Select(id => new { Id = id, Username = "", Thumbnail = Thumb(id) }),
            }),
        });
    }

    // ---------------- thumbnails ----------------

    [HttpGet("asset-thumbnail/json")]
    public IActionResult AssetThumbnail() => Ok(new { Url = Placeholder, Final = true });

    // A player's rendered picture (Services/Avatars.cs), the same the site shows.
    private string AvatarOf(int userId) => userId > 0 ? $"{options.Base}/Thumbs/Avatar.ashx?userId={userId}" : Avatar;

    [HttpGet("avatar-thumbnail/json")]
    public IActionResult AvatarThumbnail([FromQuery] int userId) => Ok(new { Url = AvatarOf(userId), Final = true });

    [HttpGet("avatar-thumbnails")]
    public IActionResult OutfitThumbnail([FromQuery] int userId) => Ok(new { Url = AvatarOf(userId), Final = true });

    [HttpGet("Thumbs/Asset.ashx"), HttpGet("Thumbs/GameIcon.ashx")]
    // The picture itself, not a redirect to it: the console's image loader does not follow one.
    public IActionResult ThumbImage([FromServices] IWebHostEnvironment env) =>
        PhysicalFile(Path.Combine(env.WebRootPath, "img", "placeholder.png"), "image/png");

    [HttpGet("Thumbs/Avatar.ashx")]
    public async Task<IActionResult> AvatarImage([FromServices] Avatars avatars, [FromQuery] int userId)
    {
        if (userId <= 0 && int.TryParse(Request.Query["userid"], out var lower)) userId = lower;
        var kind = int.TryParse(Request.Query["width"], out var width) && width <= 150 ? AvatarKind.Headshot : AvatarKind.Avatar;
        return PhysicalFile(await avatars.PathAsync(userId, kind), "image/png");
    }

    // ---------------- people ----------------

    [HttpGet("friends/json")]
    public async Task<IActionResult> Friends([FromQuery] int userId, [FromQuery] int currentPage, [FromQuery] int pageSize, [FromQuery] int friendsType)
    {
        var all = await places.FriendsAsync(userId, requests: friendsType == 3);
        pageSize = pageSize <= 0 ? 50 : pageSize;
        var page = Math.Max(0, currentPage);
        return Ok(new
        {
            UserId = userId, TotalFriends = all.Count, CurrentPage = page, PageSize = pageSize,
            TotalPages = (all.Count + pageSize - 1) / pageSize,
            Friends = all.Skip(page * pageSize).Take(pageSize).Select(f => new
            {
                UserId = f.Id, Username = f.Username, AvatarUri = AvatarOf(f.Id), AvatarFinal = true, InvitationId = 0,
                FriendshipStatus = friendsType == 3 ? 3 : 1,
                OnlineStatus = new { LocationOrLastSeen = Online(f) ? "Online" : Date(f.LastOnline), ImageUrl = "", AlternateText = "" },
            }),
        });
    }

    private bool Online(Friend f) => arbiter.GameOf(f.Id) != null || DateTime.UtcNow - f.LastOnline.ToUniversalTime() < TimeSpan.FromMinutes(5);

    private object Presence(int id, DateTime lastOnline)
    {
        var game = arbiter.GameOf(id);
        var online = game != null || DateTime.UtcNow - lastOnline.ToUniversalTime() < TimeSpan.FromMinutes(5);
        return new
        {
            VisitorId = id, GameId = game?.Id, IsOnline = online, LastOnline = lastOnline.ToString("o"),
            LastLocation = game != null ? "Playing" : online ? "Website" : "Offline",
            LocationType = game != null ? 4 : online ? 2 : 0, PlaceId = game?.PlaceId,
        };
    }

    [HttpGet("users/{userId:int}/onlinestatus")]
    public async Task<IActionResult> OnlineStatus(int userId)
    {
        var u = await accounts.GetAsync(userId);
        return u == null ? NotFound() : Ok(Presence(u.Id, u.LastOnline));
    }

    [HttpPost("users/online-status")]
    public async Task<IActionResult> OnlineStatuses([FromBody] JsonElement ids)
    {
        var list = new List<object>();
        if (ids.ValueKind == JsonValueKind.Array)
            foreach (var e in ids.EnumerateArray())
                if (e.TryGetInt32(out var id) && await accounts.GetAsync(id) is { } u)
                    list.Add(Presence(u.Id, u.LastOnline));
        return Ok(new { UserPresences = list });
    }

    [HttpGet("my/friendsonline")]
    public async Task<IActionResult> FriendsOnline()
    {
        var user = await HttpContext.UserAsync();
        if (user == null) return Ok(Array.Empty<object>());
        return Ok((await places.FriendsAsync(user.Id)).Where(Online).Select(f => Presence(f.Id, f.LastOnline)));
    }

    // The console shell's friend list (ConsoleShell::fetchFriends), shaped like Xbox Live's for FriendsData.lua.
    [HttpGet("xboxlive/friends")]
    public async Task<IActionResult> XboxFriends()
    {
        var user = await HttpContext.UserAsync();
        if (user == null) return Unauthorized();
        var friends = await places.FriendsAsync(user.Id);
        return Ok(new
        {
            friends = friends.Select(f =>
            {
                var game = arbiter.GameOf(f.Id);
                return new
                {
                    xuid = f.Id, gamertag = f.Username, display = f.Username, robloxuid = f.Id,
                    status = Online(f) ? "Online" : "Offline",
                    rich = game == null ? Array.Empty<object>() : new object[]
                    {
                        new { timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), device = "Xbox360", title = "Optium", playing = true, presence = "Playing" },
                    },
                };
            }),
        });
    }

    // The 2016 CoreGui's player list and chat ask whom you blocked. Nobody yet: blocking is not built.
    [HttpGet("userblock/getblockedusers")]
    public IActionResult BlockedUsers() => Ok(new { success = true, userList = Array.Empty<int>(), total = 0 });

    // ---------------- money and things ----------------

    [HttpGet("currency/balance")]
    public async Task<IActionResult> Balance()
    {
        var user = await HttpContext.UserAsync();
        return user == null ? Unauthorized() : Ok(new { robux = user.Robux, tickets = user.Tickets });
    }

    [HttpGet("my/platform-currency-budget")]
    public async Task<IActionResult> Budget()
    {
        var user = await HttpContext.UserAsync();
        return user == null ? Unauthorized() : Ok(new { robux = user.Robux });
    }

    [HttpGet("ownership/hasasset")]
    public IActionResult HasAsset() => Content("false", "application/json");

    [HttpGet("users/inventory/list-json")]
    public IActionResult Inventory([FromQuery] int pageNumber) => Ok(new
    {
        IsValid = true, Data = new { TotalItems = 0, Start = 0, End = -1, Page = Math.Max(1, pageNumber), Items = Array.Empty<object>() },
    });

    [HttpGet("appearance/get-my-user-outfits")]
    public IActionResult Outfits() => Ok(new { data = Array.Empty<object>(), total = 0 });

    [HttpPost("appearance/wear-user-outfit"), HttpPost("appearance/set-clothing")]
    public IActionResult Wear() => Ok(new { success = true });

    [HttpGet("xbox/catalog/contents")]
    public IActionResult XboxCatalog() => Ok(new { Products = Array.Empty<object>() });

    [HttpGet("xbox/currently-wearing")]
    public IActionResult CurrentlyWearing() => Ok(new { assetId = 0 });

    // Nothing is for sale yet: the app shows the site's answer as the failure.
    [HttpPost("API/Item.ashx")]
    public async Task<IActionResult> Purchase([FromQuery] int productID, [FromQuery] int expectedPrice)
    {
        var user = await HttpContext.UserAsync();
        return Ok(new
        {
            statusCode = 500, title = "Not For Sale", errorMsg = "This item is not for sale.", showDivID = "TransactionFailureView",
            AssetID = 0, balanceAfterSale = user?.Robux ?? 0, currentPrice = expectedPrice, expectedPrice,
            expectedCurrency = 1, currentCurrency = 1, shortfallPrice = 0,
        });
    }

    [HttpPost("abusereport/v1"), HttpPost("AbuseReport/InGameChatHandler.ashx")]
    public IActionResult Report() => Ok(new { success = true });

    // The help and sign-up links the app opens (on a console there is no browser to show them).
    [HttpGet("help"), HttpGet("install/x360")]
    public IActionResult Help() => Redirect(options.Base + "/");
}
