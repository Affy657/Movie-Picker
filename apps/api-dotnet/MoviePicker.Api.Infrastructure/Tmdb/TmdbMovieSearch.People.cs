using System.Net;
using System.Text.Json;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Tmdb;

public sealed partial class TmdbMovieSearch
{
    private const int MaxPeople = 8;

    public async Task<IReadOnlyList<TmdbPerson>> SearchPeopleAsync(
        string query,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        var trimmed = query.Trim();
        if (trimmed.Length < MinPersonQueryLength)
            return [];

        RequireCredentials();
        var url = $"{ApiBase}/search/person?query={Uri.EscapeDataString(trimmed)}&language={language.TmdbCode()}";

        using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
        if (ReadArray(doc.RootElement, ResultsProperty) is not { } results)
            return [];

        return results.EnumerateArray()
            .Where(candidate => candidate.ValueKind == JsonValueKind.Object && ReadPopularity(candidate) >= MinPersonPopularity)
            .Select(ReadPerson)
            .OfType<TmdbPerson>()
            .Take(MaxPeople)
            .ToList();
    }

    public async Task<TmdbPersonCredits?> GetPersonCreditsAsync(
        int personId,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        var url = $"{ApiBase}/person/{personId}?language={language.TmdbCode()}&append_to_response=combined_credits";

        using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (res.StatusCode == HttpStatusCode.NotFound)
            return null;
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
        if (ReadPerson(doc.RootElement) is not { } person)
            return null;

        return new TmdbPersonCredits(person, ReadCombinedCredits(doc.RootElement));
    }

    private static TmdbPerson? ReadPerson(JsonElement person)
    {
        if (ReadId(person) is not { } id || ReadText(person, "name") is not { } name)
            return null;

        return new TmdbPerson(
            id,
            name,
            ReadText(person, "profile_path") is { } profile ? ProfileBase + profile : null,
            string.Equals(ReadText(person, "known_for_department"), "Directing", StringComparison.Ordinal),
            ReadKnownFor(person));
    }

    private static string? ReadKnownFor(JsonElement person) =>
        ReadArray(person, "known_for") is { } knownFor
            ? knownFor.EnumerateArray()
                .Where(title => title.ValueKind == JsonValueKind.Object)
                .Select(title => ReadText(title, "title") ?? ReadText(title, "name"))
                .FirstOrDefault(title => title is not null)
            : null;

    private static List<TmdbSearchItem> ReadCombinedCredits(JsonElement person)
    {
        if (!person.TryGetProperty("combined_credits", out var credits) || credits.ValueKind != JsonValueKind.Object)
            return [];

        var scored = new List<(double Popularity, TmdbSearchItem Item)>();
        var alreadyKept = new HashSet<(int, MovieMediaType)>();
        foreach (var (property, keepCredit) in PersonCreditSources)
        {
            if (ReadArray(credits, property) is not { } entries)
                continue;

            foreach (var credit in entries.EnumerateArray())
            {
                if (credit.ValueKind != JsonValueKind.Object || !keepCredit(credit))
                    continue;
                if (TryMapSearchItem(credit, true, null, null, null, null, null) is { } item
                    && alreadyKept.Add((item.Id, item.MediaType)))
                    scored.Add((ReadPopularity(credit), item));
            }
        }

        return scored
            .OrderByDescending(entry => entry.Popularity)
            .Select(entry => entry.Item)
            .ToList();
    }
}
