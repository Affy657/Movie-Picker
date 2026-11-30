using System.Globalization;
using MoviePicker.Api.Application.DTOs;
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
    public const int OpeningMonth = 12;
    public const int MinMembersAtANight = 2;
    public const int MinRatedFilmsForBestAndWorst = 2;
    public const int MinRatingsForASplit = 3;
    public const int MinRatingGapForASplit = 3;

    public static bool IsOpen(int year, DateTimeOffset now) =>
        year >= DateTime.MinValue.Year
        && year <= now.UtcDateTime.Year
        && now.UtcDateTime >= new DateTime(year, OpeningMonth, 1, 0, 0, 0, DateTimeKind.Utc);

    public static IReadOnlyList<string> MemberIdsOf(FriendGroup group) =>
        [group.OwnerId, .. group.Members.Select(member => member.UserId)];

    public static bool Counts(Event night, FriendGroup group, int year, DateTimeOffset now, IEnumerable<Participant> participantsOfNight, YearReviewAudience audience = YearReviewAudience.Members)
    {
        if (!night.HasWinner || !night.IsOver(now) || !IsIn(night, year))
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

    private static bool IsIn(Event night, int year) =>
        night.Date.StartsWith(year.ToString(CultureInfo.InvariantCulture) + "-", StringComparison.Ordinal);

    public static GroupYearReviewResponse Build(GroupYearReviewData data)
    {
        var participantsByNight = data.Participants.ToLookup(participant => participant.EventId, StringComparer.Ordinal);
        var nights = data.Nights
            .Where(night => Counts(night, data.Group, data.Year, data.Now, participantsByNight[night.Id], data.Audience))
            .OrderBy(night => night.Date, StringComparer.Ordinal)
            .ThenBy(night => night.Time, StringComparer.Ordinal)
            .ToList();
        var films = new YearFilms(data, nights);

        return new GroupYearReviewResponse
        {
            Year = data.Year,
            GroupName = data.Group.Name,
            Members = MemberIdsOf(data.Group).Select(id => PersonOf(data.People, id, new YearReviewPersonResponse())).ToList(),
            NightCount = nights.Count,
            FilmCount = films.All.Count,
            RuntimeMinutes = films.RuntimeMinutes,
            Films = films.All.Select(film => film.Response).ToList(),
            Best = films.Best,
            Worst = films.Worst,
            TopProposers = TopProposersOf(data, films),
            MostDivisive = films.MostDivisive
        };
    }

    private static List<YearReviewProposerResponse> TopProposersOf(GroupYearReviewData data, YearFilms films)
    {
        var members = MemberIdsOf(data.Group);
        return films.All
            .Where(film => film.ProposerUserId is { } userId && members.Contains(userId))
            .GroupBy(film => film.ProposerUserId!, StringComparer.Ordinal)
            .Select(wins => PersonOf(data.People, wins.Key, new YearReviewProposerResponse { WinningCount = wins.Count() }))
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

    private static T PersonOf<T>(IReadOnlyDictionary<string, User> people, string userId, T person) where T : YearReviewPersonResponse
    {
        var user = people.GetValueOrDefault(userId);
        person.UserId = userId;
        person.DisplayName = user?.DisplayName ?? string.Empty;
        person.AvatarId = user?.DisplayedAvatarId;
        return person;
    }

    private sealed record YearFilm(YearReviewFilmResponse Response, string? ProposerUserId, IReadOnlyList<int> Ratings, int Order);

    private sealed class YearFilms
    {
        public YearFilms(GroupYearReviewData data, IReadOnlyList<Event> nights)
        {
            var movies = data.Movies.ToDictionary(movie => movie.Id, StringComparer.Ordinal);
            var participants = data.Participants.ToDictionary(participant => participant.Id, StringComparer.Ordinal);
            var ratings = data.Ratings.ToLookup(rating => rating.MovieId, StringComparer.Ordinal);
            var all = new List<YearFilm>();
            var runtimes = new List<int>();
            foreach (var night in nights)
            {
                foreach (var winner in night.Winners)
                {
                    if (!movies.TryGetValue(winner.MovieId, out var movie))
                        continue;
                    if (winner.RuntimeMinutes is { } runtime)
                        runtimes.Add(runtime);
                    var proposer = night.HasAnonymousProposals ? null : participants.GetValueOrDefault(movie.ParticipantId);
                    var values = ratings[movie.Id].Select(rating => rating.Value).Order().ToList();
                    all.Add(new YearFilm(FilmOf(movie, night, proposer, values), proposer?.UserId, values, all.Count));
                }
            }
            All = all;
            Rated = all.Where(film => film.Ratings.Count > 0).ToList();
            RuntimeMinutes = runtimes.Count == 0 ? null : runtimes.Sum();
        }

        public List<YearFilm> All { get; }

        public int? RuntimeMinutes { get; }

        private List<YearFilm> Rated { get; }

        public YearReviewFilmResponse? Best => Rated.Count < MinRatedFilmsForBestAndWorst
            ? null
            : Rated
                .OrderByDescending(film => film.Response.AverageRating)
                .ThenByDescending(film => film.Ratings.Count)
                .ThenByDescending(film => film.Order)
                .First().Response;

        public YearReviewFilmResponse? Worst => Rated.Count < MinRatedFilmsForBestAndWorst
            ? null
            : Rated
                .OrderBy(film => film.Response.AverageRating)
                .ThenByDescending(film => film.Ratings.Count)
                .ThenByDescending(film => film.Order)
                .First().Response;

        public YearReviewSplitResponse? MostDivisive
        {
            get
            {
                var split = All
                    .Where(film => film.Ratings.Count >= MinRatingsForASplit && GapOf(film) >= MinRatingGapForASplit)
                    .OrderByDescending(GapOf)
                    .ThenByDescending(film => film.Ratings.Count)
                    .ThenByDescending(film => film.Order)
                    .FirstOrDefault();
                return split is null ? null : new YearReviewSplitResponse { Film = split.Response, Ratings = split.Ratings };
            }
        }

        private static int GapOf(YearFilm film) => film.Ratings[^1] - film.Ratings[0];

        private static YearReviewFilmResponse FilmOf(Movie movie, Event night, Participant? proposer, List<int> ratings) => new()
        {
            MovieId = movie.Id,
            TmdbId = movie.TmdbId,
            MediaType = movie.MediaType,
            Title = movie.Title,
            Year = movie.Year,
            PosterPath = movie.PosterPath,
            NightDate = night.Date,
            ProposerName = proposer?.Pseudo,
            AverageRating = ratings.Count == 0 ? null : Math.Round(ratings.Average(), 2),
            RatingCount = ratings.Count
        };
    }
}
