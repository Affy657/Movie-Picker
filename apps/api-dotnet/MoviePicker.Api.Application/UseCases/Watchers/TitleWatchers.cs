using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Watchers;

public sealed record TitleWatch(string UserId, MovieListTitle Title, int? Rating);

public sealed class TitleWatchers
{
    public const int ParticipantsCap = 2_000;

    private readonly IParticipantRepository _participants;
    private readonly IEventRepository _events;
    private readonly IMovieRepository _movies;
    private readonly IMovieRatingRepository _ratings;
    private readonly IWatchedTitleRepository _watchedTitles;
    private readonly TimeProvider _clock;

    public TitleWatchers(
        IParticipantRepository participants,
        IEventRepository events,
        IMovieRepository movies,
        IMovieRatingRepository ratings,
        IWatchedTitleRepository watchedTitles,
        TimeProvider clock)
    {
        _participants = participants;
        _events = events;
        _movies = movies;
        _ratings = ratings;
        _watchedTitles = watchedTitles;
        _clock = clock;
    }

    public async Task<IReadOnlyList<TitleWatch>> ListAsync(
        IReadOnlyCollection<string> userIds,
        IReadOnlyCollection<MovieListTitle> titles,
        CancellationToken ct = default)
    {
        if (userIds.Count == 0 || titles.Count == 0)
            return [];

        var elsewhereTask = _watchedTitles.ListByOwnersAndTitlesAsync(userIds, titles, ct);
        var nightsTask = ListNightViewingsAsync(userIds, titles.ToHashSet(), ct);
        await Task.WhenAll(elsewhereTask, nightsTask);
        var elsewhereRating = (await elsewhereTask).ToDictionary(
            title => (UserId: title.OwnerId, Title: new MovieListTitle(title.TmdbId, title.MediaType)),
            title => title.Rating);
        var nightRating = await nightsTask;

        return nightRating.Keys
            .Union(elsewhereRating.Keys)
            .Select(key => new TitleWatch(
                key.UserId,
                key.Title,
                nightRating.GetValueOrDefault(key) ?? elsewhereRating.GetValueOrDefault(key)))
            .ToList();
    }

    private async Task<Dictionary<(string UserId, MovieListTitle Title), int?>> ListNightViewingsAsync(
        IReadOnlyCollection<string> userIds,
        HashSet<MovieListTitle> asked,
        CancellationToken ct)
    {
        var watchers = userIds.ToHashSet(StringComparer.Ordinal);
        var participants = (await _participants.ListByUserIdsAsync(watchers, ParticipantsCap, ct))
            .Where(p => p.UserId is not null && watchers.Contains(p.UserId))
            .ToList();
        if (participants.Count == 0)
            return [];

        var events = await _events.ListByIdsAsync(participants.Select(p => p.EventId).Distinct().ToList(), ct);
        var finished = WatchedMoviesFacts.FinishedWinnerNights(events, _clock.GetUtcNow()).ToList();
        if (finished.Count == 0)
            return [];

        var movies = await _movies.ListByIdsAsync(finished.Select(x => x.MovieId).Distinct().ToList(), ct);
        var askedMovies = movies
            .Where(movie => asked.Contains(new MovieListTitle(movie.TmdbId, movie.MediaType)))
            .ToDictionary(movie => movie.Id, StringComparer.Ordinal);
        var participantsByNight = participants.ToLookup(p => p.EventId, StringComparer.Ordinal);
        var viewings = finished
            .Where(x => askedMovies.ContainsKey(x.MovieId))
            .SelectMany(x => participantsByNight[x.Night.Id].Select(p => (Participant: p, Movie: askedMovies[x.MovieId], x.WatchedAt)))
            .ToList();
        if (viewings.Count == 0)
            return [];

        var ratings = await _ratings.ListByParticipantIdsAsync(viewings.Select(x => x.Participant.Id).Distinct().ToList(), ct);
        var ratingOf = ratings
            .GroupBy(rating => (rating.ParticipantId, rating.MovieId))
            .ToDictionary(group => group.Key, group => group.First().Value);

        return viewings
            .GroupBy(x => (UserId: x.Participant.UserId!, Title: new MovieListTitle(x.Movie.TmdbId, x.Movie.MediaType)))
            .ToDictionary(
                group => group.Key,
                group => group
                    .OrderByDescending(x => x.WatchedAt)
                    .Select(x => ratingOf.TryGetValue((x.Participant.Id, x.Movie.Id), out var value) ? value : (int?)null)
                    .FirstOrDefault(value => value is not null));
    }
}
