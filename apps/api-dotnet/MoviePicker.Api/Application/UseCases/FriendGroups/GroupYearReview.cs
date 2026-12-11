using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed record GroupYearReviewData(
    FriendGroup Group,
    int Year,
    DateTimeOffset Now,
    IReadOnlyList<Event> Nights,
    IReadOnlyList<Participant> Participants,
    IReadOnlyList<Movie> Movies,
    IReadOnlyList<MovieRating> Ratings,
    IReadOnlyDictionary<string, User> People,
    YearReviewAudience Audience = YearReviewAudience.Members);

public enum YearReviewAudience
{
    Members,
    Public
}

public static class GroupYearReview
{
    public const int MinMembersAtANight = 2;
    public const int MinRatingsForASplit = 3;
    public const int MinRatingGapForASplit = 3;
    public const int MinRatingsForAnAgreement = 3;
    public const int MaxRatingGapForAnAgreement = 2;
    public const double MinAverageForAnAgreement = 7;
    public const int MaxAgreedFilms = 3;

    public static bool IsOpen(int year, DateTimeOffset now) => YearReviewCalendar.IsOpen(year, now);

    public static IReadOnlyList<string> MemberIdsOf(FriendGroup group) =>
        [group.OwnerId, .. group.Members.Select(member => member.UserId)];

    public static bool Counts(Event night, FriendGroup group, int year, DateTimeOffset now, IEnumerable<Participant> participantsOfNight, YearReviewAudience audience = YearReviewAudience.Members)
    {
        if (!YearReviewCalendar.Holds(night, year, now))
            return false;
        if (group.KeepsNight(night))
            return true;
        if (audience == YearReviewAudience.Public)
            return false;
        var members = MemberIdsOf(group).ToHashSet(StringComparer.Ordinal);
        return participantsOfNight
            .Where(participant => participant.UserId is { } userId && members.Contains(userId))
            .Select(participant => participant.UserId)
            .Distinct(StringComparer.Ordinal)
            .Count() >= MinMembersAtANight;
    }

    public static GroupYearReviewResponse Build(GroupYearReviewData data)
    {
        var participantsByNight = data.Participants.ToLookup(participant => participant.EventId, StringComparer.Ordinal);
        var nights = YearReviewCalendar.InOrder(data.Nights
            .Where(night => Counts(night, data.Group, data.Year, data.Now, participantsByNight[night.Id], data.Audience)));
        var films = new YearReviewFilms(nights, data.Movies, data.Participants, data.Ratings);
        var rated = films.All.Where(film => film.Values.Count > 0).ToList();

        return new GroupYearReviewResponse
        {
            Year = data.Year,
            GroupName = data.Group.Name,
            Members = MemberIdsOf(data.Group).Select(id => YearReviewPeople.PersonOf(data.People, id, new YearReviewPersonResponse())).ToList(),
            NightCount = nights.Count,
            FilmCount = films.All.Count,
            RuntimeMinutes = films.RuntimeMinutes,
            Films = films.Responses(),
            Best = YearReviewFilms.ExtremeOf(rated, BestFirst)?.Response,
            Worst = YearReviewFilms.ExtremeOf(rated, WorstFirst)?.Response,
            TopProposers = TopProposersOf(data, films),
            MostDivisive = MostDivisiveOf(films),
            Agreed = AgreedOf(films),
            Regulars = RegularsOf(data, nights, participantsByNight)
        };
    }

    private static IOrderedEnumerable<YearReviewFilm> BestFirst(IEnumerable<YearReviewFilm> rated) =>
        rated
            .OrderByDescending(film => film.Response.AverageRating)
            .ThenByDescending(film => film.Values.Count)
            .ThenByDescending(film => film.Order);

    private static IOrderedEnumerable<YearReviewFilm> WorstFirst(IEnumerable<YearReviewFilm> rated) =>
        rated
            .OrderBy(film => film.Response.AverageRating)
            .ThenByDescending(film => film.Values.Count)
            .ThenByDescending(film => film.Order);

    private static YearReviewSplitResponse? MostDivisiveOf(YearReviewFilms films)
    {
        var split = films.All
            .Where(film => film.Values.Count >= MinRatingsForASplit && GapOf(film) >= MinRatingGapForASplit)
            .OrderByDescending(GapOf)
            .ThenByDescending(film => film.Values.Count)
            .ThenByDescending(film => film.Order)
            .FirstOrDefault();
        return split is null ? null : new YearReviewSplitResponse { Film = split.Response, Ratings = split.Values };
    }

    private static List<YearReviewFilmResponse> AgreedOf(YearReviewFilms films) =>
        films.All
            .Where(film => film.Values.Count >= MinRatingsForAnAgreement
                && GapOf(film) <= MaxRatingGapForAnAgreement
                && film.Values.Average() >= MinAverageForAnAgreement)
            .OrderByDescending(film => film.Response.AverageRating)
            .ThenByDescending(film => film.Values.Count)
            .ThenByDescending(film => film.Order)
            .Take(MaxAgreedFilms)
            .Select(film => film.Response)
            .ToList();

    private static List<YearReviewCompanionResponse> RegularsOf(
        GroupYearReviewData data,
        IEnumerable<Event> nights,
        ILookup<string, Participant> participantsByNight)
    {
        var members = MemberIdsOf(data.Group);
        return nights
            .SelectMany(night => participantsByNight[night.Id]
                .Select(participant => participant.UserId)
                .OfType<string>()
                .Where(members.Contains)
                .Distinct(StringComparer.Ordinal))
            .GroupBy(userId => userId, StringComparer.Ordinal)
            .Select(seats => YearReviewPeople.PersonOf(data.People, seats.Key, new YearReviewCompanionResponse { NightCount = seats.Count() }))
            .OrderByDescending(regular => regular.NightCount)
            .ThenBy(regular => IndexOf(members, regular.UserId))
            .ToList();
    }

    private static int GapOf(YearReviewFilm film) => film.Values[^1] - film.Values[0];

    private static List<YearReviewProposerResponse> TopProposersOf(GroupYearReviewData data, YearReviewFilms films)
    {
        var members = MemberIdsOf(data.Group);
        return films.All
            .Where(film => film.ProposerUserId is { } userId && members.Contains(userId))
            .GroupBy(film => film.ProposerUserId!, StringComparer.Ordinal)
            .Select(wins => YearReviewPeople.PersonOf(data.People, wins.Key, new YearReviewProposerResponse { WinningCount = wins.Count() }))
            .OrderByDescending(proposer => proposer.WinningCount)
            .ThenBy(proposer => IndexOf(members, proposer.UserId))
            .ToList();
    }

    private static int IndexOf(IReadOnlyList<string> members, string? userId)
    {
        for (var index = 0; index < members.Count; index++)
        {
            if (members[index] == userId)
                return index;
        }
        return members.Count;
    }
}
