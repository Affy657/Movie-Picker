using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CspReports;
using Sentry;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class SentryCspViolationSink : ICspViolationSink
{
    private const string Message = "Content security policy violation";

    private readonly IHub _hub;

    public SentryCspViolationSink(IHub hub)
    {
        _hub = hub;
    }

    public void Report(CspViolation violation) => _hub.CaptureEvent(ToEvent(violation));

    public static SentryEvent ToEvent(CspViolation violation)
    {
        var blocked = BlockedSource(violation.BlockedUrl);
        var sentryEvent = new SentryEvent
        {
            Message = new SentryMessage { Message = Message, Formatted = Message },
            Level = SentryLevel.Warning,
            Logger = "csp",
            Fingerprint = ["csp", violation.EffectiveDirective, blocked],
        };
        sentryEvent.SetTag("csp.directive", violation.EffectiveDirective);
        sentryEvent.SetTag("csp.disposition", violation.Disposition);
        sentryEvent.SetTag("csp.blocked", blocked);
        sentryEvent.SetExtra("csp.document_url", SensitiveQueryRedaction.RedactUrl(violation.DocumentUrl));
        sentryEvent.SetExtra("csp.referrer", SensitiveQueryRedaction.RedactUrl(violation.Referrer));
        sentryEvent.SetExtra("csp.blocked_url", SensitiveQueryRedaction.RedactUrl(violation.BlockedUrl));
        sentryEvent.SetExtra("csp.source_file", SensitiveQueryRedaction.RedactUrl(violation.SourceFile));
        sentryEvent.SetExtra("csp.line", violation.LineNumber);
        sentryEvent.SetExtra("csp.column", violation.ColumnNumber);
        sentryEvent.SetExtra("csp.sample", violation.Sample);
        return sentryEvent;
    }

    private static string BlockedSource(string blockedUrl) =>
        Uri.TryCreate(blockedUrl, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https"
            ? uri.GetLeftPart(UriPartial.Authority)
            : blockedUrl;
}
