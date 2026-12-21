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
    public void Handle_DropsWhatABrowserExtensionInjects(string blockedUri, string sourceFile)
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle(Report(blockedUri, sourceFile));

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Never);
    }

    [Fact]
    public void Handle_IgnoresABodyWithoutViolation()
    {
        var sink = new Mock<ICspViolationSink>();

        new ReceiveCspReportHandler(sink.Object).Handle("garbage");

        sink.Verify(s => s.Report(It.IsAny<CspViolation>()), Times.Never);
    }
}
