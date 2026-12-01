using System.Threading.RateLimiting;
using Optum;
using Optum.Data;
using Optum.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<OptumOptions>(builder.Configuration.GetSection("Optum"));
builder.Services.Configure<RccOptions>(builder.Configuration.GetSection("Rcc"));

builder.Services.AddSingleton<Db>();
builder.Services.AddSingleton<Accounts>();
builder.Services.AddSingleton<Places>();
builder.Services.AddSingleton<Signer>();
builder.Services.AddSingleton<Arbiter>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<Arbiter>());
builder.Services.AddSingleton<Avatars>();

// JSON names exactly as written: the Xbox app's Lua reads keys case-sensitively (PlaceID, Name).
builder.Services.AddControllers().AddJsonOptions(o => o.JsonSerializerOptions.PropertyNamingPolicy = null);
builder.Services.AddOpenApi();

// Sign-up and sign-in: 10 a minute from one address. The console shows a 429 as "slow down".
// Behind Cloudflare the address is CF-Connecting-IP; locally, the connection's.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Request.Headers["CF-Connecting-IP"].FirstOrDefault() ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
});

var app = builder.Build();

await app.Services.GetRequiredService<Db>().EnsureSchemaAsync(app.Logger);

if (app.Environment.IsDevelopment())
    app.MapOpenApi();

// No HTTPS redirect: the Xbox 360 player has no TLS and must reach every route over plain HTTP.
app.UseStaticFiles();
// Who is signed in changes from one request to the next: nothing but assets and images may be kept.
app.Use(async (context, next) =>
{
    var path = context.Request.Path.Value ?? "";
    if (!path.StartsWith("/asset", StringComparison.OrdinalIgnoreCase) && !path.StartsWith("/img/", StringComparison.OrdinalIgnoreCase))
        context.Response.Headers.CacheControl = "no-store";
    await next();
});
app.UseRateLimiter();
app.MapControllers();

app.Run();
