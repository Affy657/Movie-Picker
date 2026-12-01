using Microsoft.AspNetCore.Authentication;
using Sentry.AspNetCore;
using Sentry.Extensibility;
using Sentry.Extensions.Logging;

namespace MoviePicker.Api.Infrastructure.Web;

internal static class SentrySetup
{
    internal static void Configure(
        SentryAspNetCoreOptions options,
        string dsn,
        IConfiguration configuration,
        string environmentName)
    {
        options.Dsn = dsn;
        options.Environment = configuration["SENTRY_ENVIRONMENT"] ?? environmentName;
        options.Release = configuration["SENTRY_RELEASE"];
        options.SendDefaultPii = false;
        options.CaptureFailedRequests = false;
        options.MaxRequestBodySize = RequestSize.None;
        options.MinimumBreadcrumbLevel = LogLevel.None;
        options.MinimumEventLevel = LogLevel.Error;
        options.AddLogEntryFilter(SentryBeforeSend.IsLogNoise);
        options.AddExceptionFilterForType<AuthenticationFailureException>();
        options.SetBeforeSend(SentryBeforeSend.Prepare);
        options.SetBeforeSendTransaction(SentryBeforeSend.PrepareTransaction);
        options.SetBeforeBreadcrumb(SentryBeforeSend.RedactBreadcrumb);
        options.TracesSampler = context => SentryBeforeSend.SampleTrace(context.TransactionContext.Name);
        var revision = Environment.GetEnvironmentVariable("K_REVISION");
        if (!string.IsNullOrWhiteSpace(revision))
            options.ServerName = revision;
    }
}
