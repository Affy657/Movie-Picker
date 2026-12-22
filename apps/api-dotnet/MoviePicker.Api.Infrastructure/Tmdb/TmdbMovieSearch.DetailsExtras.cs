using System.Text.Json;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ContentWarnings;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Tmdb;

public sealed partial class TmdbMovieSearch
{
    private const string ProfileBase = "https://image.tmdb.org/t/p/w185";
    private const string CertificationRegion = "FR";
    private const string ReleaseDatesProperty = "release_dates";
    private const int LimitedTheatricalReleaseType = 2;
    private const int TheatricalReleaseType = 3;
    private const int MaxProductionCompanies = 3;
    private const int MaxNetworks = 2;
    private const int IsoDateLength = 10;
    private const int MaxCastMembers = 20;
    private const int MaxWritersPerFilm = 4;
    private const int MaxNamesPerCrewJob = 3;
    private const int MaxVideos = 6;

    private static readonly Dictionary<string, string> CrewJobKeys = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Director"] = TmdbCrewJobs.Director,
        ["Screenplay"] = TmdbCrewJobs.Writer,
        ["Writer"] = TmdbCrewJobs.Writer,
        ["Story"] = TmdbCrewJobs.Writer,
        ["Novel"] = TmdbCrewJobs.Writer,
        ["Author"] = TmdbCrewJobs.Writer,
        ["Original Music Composer"] = TmdbCrewJobs.Composer,
        ["Music"] = TmdbCrewJobs.Composer,
        ["Director of Photography"] = TmdbCrewJobs.Photography,
    };

    private static readonly string[] CrewJobOrder =
    [
        TmdbCrewJobs.Creator,
        TmdbCrewJobs.Director,
        TmdbCrewJobs.Writer,
        TmdbCrewJobs.Composer,
        TmdbCrewJobs.Photography,
    ];

    private static readonly Dictionary<string, SeriesStatus> SeriesStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Returning Series"] = SeriesStatus.Returning,
        ["Ended"] = SeriesStatus.Ended,
        ["Canceled"] = SeriesStatus.Canceled,
        ["In Production"] = SeriesStatus.InProduction,
        ["Planned"] = SeriesStatus.Planned,
        ["Pilot"] = SeriesStatus.Pilot,
    };

    private static readonly string[] KeptVideoTypes = ["Trailer", "Teaser", "Clip", "Featurette"];

    private static string AppendedResponses(MovieMediaType mediaType) =>
        mediaType == MovieMediaType.Tv ? "credits,videos,content_ratings,keywords" : "credits,videos,release_dates,keywords";

    private static TmdbMovieDetailsExtras ReadDetailsExtras(JsonElement root, MovieMediaType mediaType, CatalogLanguage language)
    {
        var isFilm = mediaType == MovieMediaType.Movie;
        var ratings = ReadRatings(root, mediaType);
        JsonElement? credits = root.TryGetProperty("credits", out var creditsEl) && creditsEl.ValueKind == JsonValueKind.Object
            ? creditsEl
            : null;

        return new TmdbMovieDetailsExtras(
            ReadText(root, mediaType == MovieMediaType.Tv ? "original_name" : "original_title"),
            ReadText(root, "original_language"),
            isFilm ? ReadProductionCountries(root) : ReadTextArray(root, "origin_country"),
            isFilm ? ReadBudget(root) : null,
            ReadVoteCount(root),
            ReadCertification(root, mediaType, CertificationRegion),
            isFilm ? ReadCollectionReference(root) : null,
            isFilm && credits is { } filmCredits ? ReadDirectorId(filmCredits) : null,
            credits is { } castCredits ? ReadCastMembers(castCredits) : [],
            ReadCrew(root, credits, mediaType),
            ReadVideos(root, language),
            ReadContentWarnings(root, mediaType, ratings),
            AgeRating.Of(ratings),
            isFilm ? ReadFrenchTheatricalDate(root) : null,
            isFilm ? ReadPositiveLong(root, "revenue") : null,
            isFilm ? ReadNames(root, "production_companies", MaxProductionCompanies) : [],
            isFilm ? [] : ReadNames(root, "networks", MaxNetworks),
            isFilm ? null : ReadSeriesStatus(root),
            isFilm ? null : ReadNextEpisode(root));
    }

    private static string? ReadFrenchTheatricalDate(JsonElement root)
    {
        if (ReadRegionEntry(root, ReleaseDatesProperty, CertificationRegion) is not { } regional
            || ReadArray(regional, ReleaseDatesProperty) is not { } releases)
            return null;
        return releases.EnumerateArray()
            .Where(release => release.ValueKind == JsonValueKind.Object && IsTheatrical(release))
            .Select(release => ReadText(release, "release_date"))
            .OfType<string>()
            .Where(date => date.Length >= IsoDateLength)
            .Select(date => date[..IsoDateLength])
            .Order(StringComparer.Ordinal)
            .FirstOrDefault();
    }

    private static bool IsTheatrical(JsonElement release) =>
        release.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Number
            && type.TryGetInt32(out var releaseType)
            && releaseType is LimitedTheatricalReleaseType or TheatricalReleaseType;

    private static long? ReadPositiveLong(JsonElement root, string name) =>
        root.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.Number
            && el.TryGetInt64(out var value) && value > 0
            ? value
            : null;

    private static List<string> ReadNames(JsonElement root, string name, int max)
    {
        if (ReadArray(root, name) is not { } entries)
            return [];
        return entries.EnumerateArray()
            .Where(entry => entry.ValueKind == JsonValueKind.Object)
            .Select(entry => ReadText(entry, "name"))
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .Take(max)
            .ToList();
    }

    private static SeriesStatus? ReadSeriesStatus(JsonElement root) =>
        ReadText(root, "status") is { } status && SeriesStatuses.TryGetValue(status, out var known) ? known : null;

    private static TmdbNextEpisode? ReadNextEpisode(JsonElement root)
    {
        if (!root.TryGetProperty("next_episode_to_air", out var next) || next.ValueKind != JsonValueKind.Object
            || ReadText(next, "air_date") is not { Length: >= IsoDateLength } airDate)
            return null;
        return ReadPositiveInt(next, "season_number") is int season && ReadPositiveInt(next, "episode_number") is int episode
            ? new TmdbNextEpisode(airDate[..IsoDateLength], season, episode)
            : null;
    }

    private static Dictionary<string, string> ReadRatings(JsonElement root, MovieMediaType mediaType)
    {
        var ratings = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var region in AgeRating.RatedRegions)
        {
            if (ReadCertification(root, mediaType, region) is { } rating)
                ratings[region] = rating;
        }
        return ratings;
    }

    private static IReadOnlyList<ContentWarning> ReadContentWarnings(
        JsonElement root,
        MovieMediaType mediaType,
        IReadOnlyDictionary<string, string> ratings) =>
        ContentWarningClassifier.Classify(new ContentSignals(ratings, ReadGenreIds(root), ReadKeywords(root, mediaType)));

    private static List<int> ReadGenreIds(JsonElement root) =>
        ReadArray(root, "genres") is { } genres
            ? genres.EnumerateArray().Select(ReadId).OfType<int>().ToList()
            : [];

    private static List<string> ReadKeywords(JsonElement root, MovieMediaType mediaType)
    {
        if (!root.TryGetProperty("keywords", out var container) || container.ValueKind != JsonValueKind.Object
            || ReadArray(container, mediaType == MovieMediaType.Tv ? ResultsProperty : "keywords") is not { } keywords)
            return [];
        return keywords.EnumerateArray()
            .Where(keyword => keyword.ValueKind == JsonValueKind.Object)
            .Select(keyword => ReadText(keyword, "name"))
            .OfType<string>()
            .ToList();
    }

    private static string? ReadCertification(JsonElement root, MovieMediaType mediaType, string region) =>
        mediaType == MovieMediaType.Movie ? ReadFilmCertification(root, region) : ReadSeriesCertification(root, region);

    private static string? ReadText(JsonElement el, string name) =>
        el.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            && value.GetString() is { } text && !string.IsNullOrWhiteSpace(text)
            ? text
            : null;

    private static JsonElement? ReadArray(JsonElement el, string name) =>
        el.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Array ? value : null;

    private static List<string> ReadTextArray(JsonElement root, string name)
    {
        if (ReadArray(root, name) is not { } values)
            return [];
        return values.EnumerateArray()
            .Where(value => value.ValueKind == JsonValueKind.String)
            .Select(value => value.GetString())
            .OfType<string>()
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    private static List<string> ReadProductionCountries(JsonElement root)
    {
        if (ReadArray(root, "production_countries") is not { } countries)
            return [];
        return countries.EnumerateArray()
            .Where(country => country.ValueKind == JsonValueKind.Object)
            .Select(country => ReadText(country, "iso_3166_1"))
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    private static long? ReadBudget(JsonElement root) =>
        root.TryGetProperty("budget", out var budget) && budget.ValueKind == JsonValueKind.Number
            && budget.TryGetInt64(out var value) && value > 0
            ? value
            : null;

    private static int? ReadVoteCount(JsonElement root) =>
        root.TryGetProperty("vote_count", out var count) && count.ValueKind == JsonValueKind.Number
            && count.TryGetInt32(out var value) && value >= 0
            ? value
            : null;

    private static int? ReadId(JsonElement el) =>
        el.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.Number
            && id.TryGetInt32(out var value) && value > 0
            ? value
            : null;

    private static JsonElement? ReadRegionEntry(JsonElement root, string property, string region)
    {
        if (!root.TryGetProperty(property, out var container) || container.ValueKind != JsonValueKind.Object
            || ReadArray(container, ResultsProperty) is not { } results)
            return null;

        foreach (var entry in results.EnumerateArray())
        {
            if (entry.ValueKind == JsonValueKind.Object
                && string.Equals(ReadText(entry, "iso_3166_1"), region, StringComparison.OrdinalIgnoreCase))
                return entry;
        }
        return null;
    }

    private static string? ReadFilmCertification(JsonElement root, string region)
    {
        if (ReadRegionEntry(root, ReleaseDatesProperty, region) is not { } regional
            || ReadArray(regional, ReleaseDatesProperty) is not { } releases)
            return null;

        string? firstRated = null;
        foreach (var release in releases.EnumerateArray())
        {
            if (release.ValueKind != JsonValueKind.Object || ReadText(release, "certification") is not { } certification)
                continue;
            if (release.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Number
                && type.TryGetInt32(out var releaseType) && releaseType == TheatricalReleaseType)
                return certification;
            firstRated ??= certification;
        }
        return firstRated;
    }

    private static string? ReadSeriesCertification(JsonElement root, string region) =>
        ReadRegionEntry(root, "content_ratings", region) is { } regional ? ReadText(regional, "rating") : null;

    private static TmdbCollectionReference? ReadCollectionReference(JsonElement root)
    {
        if (!root.TryGetProperty("belongs_to_collection", out var collection) || collection.ValueKind != JsonValueKind.Object)
            return null;
        return ReadId(collection) is int id && ReadText(collection, "name") is { } name
            ? new TmdbCollectionReference(id, name)
            : null;
    }

    private static int? ReadDirectorId(JsonElement credits)
    {
        if (ReadArray(credits, "crew") is not { } crew)
            return null;
        return crew.EnumerateArray()
            .Where(member => member.ValueKind == JsonValueKind.Object && IsDirectingCredit(member))
            .Select(ReadId)
            .FirstOrDefault(id => id is not null);
    }

    private static List<TmdbCastMember> ReadCastMembers(JsonElement credits)
    {
        if (ReadArray(credits, "cast") is not { } cast)
            return [];
        return cast.EnumerateArray()
            .Where(actor => actor.ValueKind == JsonValueKind.Object)
            .Select(actor => (Name: ReadText(actor, "name"), Actor: actor))
            .Where(entry => entry.Name is not null)
            .Take(MaxCastMembers)
            .Select(entry => new TmdbCastMember(
                entry.Name!,
                ReadText(entry.Actor, "character"),
                ReadText(entry.Actor, "profile_path") is { } profile ? ProfileBase + profile : null))
            .ToList();
    }

    private static List<TmdbCrewCredit> ReadCrew(JsonElement root, JsonElement? credits, MovieMediaType mediaType)
    {
        var namesByJob = CrewJobOrder.ToDictionary(job => job, _ => new List<string>(), StringComparer.Ordinal);

        if (mediaType == MovieMediaType.Tv && ReadArray(root, "created_by") is { } creators)
        {
            foreach (var creator in creators.EnumerateArray())
                AddCrewName(namesByJob, TmdbCrewJobs.Creator, creator);
        }

        if (credits is { } creditsEl && ReadArray(creditsEl, "crew") is { } crew)
        {
            foreach (var member in crew.EnumerateArray())
            {
                if (member.ValueKind == JsonValueKind.Object
                    && ReadText(member, "job") is { } job
                    && CrewJobKeys.TryGetValue(job, out var key))
                    AddCrewName(namesByJob, key, member);
            }
        }

        return CrewJobOrder
            .SelectMany(job => namesByJob[job].Select(name => new TmdbCrewCredit(job, name)))
            .ToList();
    }

    private static void AddCrewName(Dictionary<string, List<string>> namesByJob, string job, JsonElement person)
    {
        if (person.ValueKind != JsonValueKind.Object || ReadText(person, "name") is not { } name)
            return;
        var names = namesByJob[job];
        var cap = job == TmdbCrewJobs.Writer ? MaxWritersPerFilm : MaxNamesPerCrewJob;
        if (names.Count < cap && !names.Contains(name, StringComparer.Ordinal))
            names.Add(name);
    }

    private static List<TmdbVideo> ReadVideos(JsonElement root, CatalogLanguage language)
    {
        if (!root.TryGetProperty("videos", out var videos) || videos.ValueKind != JsonValueKind.Object
            || ReadArray(videos, ResultsProperty) is not { } results)
            return [];

        return results.EnumerateArray()
            .Select(ReadYouTubeVideo)
            .OfType<TmdbVideo>()
            .OrderBy(video => VideoTypeRank(video.Type))
            .ThenBy(video => VideoLanguageRank(video.Language, language))
            .Take(MaxVideos)
            .ToList();
    }

    private static TmdbVideo? ReadYouTubeVideo(JsonElement video)
    {
        if (video.ValueKind != JsonValueKind.Object
            || !string.Equals(ReadText(video, "site"), "YouTube", StringComparison.OrdinalIgnoreCase)
            || ReadText(video, "key") is not { } key)
            return null;

        var tmdbType = ReadText(video, "type");
        var type = Array.Find(KeptVideoTypes, kept => string.Equals(kept, tmdbType, StringComparison.OrdinalIgnoreCase));
        return type is null
            ? null
            : new TmdbVideo(key, ReadText(video, "name") ?? type, type, ReadText(video, "iso_639_1"));
    }

    private static int VideoTypeRank(string type) => type switch
    {
        "Trailer" => 0,
        "Teaser" => 1,
        _ => 2,
    };

    private static int VideoLanguageRank(string? videoLanguage, CatalogLanguage language)
    {
        if (string.Equals(videoLanguage, language.IsoCode(), StringComparison.Ordinal))
            return 0;
        return videoLanguage is "fr" or "en" ? 1 : 2;
    }
}
