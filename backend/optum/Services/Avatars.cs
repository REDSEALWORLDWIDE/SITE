using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Optum.Data;

namespace Optum.Services;

public enum AvatarKind { Avatar, Headshot }

// Players' pictures: the full body (420x420) and the head (150x150), drawn by an RCC
// (Arbiter.RenderAsync with Resources/render-*.lua) and kept in wwwroot/img/avatars, named by the
// body colours they show, so a change of colours draws a new one and the old stays valid until then.
public sealed class Avatars
{
    private readonly Arbiter arbiter;
    private readonly Accounts accounts;
    private readonly RccOptions rcc;
    private readonly ILogger<Avatars> logger;
    private readonly string folder;
    private readonly string fallbackFolder;
    private readonly Dictionary<AvatarKind, string> scripts;
    private readonly ConcurrentDictionary<string, Task<string?>> rendering = new();

    public Avatars(Arbiter arbiter, Accounts accounts, IOptions<RccOptions> rcc, ILogger<Avatars> logger, IWebHostEnvironment env)
    {
        this.arbiter = arbiter;
        this.accounts = accounts;
        this.rcc = rcc.Value;
        this.logger = logger;
        folder = Path.Combine(env.WebRootPath, "img", "avatars");
        fallbackFolder = Path.Combine(env.WebRootPath, "img");
        Directory.CreateDirectory(folder);
        scripts = new()
        {
            [AvatarKind.Avatar] = File.ReadAllText(Path.Combine(env.ContentRootPath, "Resources", "render-avatar.lua")),
            [AvatarKind.Headshot] = File.ReadAllText(Path.Combine(env.ContentRootPath, "Resources", "render-headshot.lua")),
        };
    }

    public static (int X, int Y) Size(AvatarKind kind) => kind == AvatarKind.Avatar ? (420, 420) : (150, 150);

    // The picture's file: drawn now if it has not been (a few seconds the first time), or the
    // placeholder when the renderer is not there.
    public async Task<string> PathAsync(int userId, AvatarKind kind)
    {
        var user = await accounts.GetAsync(userId);
        if (user == null) return Fallback(kind);

        var colors = NormalizeColors(user.BodyColors);
        var name = $"{user.Id}-{kind.ToString().ToLowerInvariant()}-{Hash(string.Join(",", colors))}.png";
        var path = Path.Combine(folder, name);
        if (File.Exists(path)) return path;

        var drawn = await rendering.GetOrAdd(name, _ => RenderAsync(user.Id, kind, colors, path));
        rendering.TryRemove(name, out _);
        return drawn ?? Fallback(kind);
    }

    private async Task<string?> RenderAsync(int userId, AvatarKind kind, int[] colors, string path)
    {
        var (x, y) = Size(kind);
        var script = scripts[kind]
            .Replace("{{BaseUrl}}", rcc.BackendUrl.TrimEnd('/'))
            .Replace("{{UserId}}", userId.ToString())
            .Replace("{{HeadColor}}", colors[0].ToString()).Replace("{{TorsoColor}}", colors[1].ToString())
            .Replace("{{LeftArmColor}}", colors[2].ToString()).Replace("{{RightArmColor}}", colors[3].ToString())
            .Replace("{{LeftLegColor}}", colors[4].ToString()).Replace("{{RightLegColor}}", colors[5].ToString())
            .Replace("{{X}}", x.ToString()).Replace("{{Y}}", y.ToString());

        var started = DateTime.UtcNow;
        var png = await arbiter.RenderAsync(script, TimeSpan.FromSeconds(60));
        if (png == null || png.Length < 8 || png[1] != (byte)'P') return null;

        var temp = $"{path}.{Guid.NewGuid():N}.part";
        await File.WriteAllBytesAsync(temp, png);
        File.Move(temp, path, overwrite: true);
        // Older pictures of the same player and kind go: only the colours shown now are kept.
        foreach (var old in Directory.GetFiles(folder, $"{userId}-{kind.ToString().ToLowerInvariant()}-*.png"))
            if (!string.Equals(old, path, StringComparison.OrdinalIgnoreCase)) { try { File.Delete(old); } catch { } }
        logger.LogInformation("render: {Kind} of user {User} in {Ms} ms", kind, userId, (int)(DateTime.UtcNow - started).TotalMilliseconds);
        return path;
    }

    private string Fallback(AvatarKind kind) => Path.Combine(fallbackFolder, "avatar.png");

    // head, torso, left arm, right arm, left leg, right leg (users.body_colors).
    public static readonly int[] DefaultColors = { 24, 23, 24, 24, 119, 119 };

    public static int[] NormalizeColors(string? stored)
    {
        var parts = (stored ?? "").Split(',').Select(s => int.TryParse(s, out var n) ? n : -1).ToArray();
        return parts.Length == 6 && parts.All(IsBrickColor) ? parts : (int[])DefaultColors.Clone();
    }

    // The palette the site offers (BrickColor numbers, as the 2016 avatar editor's).
    public static readonly int[] Palette =
    {
        1, 208, 194, 199, 26, 21, 24, 226, 23, 107, 102, 11, 45, 135, 106, 105, 141, 28, 37, 119,
        29, 151, 38, 192, 104, 9, 101, 5, 153, 217, 18, 125, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008,
    };

    public static bool IsBrickColor(int id) => Palette.Contains(id) || (id >= 1 && id <= 1032);

    private static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)))[..10].ToLowerInvariant();
}
