using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.CspReports;

public sealed class ReceiveCspReportHandler : IReceiveCspReportHandler
{
    private static readonly string[] ExtensionSchemes =
        ["chrome-extension:", "moz-extension:", "safari-web-extension:", "safari-extension:", "webkit-masked-url:"];

    private readonly ICspViolationSink _sink;

    public ReceiveCspReportHandler(ICspViolationSink sink)
    {
        _sink = sink;
    }

    public void Handle(string body)
    {
        foreach (var violation in CspReportParser.Parse(body).Where(v => !ComesFromABrowserExtension(v)))
            _sink.Report(violation);
    }

    private static bool ComesFromABrowserExtension(CspViolation violation) =>
        ExtensionSchemes.Any(scheme =>
            violation.BlockedUrl.StartsWith(scheme, StringComparison.OrdinalIgnoreCase)
            || violation.SourceFile.StartsWith(scheme, StringComparison.OrdinalIgnoreCase));
}
