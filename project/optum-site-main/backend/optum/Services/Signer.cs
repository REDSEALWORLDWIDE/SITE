using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace Optum.Services;

// Join scripts, place info and client tickets carry an RSA signature (SHA-1, as this engine checks
// them). With no key configured (Optum:SigningKeyPath) they carry an empty one: the Xbox 360 player
// does not check signatures, and game servers let unsigned tickets in (DFFlag IgnoreInvalidTicket).
public sealed class Signer
{
    private readonly RSA? key;

    public Signer(IOptions<OptumOptions> options, ILogger<Signer> logger)
    {
        var path = options.Value.SigningKeyPath;
        if (string.IsNullOrWhiteSpace(path)) return;
        try
        {
            key = RSA.Create();
            key.ImportFromPem(File.ReadAllText(path));
        }
        catch (Exception e)
        {
            logger.LogError("Signing key {Path} could not be read: {Error}", path, e.Message);
            key = null;
        }
    }

    public string Sign(string data) => key == null ? ""
        : Convert.ToBase64String(key.SignData(Encoding.UTF8.GetBytes(data), HashAlgorithmName.SHA1, RSASignaturePadding.Pkcs1));

    // A signature line, then the JSON the client configures itself from.
    public string SignJoinScript(string json) => "--rbxsig%" + Sign("\r\n" + json) + "%\r\n" + json;

    // A Lua script RCC loads with loadfile().
    public string SignScript(string script) => "--rbxsig%" + Sign(script) + "%" + script;

    // DateTime.Now.ToString("M/d/yyyy h:mm:ss tt"); full and identity signatures, as RCC splits them.
    public string ClientTicket(int userId, string userName, string appearanceUrl, string jobId)
    {
        var timestamp = DateTime.Now.ToString("M/d/yyyy h:mm:ss tt", System.Globalization.CultureInfo.InvariantCulture);
        var full = string.Join("\n", userId, userName, appearanceUrl, jobId, timestamp);
        var identity = string.Join("\n", userId, jobId, timestamp);
        return string.Join(";", timestamp, Sign(full), Sign(identity));
    }
}
