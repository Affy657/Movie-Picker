using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CspReports;
using Sentry;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class SentryCspViolationSink : ICspViolationSink
{
    public static readonly TimeSpan Window = TimeSpan.FromHours(1);

    private const string Message = "Content security policy violation";
    private const string Other = "other";
    private const string WebAddress = "url";

    private static readonly HashSet<string> KnownDirectives = new(StringComparer.Ordinal)
    {
        "base-uri", "child-src", "connect-src", "default-src", "fenced-frame-src", "font-src", "form-action",
        "frame-ancestors", "frame-src", "img-src", "manifest-src", "media-src", "object-src", "require-trusted-types-for",
        "script-src", "script-src-attr", "script-src-elem", "style-src", "style-src-attr", "style-src-elem",
        "trusted-types", "worker-src",
    };

    private static readonly HashSet<string> BlockedKeywords = new(StringComparer.Ordinal)
    {
        "inline", "eval", "wasm-eval", "data", "blob", "trusted-types-policy", "trusted-types-sink",
    };

    private readonly IHub _hub;
    private readonly TimeProvider _clock;
    private readonly Dictionary<string, DateTimeOffset> _lastCaptureByIssue = new(StringComparer.Ordinal);

    public SentryCspViolationSink(IHub hub, TimeProvider clock)
    {
        _hub = hub;
        _clock = clock;
    }

    public void Report(CspViolation violation)
    {
        var sentryEvent = ToEvent(violation);
        var issue = string.Join('|', sentryEvent.Fingerprint);
        var now = _clock.GetUtcNow();
        if (ClaimCapture(issue, now))
            _hub.CaptureEvent(sentryEvent);
    }

    private bool ClaimCapture(string issue, DateTimeOffset now)
    {
        lock (_lastCaptureByIssue)
        {
            if (_lastCaptureByIssue.TryGetValue(issue, out var last) && now - last < Window)
                return false;
            _lastCaptureByIssue[issue] = now;
            return true;
        }
    }

    public static SentryEvent ToEvent(CspViolation violation)
    {
        var directive = KnownDirectives.Contains(violation.EffectiveDirective) ? violation.EffectiveDirective : Other;
        var blockedKind = BlockedKind(violation.BlockedUrl);
        var sentryEvent = new SentryEvent
        {
            Message = new SentryMessage { Message = Message, Formatted = Message },
            Level = SentryLevel.Warning,
            Logger = "csp",
            Fingerprint = ["csp", directive, blockedKind],
        };
        sentryEvent.SetTag("csp.directive", directive);
        sentryEvent.SetTag("csp.disposition", violation.Disposition is "report" or "enforce" ? violation.Disposition : Other);
        sentryEvent.SetTag("csp.blocked", blockedKind == WebAddress ? WebOrigin(violation.BlockedUrl) : blockedKind);
        sentryEvent.SetExtra("csp.document_url", SensitiveQueryRedaction.RedactUrl(violation.DocumentUrl));
        sentryEvent.SetExtra("csp.referrer", SensitiveQueryRedaction.RedactUrl(violation.Referrer));
        sentryEvent.SetExtra(
            "csp.blocked_url",
            blockedKind == Other ? Other : SensitiveQueryRedaction.RedactUrl(violation.BlockedUrl));
        sentryEvent.SetExtra("csp.source_file", SensitiveQueryRedaction.RedactUrl(violation.SourceFile));
        sentryEvent.SetExtra("csp.line", violation.LineNumber);
        sentryEvent.SetExtra("csp.column", violation.ColumnNumber);
        if (directive.StartsWith("style-src", StringComparison.Ordinal))
            sentryEvent.SetExtra("csp.sample", violation.Sample);
        return sentryEvent;
    }

    private static string BlockedKind(string blockedUrl)
    {
        if (BlockedKeywords.Contains(blockedUrl))
            return blockedUrl;
        return WebAddressOf(blockedUrl) is null ? Other : WebAddress;
    }

    private static Uri? WebAddressOf(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https" ? uri : null;

    private static string WebOrigin(string blockedUrl) =>
        WebAddressOf(blockedUrl)?.GetLeftPart(UriPartial.Authority) ?? Other;
}
