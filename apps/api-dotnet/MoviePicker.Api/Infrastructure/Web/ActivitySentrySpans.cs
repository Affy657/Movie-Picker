using System.Diagnostics;

namespace MoviePicker.Api.Infrastructure.Web;

internal abstract class ActivitySentrySpans(IHub hub, string sourceName, string operation) : IHostedService, IDisposable
{
    private const string SpanProperty = "sentry.span";

    private ActivityListener? _listener;

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == sourceName,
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
        Dispose(true);
        GC.SuppressFinalize(this);
    }

    protected virtual void Dispose(bool disposing)
    {
        if (!disposing)
            return;
        _listener?.Dispose();
        _listener = null;
    }

    protected abstract void Describe(ISpan span, Activity activity);

    protected abstract void Complete(ISpan span, Activity activity);

    private ActivitySamplingResult SampleInsideATracedRequest(ref ActivityCreationOptions<ActivityContext> options) =>
        hub.GetSpan() is null ? ActivitySamplingResult.None : ActivitySamplingResult.AllDataAndRecorded;

    private void OpenSpan(Activity activity)
    {
        var parent = activity.Parent?.GetCustomProperty(SpanProperty) as ISpan ?? hub.GetSpan();
        if (parent is null)
            return;
        var span = parent.StartChild(operation);
        Describe(span, activity);
        activity.SetCustomProperty(SpanProperty, span);
    }

    private void CloseSpan(Activity activity)
    {
        if (activity.GetCustomProperty(SpanProperty) is not ISpan span)
            return;
        Complete(span, activity);
        span.Finish(activity.Status == ActivityStatusCode.Error ? SpanStatus.InternalError : SpanStatus.Ok);
    }
}
