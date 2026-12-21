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
        string sourceFile = "",
        string directive = "style-src-elem",
        string sample = "body{}") =>
        new(documentUrl, referrer, blockedUrl, directive, "report", sourceFile, 3, 7, sample);

    private sealed class SteppedClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 21, 12, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static Mock<IHub> Hub() => new();

    private static void VerifyCaptures(Mock<IHub> hub, int times) =>
        hub.Verify(
            h => h.CaptureEvent(It.IsAny<SentryEvent>(), It.IsAny<Scope?>(), It.IsAny<SentryHint?>()),
            Times.Exactly(times));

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
        Assert.Equal(["csp", "style-src-elem", "url"], sentryEvent.Fingerprint);
    }

    [Theory]
    [InlineData("https://a1.example/x.js")]
    [InlineData("https://a2.example/x.js")]
    [InlineData("http://a3.example")]
    public void ToEvent_GroupsEveryBlockedAddressUnderOneIssuePerDirective(string blockedUrl)
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(blockedUrl: blockedUrl, directive: "script-src-elem"));

        Assert.Equal(["csp", "script-src-elem", "url"], sentryEvent.Fingerprint);
    }

    [Theory]
    [InlineData("made-up-directive")]
    [InlineData("style-src-elem; report-uri https://evil.example")]
    public void ToEvent_FilesADirectiveCspDoesNotKnowUnderOther(string directive)
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(directive: directive));

        Assert.Equal("other", sentryEvent.Tags["csp.directive"]);
        Assert.Equal(["csp", "other", "inline"], sentryEvent.Fingerprint);
    }

    [Theory]
    [InlineData("wss://evil.example/socket?token=s3cr3t")]
    [InlineData("/l/s3cr3t/rejoindre")]
    [InlineData("anything s3cr3t")]
    public void ToEvent_KeepsNoRawValueOfABlockedSourceThatIsNotAWebAddress(string blockedUrl)
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(blockedUrl: blockedUrl));

        Assert.Equal("other", sentryEvent.Tags["csp.blocked"]);
        Assert.Equal(["csp", "style-src-elem", "other"], sentryEvent.Fingerprint);
        Assert.DoesNotContain("s3cr3t", Extra(sentryEvent, "csp.blocked_url"));
    }

    [Theory]
    [InlineData("eval")]
    [InlineData("wasm-eval")]
    [InlineData("data")]
    [InlineData("blob")]
    public void ToEvent_KeepsTheKeywordsBrowsersReport(string keyword)
    {
        var sentryEvent = SentryCspViolationSink.ToEvent(Violation(blockedUrl: keyword));

        Assert.Equal(keyword, sentryEvent.Tags["csp.blocked"]);
    }

    [Fact]
    public void ToEvent_KeepsTheSampleOfAStyleOnly()
    {
        var style = SentryCspViolationSink.ToEvent(Violation(sample: "body{}"));
        var script = SentryCspViolationSink.ToEvent(Violation(directive: "script-src-elem", sample: "alert(1)"));

        Assert.Equal("body{}", Extra(style, "csp.sample"));
        Assert.False(script.Extra.ContainsKey("csp.sample"));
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
        var hub = Hub();

        new SentryCspViolationSink(hub.Object, new SteppedClock()).Report(Violation());

        hub.Verify(
            h => h.CaptureEvent(
                It.Is<SentryEvent>(e => e.Tags["csp.directive"] == "style-src-elem"),
                It.IsAny<Scope?>(),
                It.IsAny<SentryHint?>()),
            Times.Once);
    }

    [Fact]
    public void Report_CapturesOneEventPerIssueAndWindow()
    {
        var hub = Hub();
        var clock = new SteppedClock();
        var sink = new SentryCspViolationSink(hub.Object, clock);

        sink.Report(Violation(blockedUrl: "https://a1.example/x.js"));
        sink.Report(Violation(blockedUrl: "https://a2.example/x.js"));
        sink.Report(Violation(blockedUrl: "inline"));
        VerifyCaptures(hub, 2);

        clock.Now += SentryCspViolationSink.Window;
        sink.Report(Violation(blockedUrl: "https://a3.example/x.js"));
        VerifyCaptures(hub, 3);
    }
}
