using Microsoft.Extensions.Options;
using ModelContextProtocol;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public sealed class AssistantToolContext(ICurrentUserAccessor currentUser, IOptions<MoviePickerOptions> options)
{
    public const CatalogLanguage Language = CatalogLanguage.French;

    public string UserId => currentUser.GetUserId() ?? throw new McpException("You are not signed in to Movie Picker.");

    public string Url(string frontPath) => options.Value.ResolvedWebBaseUrl() + frontPath;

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
