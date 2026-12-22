using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed record NightRecords(
    IReadOnlyList<Participant> Participants,
    IReadOnlyList<Movie> Movies,
    IReadOnlyList<MovieRating> Ratings);

public static class AccountNights
{
    public const int PerAccountCap = 500;

    public static async Task<List<Event>> JoinedByAsync(
        IParticipantRepository participants,
        IEventRepository events,
        IEnumerable<string> accountIds,
        Func<Event, bool> keep,
        CancellationToken ct)
    {
        var joined = await Task.WhenAll(accountIds.Select(accountId =>
            participants.ListByUserIdAsync(accountId, PerAccountCap, ct)));
        var nightIds = joined.SelectMany(seats => seats)
            .Select(participant => participant.EventId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (nightIds.Count == 0)
            return [];

        return (await events.ListByIdsAsync(nightIds, ct)).Where(keep).ToList();
    }

    public static async Task<NightRecords> RecordsOfAsync(
        IParticipantRepository participants,
        IMovieRepository movies,
        IMovieRatingRepository ratings,
        IReadOnlyCollection<string> nightIds,
        CancellationToken ct)
    {
        var participantsTask = participants.ListByEventIdsAsync(nightIds, ct);
        var moviesTask = movies.ListByEventIdsAsync(nightIds, ct);
        var ratingsTask = ratings.ListByEventIdsAsync(nightIds, ct);
        await Task.WhenAll(participantsTask, moviesTask, ratingsTask);
        return new NightRecords(participantsTask.Result, moviesTask.Result, ratingsTask.Result);
    }
}
