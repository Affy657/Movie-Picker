using System.Diagnostics.Metrics;
using System.Text.Json;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Observability;

public static class ApiMetrics
{
    public const string MeterName = "MoviePicker.Api";
    public const string VotesInstrument = "moviepicker.votes";
    public const string DrawsInstrument = "moviepicker.draws";
    public const string CacheLookupsInstrument = "moviepicker.cache.lookups";
    public const string VoteDirectionTag = "vote.direction";
    public const string DrawModeTag = "draw.mode";
    public const string CacheFamilyTag = "cache.family";
    public const string CacheResultTag = "cache.result";

    private const char CacheKeySeparator = ':';

    private static readonly Meter Meter = new(MeterName);

    private static readonly Counter<long> Votes =
        Meter.CreateCounter<long>(VotesInstrument, "{vote}", "Votes saved on a proposed movie");

    private static readonly Counter<long> Draws =
        Meter.CreateCounter<long>(DrawsInstrument, "{draw}", "Winners drawn by the wheel");

    private static readonly Counter<long> CacheLookups =
        Meter.CreateCounter<long>(CacheLookupsInstrument, "{lookup}", "Shared cache lookups, by key family and result");

    public static void RecordVote(int value) =>
        Votes.Add(1, new KeyValuePair<string, object?>(VoteDirectionTag, value < 0 ? "down" : "up"));

    public static void RecordDraw(WheelMode mode) =>
        Draws.Add(1, new KeyValuePair<string, object?>(DrawModeTag, JsonNamingPolicy.SnakeCaseLower.ConvertName(mode.ToString())));

    public static void RecordCacheLookup(string key, bool hit)
    {
        var separator = key.IndexOf(CacheKeySeparator);
        CacheLookups.Add(
            1,
            new KeyValuePair<string, object?>(CacheFamilyTag, separator < 0 ? key : key[..separator]),
            new KeyValuePair<string, object?>(CacheResultTag, hit ? "hit" : "miss"));
    }
}
