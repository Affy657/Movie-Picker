using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ListMovies;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public sealed class AssistantNightCard(
    AssistantToolContext context,
    IGetEventDetailHandler details,
    IListMoviesForEventHandler movies,
    IGetLetterboxdRatingHandler letterboxd)
{
    private const double LetterboxdToTen = 2;
    private const string DrawnPick = "wheel";
    private const string ChosenPick = "manual";

    public async Task<NightDetail> ReadAsync(string slug, NightGroup? group, CancellationToken ct)
    {
        var night = await details.HandleAsync(slug, ct);
        var myParticipantId = night.MyParticipant?.Id;
        var myPseudo = night.MyParticipant?.Pseudo;
        var proposed = await movies.HandleAsync(slug, AssistantToolContext.Language, myParticipantId, ct);
        var ratings = night.Config.LetterboxdRatings
            ? await LetterboxdRatingsAsync(proposed, ct)
            : proposed.ToDictionary(movie => movie.Id, movie => movie.VoteAverage, StringComparer.Ordinal);
        var winners = night.Winners
            .GroupBy(winner => winner.MovieId, StringComparer.Ordinal)
            .ToDictionary(picks => picks.Key, picks => WonBy(picks.Last().PickMethod), StringComparer.Ordinal);
        return new NightDetail(
            night.Slug,
            night.Title,
            night.Date,
            night.Time,
            night.Lifecycle,
            night.IsHost,
            myParticipantId is not null,
            night.Config.Theme,
            night.Participants.Select(participant => participant.Pseudo).ToList(),
            proposed.Select(movie => new NightMovie(
                movie.Id,
                movie.TmdbId,
                AssistantToolContext.Name(movie.MediaType),
                movie.Title,
                movie.Year,
                movie.ProposerPseudo,
                movie.PitchNote,
                movie.Score,
                movie.Up,
                movie.Down,
                movie.MyVote,
                movie.SeenByPseudos,
                winners.ContainsKey(movie.Id),
                movie.Ratings.FirstOrDefault(rating => rating.ParticipantId == myParticipantId)?.Value,
                context.ImageUrl(movie.PosterPath),
                movie.RuntimeMinutes,
                ratings[movie.Id] is > 0 and var rating ? rating : null,
                myPseudo is not null && movie.SeenByPseudos.Contains(myPseudo, StringComparer.Ordinal),
                movie.MySeenAutomatic,
                winners.GetValueOrDefault(movie.Id))).ToList(),
            context.Url(FrontRoutes.EventDetail(night.Slug)),
            night.Config.LetterboxdRatings ? "letterboxd" : "tmdb",
            await context.RatingScaleAsync(ct),
            night.Config.MaxVotesPerParticipant,
            proposed.Count(movie => !movie.ExcludedFromWheel),
            group);
    }

    private static string? WonBy(string pickMethod) =>
        pickMethod switch
        {
            DrawnPick => "draw",
            ChosenPick => "host",
            _ => null
        };

    private async Task<Dictionary<string, double?>> LetterboxdRatingsAsync(
        IReadOnlyList<MovieWithScoreResponse> proposed,
        CancellationToken ct)
    {
        var averages = await Task.WhenAll(proposed.Select(async movie =>
            (movie.Id, Average: movie.MediaType == MovieMediaType.Movie
                ? (await letterboxd.HandleAsync(movie.TmdbId, ct)).Rating?.Average
                : null)));
        return averages.ToDictionary(
            entry => entry.Id,
            entry => entry.Average * LetterboxdToTen,
            StringComparer.Ordinal);
    }
}
