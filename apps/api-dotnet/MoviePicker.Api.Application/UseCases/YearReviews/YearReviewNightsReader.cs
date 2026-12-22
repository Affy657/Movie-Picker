using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed record YearReviewNights(
    IReadOnlyList<Event> Nights,
    IReadOnlyList<Participant> Participants,
    IReadOnlyList<Movie> Movies,
    IReadOnlyList<MovieRating> Ratings);

public sealed class YearReviewNightsReader
{
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IMovieRepository _movies;
    private readonly IMovieRatingRepository _ratings;

    public YearReviewNightsReader(
        IEventRepository events,
        IParticipantRepository participants,
        IMovieRepository movies,
        IMovieRatingRepository ratings)
    {
        _events = events;
        _participants = participants;
        _movies = movies;
        _ratings = ratings;
    }

    public async Task<YearReviewNights> ReadAsync(IReadOnlyList<string> accountIds, int year, DateTimeOffset now, CancellationToken ct) =>
        await WithRecordsAsync(await HeldNightsOfAsync(accountIds, year, now, ct), ct);

    public async Task<YearReviewNights> ReadGroupAsync(string groupId, int year, DateTimeOffset now, CancellationToken ct)
    {
        var nights = await HeldByGroupAsync(groupId, now, ct);
        return await WithRecordsAsync([.. nights.Where(night => YearReviewCalendar.Holds(night, year, now))], ct);
    }

    public Task<List<Event>> JoinedByAsync(string accountId, CancellationToken ct) =>
        AccountNights.JoinedByAsync(_participants, _events, [accountId], night => night.HasWinner, ct);

    public Task<IReadOnlyList<Event>> HeldByGroupAsync(string groupId, DateTimeOffset now, CancellationToken ct) =>
        _events.ListLatestHeldByGroupIdAsync(groupId, now, AccountNights.PerAccountCap, ct);

    private async Task<YearReviewNights> WithRecordsAsync(List<Event> nights, CancellationToken ct)
    {
        if (nights.Count == 0)
            return new YearReviewNights([], [], [], []);

        var records = await AccountNights.RecordsOfAsync(_participants, _movies, _ratings, nights.Select(night => night.Id).ToList(), ct);
        return new YearReviewNights(nights, records.Participants, records.Movies, records.Ratings);
    }

    private Task<List<Event>> HeldNightsOfAsync(IReadOnlyList<string> accountIds, int year, DateTimeOffset now, CancellationToken ct) =>
        AccountNights.JoinedByAsync(_participants, _events, accountIds, night => YearReviewCalendar.Holds(night, year, now), ct);
}
