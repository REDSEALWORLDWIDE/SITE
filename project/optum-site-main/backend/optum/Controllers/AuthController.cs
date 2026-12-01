using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Optum.Data;

namespace Optum.Controllers;

// Signing up and in: the site's JSON API (/api/auth/*) and the Xbox 360 player's console shell
// (session/v1, login/v1, logout/v1 - Linux/ConsoleShell.cpp). Both set the same session cookie,
// which every game after it uses.
[ApiController]
public sealed class AuthController : ControllerBase
{
    private readonly Accounts accounts;
    private readonly OptumOptions options;

    public AuthController(Accounts accounts, IOptions<OptumOptions> options)
    {
        this.accounts = accounts;
        this.options = options.Value;
    }

    public sealed record Credentials(string? Username, string? Password);

    private object Me(User u) => new { id = u.Id, username = u.Username, robux = u.Robux, tickets = u.Tickets, isAdmin = u.IsAdmin };

    // ---------------- the site ----------------

    [HttpPost("api/auth/signup"), EnableRateLimiting("auth")]
    public async Task<IActionResult> SignUp([FromBody] Credentials body)
    {
        var username = (body.Username ?? "").Trim();
        var password = body.Password ?? "";
        var problem = Accounts.UsernameProblem(username) ?? Accounts.PasswordProblem(password, username);
        if (problem != null) return BadRequest(new { error = problem });

        var (result, user) = await accounts.SignUpAsync(username, password);
        if (result == SignUpResult.Taken) return Conflict(new { error = "That username is taken." });
        if (user == null) return BadRequest(new { error = "Sign-up failed." });

        HttpContext.SetSessionCookie(await accounts.CreateSessionAsync(user.Id, "site"), options);
        return Ok(Me(user));
    }

    [HttpPost("api/auth/login"), EnableRateLimiting("auth")]
    public async Task<IActionResult> LogIn([FromBody] Credentials body)
    {
        var (result, user) = await accounts.LogInAsync(body.Username ?? "", body.Password ?? "");
        if (result == LogInResult.Banned) return StatusCode(403, new { error = "This account is banned." });
        if (user == null) return BadRequest(new { error = "Wrong username or password." });

        HttpContext.SetSessionCookie(await accounts.CreateSessionAsync(user.Id, "site"), options);
        return Ok(Me(user));
    }

    [HttpPost("api/auth/logout")]
    public async Task<IActionResult> LogOut()
    {
        await accounts.EndSessionAsync(Request.Cookies[Accounts.CookieName]);
        HttpContext.ClearSessionCookie(options);
        return Ok(new { success = true });
    }

    [HttpGet("api/auth/me")]
    public async Task<IActionResult> Current()
    {
        var user = await HttpContext.UserAsync();
        return user == null ? Unauthorized(new { error = "Not signed in." }) : Ok(Me(user));
    }

    // ---------------- the Xbox 360 player ----------------

    // 200 {id, username} signed in; 401 shows the app's sign-in screen.
    [HttpGet("session/v1")]
    public async Task<IActionResult> Session()
    {
        var user = await HttpContext.UserAsync();
        return user == null ? Unauthorized(new { error = "Not signed in." }) : Ok(new { id = user.Id, username = user.Username });
    }

    // A form (username, password). The shell reads the status: 200 signed in (it then asks session/v1),
    // 400 wrong password, 403 banned, 429 slow down.
    [HttpPost("login/v1"), EnableRateLimiting("auth")]
    public async Task<IActionResult> ConsoleLogIn([FromForm] string? username, [FromForm] string? password)
    {
        var (result, user) = await accounts.LogInAsync(username ?? "", password ?? "");
        if (result == LogInResult.Banned) return StatusCode(403, new { error = "This account is banned." });
        if (user == null) return BadRequest(new { error = "Wrong username or password." });

        HttpContext.SetSessionCookie(await accounts.CreateSessionAsync(user.Id, "xbox360"), options);
        return Ok(new { id = user.Id, username = user.Username });
    }

    [HttpPost("logout/v1")]
    public async Task<IActionResult> ConsoleLogOut()
    {
        await accounts.EndSessionAsync(Request.Cookies[Accounts.CookieName]);
        HttpContext.ClearSessionCookie(options);
        return Ok(new { success = true });
    }
}
