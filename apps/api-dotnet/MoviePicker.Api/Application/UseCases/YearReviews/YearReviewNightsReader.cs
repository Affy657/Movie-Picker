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

    public async Task<YearReviewNights> ReadAsync(IReadOnlyList<string> accountIds, int year, DateTimeOffset now, CancellationToken ct)
    {
        var nights = await HeldNightsOfAsync(accountIds, year, now, ct);
        if (nights.Count == 0)
            return new YearReviewNights([], [], [], []);

        var nightIds = nights.Select(night => night.Id).ToList();
        var participantsTask = _participants.ListByEventIdsAsync(nightIds, ct);
        var moviesTask = _movies.ListByEventIdsAsync(nightIds, ct);
        var ratingsTask = _ratings.ListByEventIdsAsync(nightIds, ct);
        await Task.WhenAll(participantsTask, moviesTask, ratingsTask);
        return new YearReviewNights(nights, participantsTask.Result, moviesTask.Result, ratingsTask.Result);
    }

    private async Task<List<Event>> HeldNightsOfAsync(IReadOnlyList<string> accountIds, int year, DateTimeOffset now, CancellationToken ct)
    {
        var joined = await Task.WhenAll(accountIds.Select(accountId =>
            _participants.ListByUserIdAsync(accountId, GetFriendGroupRankingHandler.NightsPerMemberCap, ct)));
        var nightIds = joined.SelectMany(participants => participants)
            .Select(participant => participant.EventId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (nightIds.Count == 0)
            return [];

        return (await _events.ListByIdsAsync(nightIds, ct))
            .Where(night => YearReviewCalendar.Holds(night, year, now))
            .ToList();
    }
}
