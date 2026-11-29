using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Optum.Data;
using Optum.Services;

namespace Optum.Controllers;

// Assets (meshes, textures, sounds, models, places) and characters. An asset is a file
// AssetsFolder/<id>; one that is missing is fetched once from Optum:UpstreamAssetUrl and kept.
[ApiController]
public sealed class AssetController : ControllerBase
{
    private static readonly HttpClient Upstream = new() { Timeout = TimeSpan.FromSeconds(20) };
    private static readonly SemaphoreSlim Fetching = new(4);

    private readonly Accounts accounts;
    private readonly Places places;
    private readonly OptumOptions options;
    private readonly ILogger<AssetController> logger;

    public AssetController(Accounts accounts, Places places, IOptions<OptumOptions> options, ILogger<AssetController> logger)
    {
        this.accounts = accounts;
        this.places = places;
        this.options = options.Value;
        this.logger = logger;
    }

    private string PlacePath(int id) => Path.GetFullPath(Path.Combine(options.PlacesFolder, $"place-{id}.rbxl"));

    // RCC's place: the job script loads it with game:Load().
    [HttpGet("game/placefile.ashx")]
    public IActionResult PlaceFile([FromQuery] int placeId)
    {
        var file = PlacePath(placeId);
        if (!System.IO.File.Exists(file)) file = PlacePath(1); // a place with no file yet starts as the baseplate
        return System.IO.File.Exists(file) ? PhysicalFile(file, "application/octet-stream") : NotFound();
    }

    [HttpGet("asset"), HttpGet("v1/asset")]
    public async Task<IActionResult> Asset([FromQuery] long id, [FromQuery] long assetversionid)
    {
        var assetId = id > 0 ? id : assetversionid;
        if (assetId <= 0) return BadRequest();

        var local = Path.GetFullPath(Path.Combine(options.AssetsFolder, assetId.ToString()));
        if (System.IO.File.Exists(local)) return PhysicalFile(local, "application/octet-stream");

        if (string.IsNullOrEmpty(options.UpstreamAssetUrl)) return NotFound();
        await Fetching.WaitAsync();
        try
        {
            if (!System.IO.File.Exists(local))
            {
                using var response = await Upstream.GetAsync(options.UpstreamAssetUrl + assetId);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogInformation("asset {Id}: upstream answered {Status}", assetId, (int)response.StatusCode);
                    return NotFound();
                }
                var bytes = await response.Content.ReadAsByteArrayAsync();
                Directory.CreateDirectory(Path.GetDirectoryName(local)!);
                var temp = $"{local}.{Guid.NewGuid():N}.part"; // one per request: two at once for one asset clashed on a shared name
                await System.IO.File.WriteAllBytesAsync(temp, bytes);
                System.IO.File.Move(temp, local, overwrite: true);
            }
        }
        catch (Exception e)
        {
            logger.LogWarning("asset {Id}: upstream fetch failed: {Error}", assetId, e.Message);
            return NotFound();
        }
        finally
        {
            Fetching.Release();
        }
        return PhysicalFile(local, "application/octet-stream");
    }

    // The character: what it wears, as ';'-separated URLs. Body colours only, for now.
    [HttpGet("Asset/CharacterFetch.ashx")]
    public IActionResult CharacterFetch([FromQuery] int userId) =>
        Content($"{options.Base}/Asset/BodyColors.ashx?userId={userId}", "text/plain");

    [HttpGet("Asset/AvatarAccoutrements.ashx")]
    public IActionResult Accoutrements([FromQuery] int userId) => CharacterFetch(userId);

    // HeadColor, LeftArm, LeftLeg, RightArm, RightLeg, Torso: users.body_colors ("head,torso,larm,rarm,lleg,rleg").
    [HttpGet("Asset/BodyColors.ashx")]
    public async Task<IActionResult> BodyColors([FromQuery] int userId)
    {
        var user = userId > 0 ? await accounts.GetAsync(userId) : null;
        var c = (user?.BodyColors ?? "24,23,24,24,119,119").Split(',').Select(s => int.TryParse(s, out var n) ? n : 1).ToArray();
        if (c.Length < 6) c = new[] { 24, 23, 24, 24, 119, 119 };
        var xml = string.Join("\n",
            "<roblox xmlns:xmime=\"http://www.w3.org/2005/05/xmlmime\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" xsi:noNamespaceSchemaLocation=\"http://www.roblox.com/roblox.xsd\" version=\"4\">",
            "  <External>null</External>",
            "  <External>nil</External>",
            "  <Item class=\"BodyColors\">",
            "    <Properties>",
            $"      <int name=\"HeadColor\">{c[0]}</int>",
            $"      <int name=\"LeftArmColor\">{c[2]}</int>",
            $"      <int name=\"LeftLegColor\">{c[4]}</int>",
            "      <string name=\"Name\">Body Colors</string>",
            $"      <int name=\"RightArmColor\">{c[3]}</int>",
            $"      <int name=\"RightLegColor\">{c[5]}</int>",
            $"      <int name=\"TorsoColor\">{c[1]}</int>",
            "      <bool name=\"archivable\">true</bool>",
            "    </Properties>",
            "  </Item>",
            "</roblox>",
            "");
        return Content(xml, "text/xml");
    }

    // Where game servers report players coming and going (Resources/gameserver.lua). Only from this
    // machine: the game servers run here, and nobody else may move the counts.
    [HttpPost("gs/players/report")]
    public IActionResult PlayersReport([FromBody] PlayersReportBody body, [FromServices] Arbiter arbiter)
    {
        if (!FromThisMachine()) return Forbid();
        arbiter.Report(body.JobId ?? "", body.EventType ?? "", body.UserId, body.PlayerCount);
        return Ok(new { success = true });
    }

    public sealed record PlayersReportBody(string? JobId, int PlaceId, int UserId, string? EventType, int PlayerCount);

    private bool FromThisMachine()
    {
        var remote = HttpContext.Connection.RemoteIpAddress;
        return remote != null && System.Net.IPAddress.IsLoopback(remote)
            && !Request.Headers.ContainsKey("CF-Connecting-IP") && !Request.Headers.ContainsKey("X-Forwarded-For");
    }
}
