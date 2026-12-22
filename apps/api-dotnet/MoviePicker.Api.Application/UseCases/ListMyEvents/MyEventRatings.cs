using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.ListMyEvents;

internal sealed record WinnerRatingSummary(double? Average, double? MyRating);

internal sealed record MyEventRatingSummary(
    IReadOnlyDictionary<string, WinnerRatingSummary> ByWinnerId,
    double? Average,
    double? MyRating,
    bool HasWinnerToRate);

internal sealed class MyEventRatings
{
    public static readonly MyEventRatings None = new([], [], new HashSet<string>());

    private readonly ILookup<string, MovieRating> _ratingsByEventId;
    private readonly Dictionary<string, string> _myParticipantIdByEventId;
    private readonly IReadOnlySet<string> _ratingOpenEventIds;

    public MyEventRatings(
        IEnumerable<MovieRating> ratings,
        IEnumerable<Participant> myParticipations,
        IReadOnlySet<string> ratingOpenEventIds)
    {
        _ratingsByEventId = ratings.ToLookup(r => r.EventId);
        _myParticipantIdByEventId = myParticipations
            .DistinctBy(p => p.EventId)
            .ToDictionary(p => p.EventId, p => p.Id);
        _ratingOpenEventIds = ratingOpenEventIds;
    }

    public MyEventRatingSummary SummaryOf(string eventId, IReadOnlyCollection<string> winnerIds)
    {
        var ratingsByWinnerId = _ratingsByEventId[eventId].ToLookup(r => r.MovieId, StringComparer.Ordinal);
        var myParticipantId = _myParticipantIdByEventId.GetValueOrDefault(eventId);
        var byWinnerId = winnerIds
            .Distinct(StringComparer.Ordinal)
            .ToDictionary(
                winnerId => winnerId,
                winnerId => SummaryOfWinner(ratingsByWinnerId[winnerId].ToList(), myParticipantId),
                StringComparer.Ordinal);
        var hasWinnerToRate = myParticipantId is not null
            && _ratingOpenEventIds.Contains(eventId)
            && byWinnerId.Values.Any(winner => winner.MyRating is null);

        return new MyEventRatingSummary(
            byWinnerId,
            byWinnerId.Values.Average(winner => winner.Average),
            byWinnerId.Values.Average(winner => winner.MyRating),
            hasWinnerToRate);
    }

    private static WinnerRatingSummary SummaryOfWinner(List<MovieRating> ratings, string? myParticipantId) =>
        new(
            ratings.Count == 0 ? null : ratings.Average(r => r.Value),
            ratings.Find(r => r.ParticipantId == myParticipantId)?.Value);
}
