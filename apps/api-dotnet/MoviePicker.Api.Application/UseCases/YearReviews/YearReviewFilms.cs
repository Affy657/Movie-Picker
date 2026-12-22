using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed record YearReviewFilm(
    YearReviewFilmResponse Response,
    string? ProposerUserId,
    IReadOnlyList<MovieRating> Ratings,
    IReadOnlyList<int> Values,
    int Order);

public sealed class YearReviewFilms
{
    public const int MinRatedFilmsForBestAndWorst = 2;

    public YearReviewFilms(IReadOnlyList<Event> nights, IEnumerable<Movie> movies, IEnumerable<Participant> participants, IEnumerable<MovieRating> ratings)
    {
        var moviesById = movies.ToDictionary(movie => movie.Id, StringComparer.Ordinal);
        var participantsById = participants.ToDictionary(participant => participant.Id, StringComparer.Ordinal);
        var ratingsByMovie = ratings.ToLookup(rating => rating.MovieId, StringComparer.Ordinal);
        var all = new List<YearReviewFilm>();
        var runtimes = new List<int>();
        foreach (var night in nights)
        {
            foreach (var winner in night.Winners)
            {
                if (!moviesById.TryGetValue(winner.MovieId, out var movie))
                    continue;
                if (winner.RuntimeMinutes is { } runtime)
                    runtimes.Add(runtime);
                var proposer = night.HasAnonymousProposals ? null : participantsById.GetValueOrDefault(movie.ParticipantId);
                var filmRatings = ratingsByMovie[movie.Id].ToList();
                var values = filmRatings.Select(rating => rating.Value).Order().ToList();
                all.Add(new YearReviewFilm(FilmOf(movie, night, proposer, values), proposer?.UserId, filmRatings, values, all.Count));
            }
        }
        All = all;
        RuntimeMinutes = runtimes.Count == 0 ? null : runtimes.Sum();
    }

    public IReadOnlyList<YearReviewFilm> All { get; }

    public int? RuntimeMinutes { get; }

    public List<YearReviewFilmResponse> Responses() => All.Select(film => film.Response).ToList();

    public static T? ExtremeOf<T>(IReadOnlyCollection<T> rated, Func<IEnumerable<T>, IEnumerable<T>> ranking) where T : class =>
        rated.Count < MinRatedFilmsForBestAndWorst ? null : ranking(rated).First();

    private static YearReviewFilmResponse FilmOf(Movie movie, Event night, Participant? proposer, List<int> ratings) => new()
    {
        MovieId = movie.Id,
        TmdbId = movie.TmdbId,
        MediaType = movie.MediaType,
        Title = movie.Title,
        Year = movie.Year,
        PosterPath = movie.PosterPath,
        GenreIds = movie.GenreIds,
        NightDate = night.Date,
        ProposerName = proposer?.Pseudo,
        AverageRating = ratings.Count == 0 ? null : Math.Round(ratings.Average(), 2),
        RatingCount = ratings.Count
    };
}
