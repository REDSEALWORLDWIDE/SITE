namespace Optum;

// "Optum" in appsettings.json.
public sealed class OptumOptions
{
    public string BaseUrl { get; set; } = "http://www.optum.wtf";
    public string CookieDomain { get; set; } = "";
    public string PlacesFolder { get; set; } = "Data/places";
    public string AssetsFolder { get; set; } = "Data/assets";
    public string UpstreamAssetUrl { get; set; } = "";
    public string SigningKeyPath { get; set; } = "";

    public string Base => BaseUrl.TrimEnd('/');
}

// "Rcc" in appsettings.json.
public sealed class RccOptions
{
    public bool Enabled { get; set; } = true;
    public string Exe { get; set; } = "";
    public string WorkingDir { get; set; } = "";
    public string MachineAddress { get; set; } = "127.0.0.1";
    public string BackendUrl { get; set; } = "http://127.0.0.1:5026";
    public int SoapPortStart { get; set; } = 49800;
    public int SoapPortEnd { get; set; } = 49820;
    public int GamePortStart { get; set; } = 53640;
    public int GamePortEnd { get; set; } = 53660;
    public int StartupTimeoutSeconds { get; set; } = 180;
    public int JobTimeoutMinutes { get; set; } = 60;
}
