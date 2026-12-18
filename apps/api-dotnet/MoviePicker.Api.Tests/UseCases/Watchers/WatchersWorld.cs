using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;

namespace MoviePicker.Api.Tests.UseCases.Watchers;

internal sealed class WatchersWorld
{
    public const int Inception = 27_205;
    public const int Matrix = 603;

    public static readonly DateTimeOffset Now = new(2026, 12, 17, 12, 0, 0, TimeSpan.Zero);

    public InMemoryEventRepository Events { get; } = new();
    public InMemoryParticipantRepository Participants { get; } = new();
    public InMemoryMovieRepository Movies { get; } = new();
    public InMemoryMovieRatingRepository Ratings { get; } = new();
    public InMemoryWatchedTitleRepository WatchedTitles { get; } = new();
    public InMemoryUserRepository Users { get; } = new();
    public InMemoryFollowRepository Follows { get; } = new();
    public InMemoryFriendGroupRepository Groups { get; } = new();

    public TitleWatchers TitleWatchers() =>
        new(Participants, Events, Movies, Ratings, WatchedTitles, new FixedClock(Now));

    public Task<User> UserAsync(string name, bool profilePublic = true, bool watchedPublic = true) =>
        Users.AddAsync(new User
        {
            Email = $"{name.ToLowerInvariant()}-{Guid.NewGuid():N}@example.com",
            DisplayName = name,
            Handle = name.ToLowerInvariant(),
            AvatarId = "avatar-" + name.ToLowerInvariant(),
            IsProfilePublic = profilePublic,
            IsWatchedPublic = watchedPublic,
            CreatedAt = Now.AddYears(-1),
            UpdatedAt = Now.AddYears(-1),
        });

    public Task<Event> NightAsync(string date = "2026-10-01") =>
        Events.AddAsync(new Event
        {
            Title = "Soirée " + date,
            Slug = "slug-" + Guid.NewGuid().ToString("N")[..10],
            Date = date,
            Time = "20:30",
            CreatedAt = Now.AddDays(-90),
            UpdatedAt = Now.AddDays(-90),
        });

    public Task<Participant> JoinAsync(Event night, string pseudo, string? userId) =>
        Participants.AddAsync(new Participant
        {
            EventId = night.Id,
            Pseudo = pseudo,
            UserId = userId,
            CreatedAt = Now.AddDays(-60),
            UpdatedAt = Now.AddDays(-60),
        });

    public Task<Movie> ProposeAsync(
        Event night,
        Participant proposer,
        int tmdbId = Inception,
        MovieMediaType mediaType = MovieMediaType.Movie) =>
        Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = proposer.Id,
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "2010",
            CreatedAt = Now.AddDays(-60),
            UpdatedAt = Now.AddDays(-60),
        });

    public async Task<Movie> WatchedTogetherAsync(
        string date,
        IReadOnlyList<(string Pseudo, string? UserId)> viewers,
        int tmdbId = Inception,
        MovieMediaType mediaType = MovieMediaType.Movie)
    {
        var night = await NightAsync(date);
        Participant? first = null;
        foreach (var (pseudo, userId) in viewers)
        {
            var participant = await JoinAsync(night, pseudo, userId);
            first ??= participant;
        }

        var movie = await ProposeAsync(night, first!, tmdbId, mediaType);
        await Events.UpdateAsync(night with { Winners = TestWinners.Won(movie.Id) });
        return movie;
    }

    public async Task RateAsync(Movie movie, string userId, int value)
    {
        var participants = await Participants.ListByEventIdAsync(movie.EventId);
        var participant = participants.Single(p => p.UserId == userId);
        await Ratings.UpsertAsync(new MovieRating
        {
            EventId = movie.EventId,
            MovieId = movie.Id,
            ParticipantId = participant.Id,
            Value = value,
        });
    }

    public Task<WatchedTitle> WatchedElsewhereAsync(
        string userId,
        int tmdbId = Inception,
        MovieMediaType mediaType = MovieMediaType.Movie,
        int? rating = null) =>
        WatchedTitles.AddIfAbsentAsync(new WatchedTitle
        {
            OwnerId = userId,
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "2010",
            Rating = rating,
            WatchedAt = Now.AddDays(-10),
            CreatedAt = Now.AddDays(-10),
            UpdatedAt = Now.AddDays(-10),
        });

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}
