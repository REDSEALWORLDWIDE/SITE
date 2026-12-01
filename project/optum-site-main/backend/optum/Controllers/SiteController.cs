using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Npgsql;
using Optum.Data;

namespace Optum.Controllers;

// What only the site's pages ask for (the rest they share with the Xbox app: games/list-json,
// places/api-get-details, voting/vote, favorite/toggle, friends/json ...).
[ApiController]
public sealed class SiteController : ControllerBase
{
    private readonly Db db;
    private readonly OptumOptions options;

    public SiteController(Db db, IOptions<OptumOptions> options)
    {
        this.db = db;
        this.options = options.Value;
    }

    public sealed record NewGame(string? Name, string? Description);

    // A new game starts as the baseplate (game/placefile.ashx serves place 1's file until it has its own).
    [HttpPost("api/games"), EnableRateLimiting("auth")]
    public async Task<IActionResult> Create([FromBody] NewGame body)
    {
        var user = await HttpContext.UserAsync();
        if (user == null) return Unauthorized(new { error = "Sign in first." });

        var name = (body.Name ?? "").Trim();
        var description = (body.Description ?? "").Trim();
        if (name.Length is < 1 or > 50) return BadRequest(new { error = "A game's name is 1 to 50 characters." });
        if (description.Length > 1000) return BadRequest(new { error = "The description is at most 1000 characters." });

        await using var conn = await db.OpenAsync();
        await using (var count = new NpgsqlCommand("SELECT count(*) FROM places WHERE creator_id = @u", conn))
        {
            count.Parameters.AddWithValue("u", user.Id);
            if ((long)(await count.ExecuteScalarAsync())! >= 25)
                return BadRequest(new { error = "You can have up to 25 games." });
        }
        await using var cmd = new NpgsqlCommand(
            "INSERT INTO places (creator_id, name, description) VALUES (@u, @n, @d) RETURNING id", conn);
        cmd.Parameters.AddWithValue("u", user.Id);
        cmd.Parameters.AddWithValue("n", name);
        cmd.Parameters.AddWithValue("d", description);
        var id = (int)(await cmd.ExecuteScalarAsync())!;
        return Ok(new { id, name });
    }

    // Files offered on the Download page: Data/downloads/* (the Xbox 360 package, ...).
    private string DownloadsFolder => Path.GetFullPath(Path.Combine(Path.GetDirectoryName(options.PlacesFolder.TrimEnd('/', '\\')) ?? "Data", "downloads"));

    [HttpGet("api/downloads")]
    public IActionResult Downloads()
    {
        if (!Directory.Exists(DownloadsFolder)) return Ok(Array.Empty<object>());
        return Ok(new DirectoryInfo(DownloadsFolder).GetFiles()
            .Where(f => !f.Name.StartsWith('.'))
            .OrderBy(f => f.Name)
            .Select(f => new { name = f.Name, size = f.Length, updated = f.LastWriteTimeUtc, url = "/downloads/" + Uri.EscapeDataString(f.Name) }));
    }

    [HttpGet("downloads/{file}")]
    public IActionResult Download(string file)
    {
        var path = Path.Combine(DownloadsFolder, Path.GetFileName(file));
        return System.IO.File.Exists(path)
            ? PhysicalFile(path, "application/octet-stream", Path.GetFileName(path))
            : NotFound();
    }
}
