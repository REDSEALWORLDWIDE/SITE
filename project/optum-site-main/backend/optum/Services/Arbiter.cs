using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Security;
using System.Text;
using Microsoft.Extensions.Options;

namespace Optum.Services;

public sealed class GameJob
{
    public required string Id { get; init; }
    public required int PlaceId { get; init; }
    public required int SoapPort { get; init; }
    public required int GamePort { get; init; }
    public int MaxPlayers { get; init; } = 12;
    public Process? Process { get; set; }
    public DateTime StartedAt { get; } = DateTime.UtcNow;
    public DateTime LastPing { get; set; } = DateTime.UtcNow;
    public bool Ready { get; set; }
    public bool Failed { get; set; }
    public int PlayerCount { get; set; }
    public ConcurrentDictionary<int, DateTime> PlayerIds { get; } = new();
    public IReadOnlyCollection<int> Players => PlayerIds.Keys.ToList();
    public Task? Starting { get; set; }
}

// The game servers: one RCCService process per running place, started on the first join and
// stopped once empty. RCC is driven over SOAP (HelloWorld, OpenJobEx, CloseJob) as the other
// backends for this engine do (gametest1's lib/arbiter.js); the job's script is
// Resources/gameserver.lua with start(placeId, port, url, jobId) appended.
public sealed class Arbiter : IHostedService, IDisposable
{
    private const string Ns = "http://roblox.com/";

    private readonly RccOptions rcc;
    private readonly ILogger<Arbiter> logger;
    private readonly string scriptTemplate;
    private readonly ConcurrentDictionary<string, GameJob> jobs = new();
    private readonly object portLock = new();
    private readonly HashSet<int> claimed = new();
    private readonly HttpClient soap = new() { Timeout = TimeSpan.FromSeconds(30) };
    private Timer? sweep;

    public Arbiter(IOptions<RccOptions> rcc, ILogger<Arbiter> logger, IWebHostEnvironment env)
    {
        this.rcc = rcc.Value;
        this.logger = logger;
        scriptTemplate = File.ReadAllText(Path.Combine(env.ContentRootPath, "Resources", "gameserver.lua")).TrimStart('﻿');
    }

    public bool Enabled => rcc.Enabled && File.Exists(rcc.Exe);
    public string MachineAddress => rcc.MachineAddress;

    public int PlayerCount(int placeId) => jobs.Values.Where(j => j.PlaceId == placeId && j.Ready).Sum(j => j.PlayerCount);
    public List<GameJob> JobsFor(int placeId) => jobs.Values.Where(j => j.PlaceId == placeId && j.Ready).ToList();
    public GameJob? Get(string id) => jobs.TryGetValue(id, out var j) ? j : null;
    public GameJob? GameOf(int userId) => jobs.Values.FirstOrDefault(j => j.PlayerIds.ContainsKey(userId));

    // A ready server with room, one that is starting, or a new one. Null when every port is taken.
    public GameJob? FindOrStart(int placeId, int maxPlayers)
    {
        lock (jobs)
        {
            var open = jobs.Values.Where(j => j.PlaceId == placeId && !j.Failed && j.PlayerCount < j.MaxPlayers)
                .OrderByDescending(j => j.Ready).FirstOrDefault();
            if (open != null) return open;

            var soapPort = Claim(rcc.SoapPortStart, rcc.SoapPortEnd, tcp: true);
            var gamePort = soapPort == 0 ? 0 : Claim(rcc.GamePortStart, rcc.GamePortEnd, tcp: false);
            if (soapPort == 0 || gamePort == 0)
            {
                Release(soapPort);
                logger.LogWarning("rcc: no free ports for place {Place}", placeId);
                return null;
            }

            var job = new GameJob
            {
                Id = Guid.NewGuid().ToString(), PlaceId = placeId, SoapPort = soapPort, GamePort = gamePort,
                MaxPlayers = Math.Clamp(maxPlayers, 1, 100),
            };
            jobs[job.Id] = job;
            job.Starting = Task.Run(() => StartAsync(job));
            return job;
        }
    }

    private async Task StartAsync(GameJob job)
    {
        try
        {
            var info = new ProcessStartInfo(rcc.Exe)
            {
                WorkingDirectory = string.IsNullOrEmpty(rcc.WorkingDir) ? Path.GetDirectoryName(rcc.Exe)! : rcc.WorkingDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            // As DooDooBlox starts this engine's RCC: it reads content\ next to the exe.
            info.ArgumentList.Add("-Console");
            info.ArgumentList.Add("-port");
            info.ArgumentList.Add(job.SoapPort.ToString());
            job.Process = Process.Start(info)!;
            job.Process.OutputDataReceived += (_, e) => { if (e.Data != null) logger.LogDebug("rcc {Job}: {Line}", job.Id[..8], e.Data); };
            job.Process.ErrorDataReceived += (_, e) => { if (e.Data != null) logger.LogDebug("rcc {Job}: {Line}", job.Id[..8], e.Data); };
            job.Process.BeginOutputReadLine();
            job.Process.BeginErrorReadLine();
            logger.LogInformation("rcc: place {Place} job {Job} starting (soap {Soap}, game {Game})", job.PlaceId, job.Id[..8], job.SoapPort, job.GamePort);

            var deadline = DateTime.UtcNow.AddSeconds(rcc.StartupTimeoutSeconds);
            while (!await HelloAsync(job))
            {
                if (job.Process.HasExited || DateTime.UtcNow > deadline) throw new Exception("RCC never answered HelloWorld");
                await Task.Delay(400);
            }

            var script = scriptTemplate + $"\n\nstart({job.PlaceId}, {job.GamePort}, \"{rcc.BackendUrl.TrimEnd('/')}\", \"{job.Id}\")\n";
            var body =
                "<ns1:OpenJobEx><ns1:job>" +
                $"<ns1:id>{job.Id}</ns1:id>" +
                $"<ns1:expirationInSeconds>{rcc.JobTimeoutMinutes * 60}</ns1:expirationInSeconds>" +
                "<ns1:category>1</ns1:category><ns1:cores>1</ns1:cores></ns1:job>" +
                "<ns1:script><ns1:name>GameStart</ns1:name>" +
                $"<ns1:script><![CDATA[{script.Replace("]]>", "]]]]><![CDATA[>")}]]></ns1:script>" +
                "</ns1:script></ns1:OpenJobEx>";
            var (status, answer) = await SoapAsync(job.SoapPort, "OpenJobEx", body, TimeSpan.FromSeconds(60));
            if (status != 200 || answer.Contains("Fault", StringComparison.OrdinalIgnoreCase))
                throw new Exception($"OpenJobEx answered {status}: {answer[..Math.Min(300, answer.Length)]}");

            // The game port is RCC's once it can no longer be bound here.
            deadline = DateTime.UtcNow.AddSeconds(30);
            while (UdpFree(job.GamePort))
            {
                if (job.Process.HasExited || DateTime.UtcNow > deadline) throw new Exception("the game port never opened");
                await Task.Delay(300);
            }

            job.LastPing = DateTime.UtcNow;
            job.Ready = true;
            logger.LogInformation("rcc: place {Place} job {Job} ready on udp {Port}", job.PlaceId, job.Id[..8], job.GamePort);
        }
        catch (Exception e)
        {
            logger.LogError("rcc: place {Place} job {Job} failed: {Error}", job.PlaceId, job.Id[..8], e.Message);
            job.Failed = true;
            Stop(job);
        }
    }

    // gs/players/report from the job's script: Join, Leave, a Ping with the count, or Close when
    // the script shuts the server (empty too long): its game port is gone, so the job goes too.
    public void Report(string jobId, string eventType, int userId, int playerCount)
    {
        if (!jobs.TryGetValue(jobId, out var job)) return;
        if (eventType.Equals("Close", StringComparison.OrdinalIgnoreCase))
        {
            logger.LogInformation("rcc: job {Job} (place {Place}) closed itself", job.Id[..8], job.PlaceId);
            Stop(job);
            return;
        }
        job.LastPing = DateTime.UtcNow;
        job.PlayerCount = Math.Max(0, playerCount);
        if (eventType.Equals("Join", StringComparison.OrdinalIgnoreCase) && userId > 0) job.PlayerIds[userId] = DateTime.UtcNow;
        if (eventType.Equals("Leave", StringComparison.OrdinalIgnoreCase)) job.PlayerIds.TryRemove(userId, out _);
    }

    private void Sweep(object? _)
    {
        foreach (var job in jobs.Values)
        {
            var gone = job.Process is { HasExited: true }
                || (job.Ready && DateTime.UtcNow - job.LastPing > TimeSpan.FromSeconds(90))
                || (job.Ready && UdpFree(job.GamePort)) // the server let its game port go
                || DateTime.UtcNow - job.StartedAt > TimeSpan.FromMinutes(rcc.JobTimeoutMinutes)
                || job.Failed;
            if (gone)
            {
                logger.LogInformation("rcc: job {Job} (place {Place}) ended", job.Id[..8], job.PlaceId);
                Stop(job);
            }
        }
    }

    private void Stop(GameJob job)
    {
        jobs.TryRemove(job.Id, out _);
        try
        {
            if (job.Process is { HasExited: false })
            {
                _ = SoapAsync(job.SoapPort, "CloseJob", $"<ns1:CloseJob><ns1:jobID>{job.Id}</ns1:jobID></ns1:CloseJob>", TimeSpan.FromSeconds(3));
                job.Process.Kill(entireProcessTree: true);
            }
        }
        catch { }
        Release(job.SoapPort);
        Release(job.GamePort);
    }

    // ---------------- rendering ----------------
    // Pictures (avatars, headshots) come from an RCC of their own, kept for the next one: a script
    // run with BatchJobEx returns ThumbnailGenerator:Click's PNG as base64. One at a time.
    private readonly SemaphoreSlim renderLock = new(1, 1);
    private GameJob? renderer;

    public async Task<byte[]?> RenderAsync(string script, TimeSpan timeout)
    {
        if (!Enabled) return null;
        await renderLock.WaitAsync();
        try
        {
            if (renderer?.Process is not { HasExited: false })
            {
                if (renderer != null) StopRenderer();
                var port = Claim(rcc.SoapPortStart, rcc.SoapPortEnd, tcp: true);
                if (port == 0) { logger.LogWarning("render: no free SOAP port"); return null; }
                renderer = new GameJob { Id = "render", PlaceId = 0, SoapPort = port, GamePort = 0 };
                renderer.Process = Process.Start(RccStartInfo(port))!;
                var deadline = DateTime.UtcNow.AddSeconds(rcc.StartupTimeoutSeconds);
                while (!await HelloAsync(renderer))
                {
                    if (renderer.Process.HasExited || DateTime.UtcNow > deadline)
                    {
                        logger.LogError("render: the RCC never answered HelloWorld");
                        StopRenderer();
                        return null;
                    }
                    await Task.Delay(400);
                }
                logger.LogInformation("render: RCC ready (soap {Port})", port);
            }

            var jobId = Guid.NewGuid().ToString();
            var body =
                "<ns1:BatchJobEx><ns1:job>" +
                $"<ns1:id>{jobId}</ns1:id><ns1:expirationInSeconds>{(int)timeout.TotalSeconds}</ns1:expirationInSeconds>" +
                "<ns1:category>0</ns1:category><ns1:cores>1</ns1:cores></ns1:job>" +
                "<ns1:script><ns1:name>Render</ns1:name>" +
                $"<ns1:script><![CDATA[{script.Replace("]]>", "]]]]><![CDATA[>")}]]></ns1:script>" +
                "</ns1:script></ns1:BatchJobEx>";
            var (status, answer) = await SoapAsync(renderer.SoapPort, "BatchJobEx", body, timeout + TimeSpan.FromSeconds(5));
            var value = System.Text.RegularExpressions.Regex.Match(answer, @"<(?:\w+:)?value>([A-Za-z0-9+/=\s]{100,})</(?:\w+:)?value>");
            if (status != 200 || !value.Success)
            {
                logger.LogWarning("render: BatchJobEx answered {Status}: {Answer}", status, answer[..Math.Min(300, answer.Length)]);
                return null;
            }
            return Convert.FromBase64String(value.Groups[1].Value);
        }
        catch (Exception e)
        {
            logger.LogWarning("render: {Error}", e.Message);
            StopRenderer(); // a stuck renderer is started again for the next picture
            return null;
        }
        finally
        {
            renderLock.Release();
        }
    }

    private void StopRenderer()
    {
        if (renderer == null) return;
        try { if (renderer.Process is { HasExited: false }) renderer.Process.Kill(entireProcessTree: true); } catch { }
        Release(renderer.SoapPort);
        renderer = null;
    }

    private ProcessStartInfo RccStartInfo(int soapPort)
    {
        var info = new ProcessStartInfo(rcc.Exe)
        {
            WorkingDirectory = string.IsNullOrEmpty(rcc.WorkingDir) ? Path.GetDirectoryName(rcc.Exe)! : rcc.WorkingDir,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        info.ArgumentList.Add("-Console");
        info.ArgumentList.Add("-port");
        info.ArgumentList.Add(soapPort.ToString());
        return info;
    }

    private async Task<bool> HelloAsync(GameJob job)
    {
        try
        {
            var (status, answer) = await SoapAsync(job.SoapPort, "HelloWorld", "<ns1:HelloWorld/>", TimeSpan.FromSeconds(3));
            return status == 200 && answer.Contains("Hello", StringComparison.OrdinalIgnoreCase);
        }
        catch { return false; }
    }

    private async Task<(int Status, string Body)> SoapAsync(int port, string method, string bodyXml, TimeSpan timeout)
    {
        var envelope = "<?xml version=\"1.0\" encoding=\"utf-8\"?>" +
            $"<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\" xmlns:ns1=\"{Ns}\">" +
            $"<soap:Body>{bodyXml}</soap:Body></soap:Envelope>";
        using var request = new HttpRequestMessage(HttpMethod.Post, $"http://127.0.0.1:{port}/")
        {
            Content = new StringContent(envelope, Encoding.UTF8, "text/xml"),
        };
        request.Headers.TryAddWithoutValidation("SOAPAction", $"\"{Ns}{method}\"");
        using var cts = new CancellationTokenSource(timeout);
        using var response = await soap.SendAsync(request, cts.Token);
        return ((int)response.StatusCode, await response.Content.ReadAsStringAsync(cts.Token));
    }

    private int Claim(int start, int end, bool tcp)
    {
        lock (portLock)
        {
            for (var p = start; p <= end; p++)
            {
                if (claimed.Contains(p)) continue;
                if (tcp ? !TcpFree(p) : !UdpFree(p)) continue;
                claimed.Add(p);
                return p;
            }
            return 0;
        }
    }

    private void Release(int port)
    {
        if (port == 0) return;
        lock (portLock) claimed.Remove(port);
    }

    private static bool TcpFree(int port)
    {
        try { var l = new TcpListener(IPAddress.Any, port); l.Start(); l.Stop(); return true; }
        catch (SocketException) { return false; }
    }

    private static bool UdpFree(int port)
    {
        try { using var u = new UdpClient(new IPEndPoint(IPAddress.Any, port)); return true; }
        catch (SocketException) { return false; }
    }

    public Task StartAsync(CancellationToken ct)
    {
        if (!Enabled) logger.LogWarning("rcc: no game servers - Rcc:Exe is not set or not found ({Exe})", rcc.Exe);
        sweep = new Timer(Sweep, null, TimeSpan.FromSeconds(15), TimeSpan.FromSeconds(15));
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken ct)
    {
        sweep?.Dispose();
        foreach (var job in jobs.Values) Stop(job);
        StopRenderer();
        return Task.CompletedTask;
    }

    public void Dispose()
    {
        sweep?.Dispose();
        soap.Dispose();
    }

    public static string XmlEscape(string s) => SecurityElement.Escape(s) ?? "";
}
