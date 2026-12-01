using Microsoft.Extensions.Configuration;
using MoviePicker.Api.Infrastructure.Web;
using Sentry.AspNetCore;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class SentrySetupTests
{
    private static SentryAspNetCoreOptions Configured(Dictionary<string, string?>? settings = null)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(settings ?? [])
            .Build();
        var options = new SentryAspNetCoreOptions();
        SentrySetup.Configure(options, "https://key@o0.ingest.de.sentry.io/1", configuration, "Production");
        return options;
    }

    [Fact]
    public void Configure_LeavesFailedOutboundRequestsToTheAdapterThatSentThem()
    {
        Assert.False(Configured().CaptureFailedRequests);
    }

    [Fact]
    public void Configure_SendsNoPersonalDataAndOnlyErrors()
    {
        var options = Configured();

        Assert.False(options.SendDefaultPii);
        Assert.Equal(Microsoft.Extensions.Logging.LogLevel.Error, options.MinimumEventLevel);
    }

    [Fact]
    public void Configure_ReadsEnvironmentAndReleaseFromConfiguration()
    {
        var options = Configured(new Dictionary<string, string?>
        {
            ["SENTRY_ENVIRONMENT"] = "staging",
            ["SENTRY_RELEASE"] = "abc123",
        });

        Assert.Equal("https://key@o0.ingest.de.sentry.io/1", options.Dsn);
        Assert.Equal("staging", options.Environment);
        Assert.Equal("abc123", options.Release);
    }

    [Fact]
    public void Configure_FallsBackToTheHostEnvironmentName()
    {
        Assert.Equal("Production", Configured().Environment);
    }
}
