using Microsoft.Extensions.Options;
using ModelContextProtocol;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.Posters;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public sealed class AssistantToolContext(ICurrentUserAccessor currentUser, IUserRepository users, IOptions<MoviePickerOptions> options)
{
    public const CatalogLanguage Language = CatalogLanguage.French;

    private const string TmdbImageBase = "https://image.tmdb.org/t/p/w342";

    public string UserId => currentUser.GetUserId() ?? throw new McpException("You are not signed in to Movie Picker.");

    public string Url(string frontPath) => options.Value.ResolvedWebBaseUrl() + frontPath;

    public string? ImageUrl(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
            return null;
        var trimmed = path.Trim();
        if (trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            return trimmed;
        if (trimmed.StartsWith(TmdbPosterUrlNormalizer.ApiPosterPathPrefix, StringComparison.Ordinal))
            return options.Value.ResolvedApiBaseUrl() + trimmed;
        return TmdbImageBase + (trimmed.StartsWith('/') ? trimmed : "/" + trimmed);
    }

    public async Task<string> RatingScaleAsync(CancellationToken ct)
    {
        var user = await users.GetByIdAsync(UserId, ct);
        return user?.RatingScale == RatingScale.Ten ? "ten" : "five";
    }

    public static async Task<T> RunAsync<T>(Func<Task<T>> call)
    {
        try
        {
            return await call();
        }
        catch (MoviePickerException error_)
        {
            throw new McpException(error_.Message, error_);
        }
    }

    public static MovieMediaType ParseMediaType(string? mediaType) =>
        string.Equals(mediaType, "tv", StringComparison.OrdinalIgnoreCase) ? MovieMediaType.Tv : MovieMediaType.Movie;

    public static string Name(MovieMediaType mediaType) => mediaType == MovieMediaType.Tv ? "tv" : "movie";

    public NightSummary Night(MyEventSummaryDto night) =>
        new(
            night.Slug,
            night.Title,
            night.Date,
            night.Time,
            night.Lifecycle,
            night.IsCreator,
            night.GroupName,
            night.Theme,
            night.ParticipantCount,
            night.MovieCount,
            night.WinnerMovies.Select(winner => winner.Title).ToList(),
            Url(FrontRoutes.EventDetail(night.Slug)));
}
