using System.Diagnostics;
using MoviePicker.Api.Application.Caching;

namespace MoviePicker.Api.Infrastructure.Web;

internal sealed class CacheSentrySpans(IHub hub)
    : ActivitySentrySpans(hub, CacheTelemetry.ActivitySourceName, CacheTelemetry.LookupOperation)
{
    protected override void Describe(ISpan span, Activity activity) =>
        span.Description = activity.DisplayName;

    protected override void Complete(ISpan span, Activity activity)
    {
        if (activity.GetTagItem(CacheTelemetry.KeyTag) is string key)
        {
            span.Description = key;
            span.SetData(CacheTelemetry.KeyTag, new[] { key });
        }
        if (activity.GetTagItem(CacheTelemetry.HitTag) is bool hit)
            span.SetData(CacheTelemetry.HitTag, hit);
    }
}
