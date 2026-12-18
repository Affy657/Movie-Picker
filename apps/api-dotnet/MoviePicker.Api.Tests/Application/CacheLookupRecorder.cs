using System.Collections.Concurrent;
using System.Diagnostics;
using MoviePicker.Api.Application.Caching;

namespace MoviePicker.Api.Tests.Application;

public sealed class CacheLookupRecorder : IDisposable
{
    private readonly ActivityListener _listener;
    private readonly ConcurrentQueue<(string Key, bool Hit)> _lookups = new();

    public CacheLookupRecorder()
    {
        _listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name == CacheTelemetry.ActivitySourceName,
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity => _lookups.Enqueue((
                (string)activity.GetTagItem(CacheTelemetry.KeyTag)!,
                (bool)activity.GetTagItem(CacheTelemetry.HitTag)!)),
        };
        ActivitySource.AddActivityListener(_listener);
    }

    public IReadOnlyList<bool> HitsFor(string key) =>
        [.. _lookups.Where(lookup => lookup.Key == key).Select(lookup => lookup.Hit)];

    public IReadOnlyList<bool> HitsContaining(string fragment) =>
        [.. _lookups.Where(lookup => lookup.Key.Contains(fragment, StringComparison.Ordinal)).Select(lookup => lookup.Hit)];

    public void Dispose() => _listener.Dispose();
}
