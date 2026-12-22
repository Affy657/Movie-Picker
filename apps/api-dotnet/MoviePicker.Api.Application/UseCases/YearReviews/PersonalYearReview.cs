using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed record PersonalYearReviewData(
    string UserId,
    int Year,
    DateTimeOffset Now,
    YearReviewNights Nights,
    IReadOnlyDictionary<string, User> People);

public static class PersonalYearReview
{
    public const int MaxCompanions = 4;
    public const int MinOtherRatingsForAContrarian = 2;
    public const int MinRatingGapForAContrarian = 3;

    public static PersonalYearReviewResponse Build(PersonalYearReviewData data)
    {
        var participantsByNight = data.Nights.Participants.ToLookup(participant => participant.EventId, StringComparer.Ordinal);
        var nights = YearReviewCalendar.InOrder(data.Nights.Nights
            .Where(night => YearReviewCalendar.Holds(night, data.Year, data.Now)
                && participantsByNight[night.Id].Any(participant => participant.UserId == data.UserId)));
        var films = new YearReviewFilms(nights, data.Nights.Movies, data.Nights.Participants, data.Nights.Ratings);
        var mySeats = data.Nights.Participants
            .Where(participant => participant.UserId == data.UserId)
            .Select(participant => participant.Id)
            .ToHashSet(StringComparer.Ordinal);
        var judged = films.All
            .Select(film => JudgedFilm.Of(film, mySeats))
            .OfType<JudgedFilm>()
            .ToList();
        var ranked = judged.Select(film => film.Mine).Distinct().Skip(1).Any() ? judged : [];

        return new PersonalYearReviewResponse
        {
            Year = data.Year,
            Me = YearReviewPeople.PersonOf(data.People, data.UserId, new YearReviewPersonResponse()),
            NightCount = nights.Count,
            FilmCount = films.All.Count,
            RuntimeMinutes = films.RuntimeMinutes,
            Films = films.Responses(),
            Best = YearReviewFilms.ExtremeOf(ranked, BestFirst)?.Rated(),
            Worst = YearReviewFilms.ExtremeOf(ranked, WorstFirst)?.Rated(),
            Contrarian = ContrarianOf(judged),
            Companions = CompanionsOf(data, nights, participantsByNight)
        };
    }

    private static IOrderedEnumerable<JudgedFilm> BestFirst(IEnumerable<JudgedFilm> judged) =>
        judged
            .OrderByDescending(film => film.Mine)
            .ThenByDescending(film => film.OthersAverage.HasValue)
            .ThenByDescending(film => film.OthersAverage)
            .ThenByDescending(film => film.Film.Order);

    private static IOrderedEnumerable<JudgedFilm> WorstFirst(IEnumerable<JudgedFilm> judged) =>
        judged
            .OrderBy(film => film.Mine)
            .ThenByDescending(film => film.OthersAverage.HasValue)
            .ThenBy(film => film.OthersAverage)
            .ThenByDescending(film => film.Film.Order);

    private static YearReviewContrarianResponse? ContrarianOf(IEnumerable<JudgedFilm> judged)
    {
        var contrarian = judged
            .Where(film => film.Others.Count >= MinOtherRatingsForAContrarian && film.Gap >= MinRatingGapForAContrarian)
            .OrderByDescending(film => film.Gap)
            .ThenByDescending(film => film.Others.Count)
            .ThenByDescending(film => film.Film.Order)
            .FirstOrDefault();
        return contrarian is null
            ? null
            : new YearReviewContrarianResponse
            {
                Film = contrarian.Film.Response,
                Rating = contrarian.Mine,
                OthersAverage = Math.Round(contrarian.Others.Average(), 2)
            };
    }

    private static List<YearReviewCompanionResponse> CompanionsOf(
        PersonalYearReviewData data,
        IEnumerable<Event> nights,
        ILookup<string, Participant> participantsByNight) =>
        nights
            .SelectMany(night => participantsByNight[night.Id]
                .Select(participant => participant.UserId)
                .OfType<string>()
                .Where(userId => userId != data.UserId)
                .Distinct(StringComparer.Ordinal))
            .Where(data.People.ContainsKey)
            .GroupBy(userId => userId, StringComparer.Ordinal)
            .Select(shared => YearReviewPeople.PersonOf(data.People, shared.Key, new YearReviewCompanionResponse { NightCount = shared.Count() }))
            .OrderByDescending(companion => companion.NightCount)
            .ThenBy(companion => companion.DisplayName, StringComparer.InvariantCultureIgnoreCase)
            .ThenBy(companion => companion.UserId, StringComparer.Ordinal)
            .Take(MaxCompanions)
            .ToList();

    private sealed record JudgedFilm(YearReviewFilm Film, int Mine, IReadOnlyList<int> Others)
    {
        public double? OthersAverage => Others.Count == 0 ? null : Others.Average();

        public double Gap => Math.Abs(Mine - Others.Average());

        public YearReviewRatedFilmResponse Rated() => new() { Film = Film.Response, Rating = Mine };

        public static JudgedFilm? Of(YearReviewFilm film, HashSet<string> mySeats)
        {
            var mine = film.Ratings.FirstOrDefault(rating => mySeats.Contains(rating.ParticipantId));
            if (mine is null)
                return null;
            var others = film.Ratings
                .Where(rating => !mySeats.Contains(rating.ParticipantId))
                .Select(rating => rating.Value)
                .ToList();
            return new JudgedFilm(film, mine.Value, others);
        }
    }
}
