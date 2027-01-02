using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CspReports;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.CspReports;

public sealed class ReceiveCspReportHandlerTests
{
    private static string Report(string blockedUri, string sourceFile = "") =>
        $$$"""{"csp-report":{"document-uri":"https://www.movie-picker.fr/","effective-directive":"style-src-elem","blocked-uri":"{{{blockedUri}}}","source-file":"{{{sourceFile}}}"}}""";

    [Fact]
    public void Handle_SendsEachViolationOfTheSiteToTheSink()
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle(Report("inline"));

        sink.Verify(s => s.Report(It.Is<CspViolation>(v => v.BlockedUrl == "inline")), Times.Once);
    }

    [Theory]
    [InlineData("chrome-extension://abcdef/content.css", "")]
    [InlineData("inline", "moz-extension://abcdef/inject.js")]
    [InlineData("safari-web-extension://abcdef/x.js", "")]
    [InlineData("inline", "webkit-masked-url://hidden/")]
    [InlineData("inline", "sandbox eval code")]
    public void Handle_DropsWhatABrowserExtensionInjects(string blockedUri, string sourceFile)
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle(Report(blockedUri, sourceFile));

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Never);
    }

    [Fact]
    public void Handle_DropsTheScriptThatTheInstagramBrowserAddsToEveryPage()
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle(Report("https://connect.facebook.net/en_US/pcm.js"));

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Never);
    }

    [Theory]
    [InlineData("https://connect.facebook.net.evil.example/pcm.js")]
    [InlineData("http://connect.facebook.net/pcm.js")]
    public void Handle_KeepsAnAddressThatOnlyLooksLikeIt(string blockedUri)
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle(Report(blockedUri));

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Once);
    }

    [Fact]
    public void Handle_IgnoresABodyWithoutViolation()
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle("garbage");

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Never);
    }
}
