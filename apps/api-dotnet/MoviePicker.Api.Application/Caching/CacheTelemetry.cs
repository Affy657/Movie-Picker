using System.Diagnostics;
using MoviePicker.Api.Application.Observability;

namespace MoviePicker.Api.Application.Caching;

public static class CacheTelemetry
{
    public const string ActivitySourceName = "MoviePicker.Cache";
    public const string LookupOperation = "cache.get";
    public const string KeyTag = "cache.key";
    public const string HitTag = "cache.hit";

    private static readonly ActivitySource Source = new(ActivitySourceName);

    public static void RecordLookup(string key, bool hit)
    {
        using var lookup = Source.StartActivity(LookupOperation);
        lookup?.SetTag(KeyTag, key);
        lookup?.SetTag(HitTag, hit);
        ApiMetrics.RecordCacheLookup(key, hit);
    }
}
