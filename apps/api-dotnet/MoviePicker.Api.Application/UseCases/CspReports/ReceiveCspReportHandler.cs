using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.CspReports;

public sealed class ReceiveCspReportHandler : IReceiveCspReportHandler
{
    private static readonly string[] ExtensionSchemes =
        ["chrome-extension:", "moz-extension:", "safari-web-extension:", "safari-extension:", "webkit-masked-url:", "sandbox eval code"];

    private const string InAppBrowserScriptOrigin = "https://connect.facebook.net/";

    private readonly ICspViolationSink _sink;

    public ReceiveCspReportHandler(ICspViolationSink sink)
    {
        _sink = sink;
    }

    public void Handle(string body)
    {
        foreach (var violation in CspReportParser.Parse(body).Where(v => !IsInjectedByTheBrowser(v)))
            _sink.Report(violation);
    }

    private static bool IsInjectedByTheBrowser(CspViolation violation) =>
        ComesFromABrowserExtension(violation) || IsTheScriptOfAnInAppBrowser(violation.BlockedUrl);

    private static bool IsTheScriptOfAnInAppBrowser(string blockedUrl) =>
        (blockedUrl + "/").StartsWith(InAppBrowserScriptOrigin, StringComparison.OrdinalIgnoreCase);

    private static bool ComesFromABrowserExtension(CspViolation violation) =>
        ExtensionSchemes.Any(scheme =>
            violation.BlockedUrl.StartsWith(scheme, StringComparison.OrdinalIgnoreCase)
            || violation.SourceFile.StartsWith(scheme, StringComparison.OrdinalIgnoreCase));
}
