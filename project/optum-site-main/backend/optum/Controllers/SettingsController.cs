using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Optum.Data;
using Optum.Services;

namespace Optum.Controllers;

// The signed-in player's settings page: the profile's About text, the avatar's body colours, the password.
[ApiController]
public sealed class SettingsController : ControllerBase
{
    private readonly Accounts accounts;

    public SettingsController(Accounts accounts) => this.accounts = accounts;

    public sealed record BlurbBody(string? Blurb);
    public sealed record ColorsBody(int[]? Colors);
    public sealed record PasswordBody(string? Current, string? Next);

    [HttpGet("api/settings")]
    public async Task<IActionResult> Get()
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        return new JsonResult(new
        {
            id = me.Id,
            username = me.Username,
            createdAt = me.CreatedAt,
            blurb = me.Blurb,
            maxBlurb = Accounts.MaxBlurb,
            bodyColors = Avatars.NormalizeColors(me.BodyColors),
            palette = Avatars.Palette,
        }, UsersController.CamelCase);
    }

    [HttpPut("api/settings/blurb")]
    public async Task<IActionResult> Blurb([FromBody] BlurbBody body)
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        var blurb = (body.Blurb ?? "").Replace("\r\n", "\n").Trim();
        if (blurb.Length > Accounts.MaxBlurb) return BadRequest(new { error = $"About is at most {Accounts.MaxBlurb} characters." });
        await accounts.SetBlurbAsync(me.Id, blurb);
        return new JsonResult(new { blurb }, UsersController.CamelCase);
    }

    [HttpPut("api/settings/body-colors")]
    public async Task<IActionResult> BodyColors([FromBody] ColorsBody body)
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        var colors = body.Colors;
        if (colors == null || colors.Length != 6 || !colors.All(Avatars.Palette.Contains))
            return BadRequest(new { error = "Pick six colours from the palette." });
        await accounts.SetBodyColorsAsync(me.Id, colors);
        var updated = me with { BodyColors = string.Join(",", colors) };
        return new JsonResult(new
        {
            bodyColors = colors,
            avatar = $"/api/users/{me.Id}/avatar?v={UsersController.Version(updated)}",
            headshot = $"/api/users/{me.Id}/headshot?v={UsersController.Version(updated)}",
        }, UsersController.CamelCase);
    }

    [HttpPost("api/settings/password"), EnableRateLimiting("auth")]
    public async Task<IActionResult> Password([FromBody] PasswordBody body)
    {
        var me = await HttpContext.UserAsync();
        if (me == null) return Unauthorized(new { error = "Sign in first." });
        var (ok, error) = await accounts.ChangePasswordAsync(me, body.Current ?? "", body.Next ?? "", Request.Cookies[Accounts.CookieName]);
        return ok ? new JsonResult(new { ok = true }, UsersController.CamelCase) : BadRequest(new { error });
    }
}
