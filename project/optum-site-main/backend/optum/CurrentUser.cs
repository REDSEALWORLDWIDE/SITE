using Optum.Data;

namespace Optum;

// Who the request is from: the .ROBLOSECURITY session cookie, looked up once per request.
public static class CurrentUser
{
    private const string Key = "optum.user";

    public static async Task<User?> UserAsync(this HttpContext context)
    {
        if (context.Items.TryGetValue(Key, out var cached)) return cached as User;
        var accounts = context.RequestServices.GetRequiredService<Accounts>();
        var user = await accounts.UserForSessionAsync(context.Request.Cookies[Accounts.CookieName]);
        context.Items[Key] = user;
        return user;
    }

    public static void SetSessionCookie(this HttpContext context, string token, OptumOptions options)
    {
        context.Response.Cookies.Append(Accounts.CookieName, token, CookieOptions(context, options, DateTimeOffset.UtcNow + Accounts.SessionLifetime));
        context.Items.Remove(Key);
    }

    public static void ClearSessionCookie(this HttpContext context, OptumOptions options)
    {
        context.Response.Cookies.Delete(Accounts.CookieName, CookieOptions(context, options, DateTimeOffset.UnixEpoch));
        context.Items[Key] = null;
    }

    // Not Secure: the Xbox 360 player has no TLS and reaches the site over plain HTTP.
    // HttpOnly keeps it from page scripts; SameSite=Lax from other sites' forms.
    private static CookieOptions CookieOptions(HttpContext context, OptumOptions options, DateTimeOffset expires)
    {
        var host = context.Request.Host.Host;
        var domain = options.CookieDomain;
        // A cookie for another domain would be refused: while testing on localhost there is none.
        if (string.IsNullOrEmpty(domain) || !(host.EndsWith(domain.TrimStart('.'), StringComparison.OrdinalIgnoreCase)))
            domain = null;
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = false,
            SameSite = SameSiteMode.Lax,
            Path = "/",
            Domain = domain,
            Expires = expires,
            IsEssential = true,
        };
    }
}
