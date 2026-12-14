using System.Diagnostics;
using MongoDB.Driver;

namespace MoviePicker.Api.Infrastructure.Web;

internal sealed class MongoSentrySpans(IHub hub) : IHostedService, IDisposable
{
    private const string SpanProperty = "sentry.span";
    private const string DatabaseOperation = "db";
    private const string CollectionTag = "db.collection.name";

    private ActivityListener? _listener;

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == MongoTelemetry.ActivitySourceName,
            Sample = SampleInsideATracedRequest,
            ActivityStarted = OpenSpan,
            ActivityStopped = CloseSpan,
        };
        ActivitySource.AddActivityListener(_listener);
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        Dispose();
        return Task.CompletedTask;
    }

    public void Dispose()
    {
        _listener?.Dispose();
        _listener = null;
    }

    private ActivitySamplingResult SampleInsideATracedRequest(ref ActivityCreationOptions<ActivityContext> options) =>
        hub.GetSpan() is null ? ActivitySamplingResult.None : ActivitySamplingResult.AllDataAndRecorded;

    private void OpenSpan(Activity activity)
    {
        var parent = activity.Parent?.GetCustomProperty(SpanProperty) as ISpan ?? hub.GetSpan();
        if (parent is null)
            return;
        var span = parent.StartChild(DatabaseOperation);
        span.Description = activity.DisplayName;
        span.SetData("db.system", "mongodb");
        activity.SetCustomProperty(SpanProperty, span);
    }

    private static void CloseSpan(Activity activity)
    {
        if (activity.GetCustomProperty(SpanProperty) is not ISpan span)
            return;
        if (activity.GetTagItem(CollectionTag) is string collection)
            span.SetData(CollectionTag, collection);
        span.Finish(activity.Status == ActivityStatusCode.Error ? SpanStatus.InternalError : SpanStatus.Ok);
    }
}
