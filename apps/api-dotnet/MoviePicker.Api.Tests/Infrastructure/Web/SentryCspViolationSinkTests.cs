using Moq;
using MoviePicker.Api.Application.UseCases.CspReports;
using MoviePicker.Api.Infrastructure.Web;
using Sentry;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class SentryCspViolationSinkTests
{
    private static CspViolation Violation(
        string documentUrl = "https://www.movie-picker.fr/tech",
        string referrer = "",
        string blockedUrl = "inline",
        string sourceFile = "") =>
        new(documentUrl, referrer, blockedUrl, "style-src-elem", "report", sourceFile, 3, 7, "body{}");

    private static string Extra(SentryEvent sentryEvent, string key) =>
        Assert.IsType<string>(sentryEvent.Extra[key]);

    [Fact]
    public void ToEvent_NamesTheDirectiveAndWhatItBlocked()
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(blockedUrl: "https://evil.example/a/b.js?x=1"));

        Assert.Equal("Content security policy violation", sentryEvent.Message?.Message);
        Assert.Equal(SentryLevel.Warning, sentryEvent.Level);
        Assert.Equal("style-src-elem", sentryEvent.Tags["csp.directive"]);
        Assert.Equal("report", sentryEvent.Tags["csp.disposition"]);
        Assert.Equal("https://evil.example", sentryEvent.Tags["csp.blocked"]);
        Assert.Equal(["csp", "style-src-elem", "https://evil.example"], sentryEvent.Fingerprint);
    }

    [Fact]
    public void ToEvent_KeepsAKeywordBlockedSourceAsItIs()
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(blockedUrl: "inline"));

        Assert.Equal("inline", sentryEvent.Tags["csp.blocked"]);
    }

    [Fact]
    public void ToEvent_MasksTheInvitationTokenOfTheDocumentPath()
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(
            Violation(documentUrl: "https://www.movie-picker.fr/l/s3cr3t-t0ken/rejoindre"));

        Assert.Equal("https://www.movie-picker.fr/l/***/rejoindre", Extra(sentryEvent, "csp.document_url"));
    }

    [Fact]
    public void ToEvent_MasksTheSecretsOfTheQueryStrings()
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(
            documentUrl: "https://www.movie-picker.fr/reset?token=s3cr3t",
            referrer: "https://www.movie-picker.fr/login?returnTo=%2Fg%2Fs3cr3t%2Frejoindre",
            blockedUrl: "https://www.movie-picker.fr/e/night?revenir=s3cr3t",
            sourceFile: "https://www.movie-picker.fr/auth/callback?code=s3cr3t&state=s3cr3t"));

        Assert.DoesNotContain("s3cr3t", Extra(sentryEvent, "csp.document_url"));
        Assert.DoesNotContain("s3cr3t", Extra(sentryEvent, "csp.referrer"));
        Assert.DoesNotContain("s3cr3t", Extra(sentryEvent, "csp.blocked_url"));
        Assert.DoesNotContain("s3cr3t", Extra(sentryEvent, "csp.source_file"));
        Assert.DoesNotContain("s3cr3t", sentryEvent.Tags["csp.blocked"]);
    }

    [Fact]
    public void Report_CapturesTheEventThroughTheHub()
    {
        var hub = new Mock<IHub>();

        new SentryCspViolationSink(hub.Object).Report(Violation());

        hub.Verify(
            h => h.CaptureEvent(
                It.Is<SentryEvent>(e => e.Tags["csp.directive"] == "style-src-elem"),
                It.IsAny<Scope?>(),
                It.IsAny<SentryHint?>()),
            Times.Once);
    }
}
