using MoviePicker.Api.Application.UseCases.CspReports;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.CspReports;

public sealed class CspReportParserTests
{
    private const string LegacyReport = """
        {"csp-report":{"document-uri":"https://www.movie-picker.fr/tech","referrer":"https://www.movie-picker.fr/",
        "violated-directive":"style-src-elem","effective-directive":"style-src-elem","disposition":"report",
        "blocked-uri":"inline","source-file":"https://www.movie-picker.fr/assets/App-1.js","line-number":12,
        "column-number":34,"script-sample":"body{}"}}
        """;

    private const string ReportingApiReports = """
        [{"type":"csp-violation","age":10,"url":"https://www.movie-picker.fr/tech","body":{
        "documentURL":"https://www.movie-picker.fr/tech","referrer":"","effectiveDirective":"script-src-elem",
        "disposition":"enforce","blockedURL":"https://evil.example/x.js","sourceFile":null,"lineNumber":0,
        "columnNumber":0,"sample":""}},
        {"type":"deprecation","body":{"id":"x"}}]
        """;

    [Fact]
    public void Parse_ReadsTheLegacyReportOfReportUri()
    {
        var violation = Assert.Single(CspReportParser.Parse(LegacyReport));

        Assert.Equal("https://www.movie-picker.fr/tech", violation.DocumentUrl);
        Assert.Equal("https://www.movie-picker.fr/", violation.Referrer);
        Assert.Equal("style-src-elem", violation.EffectiveDirective);
        Assert.Equal("report", violation.Disposition);
        Assert.Equal("inline", violation.BlockedUrl);
        Assert.Equal("https://www.movie-picker.fr/assets/App-1.js", violation.SourceFile);
        Assert.Equal(12, violation.LineNumber);
        Assert.Equal(34, violation.ColumnNumber);
        Assert.Equal("body{}", violation.Sample);
    }

    [Fact]
    public void Parse_ReadsTheCspViolationsOfAReportingApiBatch_AndSkipsTheOtherReports()
    {
        var violation = Assert.Single(CspReportParser.Parse(ReportingApiReports));

        Assert.Equal("script-src-elem", violation.EffectiveDirective);
        Assert.Equal("enforce", violation.Disposition);
        Assert.Equal("https://evil.example/x.js", violation.BlockedUrl);
        Assert.Equal(string.Empty, violation.SourceFile);
    }

    [Fact]
    public void Parse_ReadsTheSingleReportingApiReportSafariPostsToReportUri()
    {
        const string safariReport = """
            {"type":"csp-violation","url":"https://www.movie-picker.fr/tech","body":{
            "documentURL":"https://www.movie-picker.fr/tech","disposition":"report","referrer":"",
            "effectiveDirective":"style-src-elem","blockedURL":"inline","statusCode":200,"lineNumber":1,"columnNumber":2}}
            """;

        var violation = Assert.Single(CspReportParser.Parse(safariReport));

        Assert.Equal("style-src-elem", violation.EffectiveDirective);
        Assert.Equal("inline", violation.BlockedUrl);
        Assert.Equal("https://www.movie-picker.fr/tech", violation.DocumentUrl);
        Assert.Equal(1, violation.LineNumber);
    }

    [Fact]
    public void Parse_FallsBackOnTheViolatedDirective_WhenTheEffectiveOneIsMissing()
    {
        var violation = Assert.Single(
            CspReportParser.Parse("""{"csp-report":{"violated-directive":"img-src 'self'","blocked-uri":"data"}}"""));

        Assert.Equal("img-src", violation.EffectiveDirective);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not json")]
    [InlineData("42")]
    [InlineData("""{"other":{}}""")]
    [InlineData("""[{"type":"csp-violation","body":"text"}]""")]
    public void Parse_ReturnsNothingForABodyThatHoldsNoViolation(string body)
    {
        Assert.Empty(CspReportParser.Parse(body));
    }

    [Fact]
    public void Parse_KeepsAtMostTheFirstViolationsOfALargeBatch()
    {
        var one = """{"type":"csp-violation","body":{"effectiveDirective":"img-src","blockedURL":"data"}}""";
        var batch = $"[{string.Join(',', Enumerable.Repeat(one, 50))}]";

        Assert.Equal(CspReportParser.MaxViolationsPerReport, CspReportParser.Parse(batch).Count);
    }

    [Fact]
    public void Parse_CutsAnOverlongValue()
    {
        var longUrl = "https://www.movie-picker.fr/" + new string('a', 5000);

        var violation = Assert.Single(
            CspReportParser.Parse($$$"""{"csp-report":{"document-uri":"{{{longUrl}}}","effective-directive":"img-src"}}"""));

        Assert.Equal(CspReportParser.MaxValueLength, violation.DocumentUrl.Length);
    }
}
