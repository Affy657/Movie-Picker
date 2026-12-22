using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Shared;

public interface IImposedThemeResolver
{
    Task<ImposedTheme?> ResolveAsync(ImposedThemeRequest? requested, ImposedTheme? current, CancellationToken ct = default);
}

public sealed class ImposedThemeResolver : IImposedThemeResolver
{
    private readonly ITmdbMovieSearch _tmdb;

    public ImposedThemeResolver(ITmdbMovieSearch tmdb) => _tmdb = tmdb;

    public async Task<ImposedTheme?> ResolveAsync(
        ImposedThemeRequest? requested,
        ImposedTheme? current,
        CancellationToken ct = default)
    {
        if (requested is null)
            return null;

        var theme = EventConfigLimits.CheckedImposedTheme(requested) with
        {
            Person = requested.PersonId is { } personId
                ? await ResolvePersonAsync(personId, current?.Person, ct).ConfigureAwait(false)
                : null
        };

        return theme.IsEmpty ? null : theme;
    }

    private async Task<ImposedPerson> ResolvePersonAsync(int personId, ImposedPerson? current, CancellationToken ct)
    {
        if (current?.Id == personId)
            return current;

        TmdbPersonCredits? found;
        try
        {
            found = await _tmdb.GetPersonCreditsAsync(personId, CatalogLanguage.French, ct).ConfigureAwait(false);
        }
        catch (HttpRequestException)
        {
            throw Errors.ImposedThemeUnchecked();
        }

        if (found is null)
            throw Errors.ImposedThemeInvalid();

        return new ImposedPerson
        {
            Id = found.Person.Id,
            Name = found.Person.Name,
            ProfileUrl = found.Person.ProfileUrl,
            Directs = found.Person.Directs,
            MovieIds = IdsOf(found.Credits, MovieMediaType.Movie),
            SeriesIds = IdsOf(found.Credits, MovieMediaType.Tv)
        };
    }

    private static int[] IdsOf(IReadOnlyList<TmdbSearchItem> credits, MovieMediaType mediaType) =>
        [.. credits.Where(credit => credit.MediaType == mediaType).Select(credit => credit.Id).Distinct()];
}
