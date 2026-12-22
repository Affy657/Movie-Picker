using Microsoft.Extensions.Options;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.ListMovies;

public sealed class ListMoviesForEventHandler : IListMoviesForEventHandler
{
    private const int MaxPseudosPerMovie = 30;

    private readonly IEventRepository _eventRepository;
    private readonly IMovieRepository _movieRepository;
    private readonly IVoteRepository _voteRepository;
    private readonly IParticipantRepository _participantRepository;
    private readonly ISeenMarkRepository _seenMarkRepository;
    private readonly IMovieRatingRepository _ratingRepository;
    private readonly IMovieReactionRepository _reactionRepository;
    private readonly IUserRepository _userRepository;
    private readonly ITmdbMovieSearch _tmdbMovieSearch;
    private readonly IPosterImageStore _posterImageStore;
    private readonly ICurrentUserAccessor _currentUserAccessor;
    private readonly MoviePickerOptions _options;

    public ListMoviesForEventHandler(
        IEventRepository eventRepository,
        IMovieRepository movieRepository,
        IVoteRepository voteRepository,
        IParticipantRepository participantRepository,
        ISeenMarkRepository seenMarkRepository,
        IMovieRatingRepository ratingRepository,
        IMovieReactionRepository reactionRepository,
        IUserRepository userRepository,
        ITmdbMovieSearch tmdbMovieSearch,
        IPosterImageStore posterImageStore,
        ICurrentUserAccessor currentUserAccessor,
        IOptions<MoviePickerOptions> options)
    {
        _eventRepository = eventRepository;
        _movieRepository = movieRepository;
        _voteRepository = voteRepository;
        _participantRepository = participantRepository;
        _seenMarkRepository = seenMarkRepository;
        _ratingRepository = ratingRepository;
        _reactionRepository = reactionRepository;
        _userRepository = userRepository;
        _tmdbMovieSearch = tmdbMovieSearch;
        _posterImageStore = posterImageStore;
        _currentUserAccessor = currentUserAccessor;
        _options = options.Value;
    }

    private bool IsCallersOwnParticipant(string? participantId, IReadOnlyList<Participant> eventParticipants)
    {
        if (string.IsNullOrEmpty(participantId))
            return false;
        var currentUserId = _currentUserAccessor.GetUserId();
        if (string.IsNullOrEmpty(currentUserId))
            return false;
        var participant = eventParticipants.FirstOrDefault(p => p.Id == participantId);
        return participant is not null && participant.UserId == currentUserId;
    }

    private static (int Count, IReadOnlyList<string> Pseudos) ResolveSeenSummary(
        string movieId,
        IReadOnlyDictionary<string, SeenMarkAggregate> seenAgg,
        Dictionary<string, Participant> participantById)
    {
        if (!seenAgg.TryGetValue(movieId, out var seen))
            return (0, Array.Empty<string>());
        return (seen.Count, ResolvePseudos(seen.ParticipantIds, participantById));
    }

    private static bool MarkedSeenAutomatically(
        string movieId,
        IReadOnlyDictionary<string, SeenMarkAggregate> seenAgg,
        string? viewerParticipantId) =>
        viewerParticipantId is not null
        && seenAgg.TryGetValue(movieId, out var seen)
        && seen.AutomaticParticipantIds.Contains(viewerParticipantId);

    public async Task<IReadOnlyList<MovieWithScoreResponse>> HandleAsync(
        string slug,
        CatalogLanguage language,
        string? participantId = null,
        CancellationToken ct = default)
    {
        var evt = await _eventRepository.GetRequiredBySlugAsync(slug, ct);
        var movies = await _movieRepository.ListByEventIdAsync(evt.Id, ct);
        return await ToResponsesAsync(evt, movies, participantId, language, ct);
    }

    public async Task<IReadOnlyList<MovieWithScoreResponse>> HandleSelectionAsync(
        string slug,
        IReadOnlyCollection<string> movieIds,
        CatalogLanguage language,
        string? participantId = null,
        CancellationToken ct = default)
    {
        var evt = await _eventRepository.GetRequiredBySlugAsync(slug, ct);
        var selected = await _movieRepository.ListByIdsAsync(movieIds, ct);
        return await ToResponsesAsync(evt, selected.Where(m => m.EventId == evt.Id).ToList(), participantId, language, ct);
    }

    private async Task<IReadOnlyList<MovieWithScoreResponse>> ToResponsesAsync(
        Event evt,
        IReadOnlyList<Movie> movies,
        string? participantId,
        CatalogLanguage language,
        CancellationToken ct)
    {
        var enrichmentTask = BuildEnrichmentMapAsync(movies, language, ct);
        var movieIds = movies.Select(m => m.Id).ToList();
        var voteSummariesTask = _voteRepository.AggregateSummariesByMovieIdsAsync(movieIds, ct);
        var seenAggTask = _seenMarkRepository.AggregateByMovieIdsAsync(evt.Id, movieIds, ct);
        var eventParticipantsTask = _participantRepository.ListByEventIdAsync(evt.Id, ct);
        var ratingsTask = evt.HasWinner
            ? _ratingRepository.ListByEventIdAsync(evt.Id, ct)
            : Task.FromResult<IReadOnlyList<MovieRating>>(Array.Empty<MovieRating>());
        var reactionsTask = _reactionRepository.ListByEventAndMovieIdsAsync(evt.Id, movieIds, ct);
        await Task.WhenAll(voteSummariesTask, seenAggTask, eventParticipantsTask, ratingsTask, reactionsTask);
        var voteSummaries = await voteSummariesTask;
        var seenAgg = await seenAggTask;
        var eventParticipants = await eventParticipantsTask;
        var ratingsByMovie = (await ratingsTask)
            .GroupBy(r => r.MovieId)
            .ToDictionary(g => g.Key, g => (IReadOnlyList<MovieRatingResponse>)g.Select(MovieRatingResponse.FromDomain).ToList());

        var viewerParticipantId = IsCallersOwnParticipant(participantId, eventParticipants) ? participantId : null;
        IReadOnlyDictionary<string, int> myVotes = viewerParticipantId is not null
            ? await _voteRepository.GetParticipantVotesByEventAsync(evt.Id, viewerParticipantId, ct)
            : new Dictionary<string, int>();
        var reactionsByMovie = (await reactionsTask).ToLookup(r => r.MovieId);

        var participantById = eventParticipants.ToDictionary(p => p.Id);
        var viewerUserId = _currentUserAccessor.GetUserId();
        bool Conceals(Movie movie) => evt.ConcealsProposer(
            participantById.GetValueOrDefault(movie.ParticipantId)?.UserId,
            viewerUserId);
        var proposerUserIds = movies
            .Where(m => !Conceals(m))
            .Select(m => participantById.TryGetValue(m.ParticipantId, out var pp) ? pp.UserId : null)
            .Where(id => !string.IsNullOrEmpty(id))
            .Select(id => id!)
            .Distinct()
            .ToList();

        IReadOnlyList<UserCard> proposerUsers = proposerUserIds.Count > 0
            ? await _userRepository.ListCardsByIdsAsync(proposerUserIds, ct)
            : [];
        var userById = proposerUsers.ToDictionary(u => u.Id);

        var enrichmentByKey = await enrichmentTask;

        var list = new List<MovieWithScoreResponse>(movies.Count);
        foreach (var m in evt.InListOrder(movies))
        {
            var votes = voteSummaries.GetValueOrDefault(m.Id, MovieVoteSummary.None);
            participantById.TryGetValue(m.ParticipantId, out var proposer);
            var (seenCount, seenByPseudos) = ResolveSeenSummary(m.Id, seenAgg, participantById);
            enrichmentByKey.TryGetValue((m.TmdbId, m.MediaType), out var enr);

            var activity = new MovieNightActivity(
                votes,
                myVotes.TryGetValue(m.Id, out var mv) ? mv : null,
                seenCount,
                seenByPseudos,
                ResolvePseudos(votes.UpVoterIds, participantById),
                ratingsByMovie.TryGetValue(m.Id, out var ratings) ? ratings : [],
                SummarizeReactions(reactionsByMovie[m.Id], participantById, viewerParticipantId),
                MarkedSeenAutomatically(m.Id, seenAgg, viewerParticipantId));
            var concealed = Conceals(m);
            var shown = TitledInTheReadersLanguage(evt.HideProposalTime(m), enr);
            list.Add(MovieWithScoreResponse.From(
                concealed ? shown with { ParticipantId = string.Empty } : shown,
                _posterImageStore,
                ProposerOf(concealed ? null : proposer, userById),
                activity,
                enr));
        }

        return list;
    }

    private static List<MovieReactionSummaryResponse> SummarizeReactions(
        IEnumerable<MovieReaction> reactions,
        Dictionary<string, Participant> participantById,
        string? viewerParticipantId) =>
        reactions
            .GroupBy(r => r.Reaction)
            .OrderBy(g => g.Key)
            .Select(g => new MovieReactionSummaryResponse(
                g.Key,
                g.Count(),
                ResolvePseudos(g.Select(r => r.ParticipantId), participantById),
                viewerParticipantId is not null && g.Any(r => r.ParticipantId == viewerParticipantId)))
            .ToList();

    private static Movie TitledInTheReadersLanguage(Movie movie, TmdbMovieEnrichment? enrichment) =>
        string.IsNullOrWhiteSpace(enrichment?.Title) ? movie : movie with { Title = enrichment.Title };

    private static MovieProposer ProposerOf(Participant? proposer, Dictionary<string, UserCard> userById) =>
        proposer is null
            ? MovieProposer.None
            : new MovieProposer(proposer.Pseudo, DisplayedPerson.LinkedTo(proposer, userById)?.PublicHandle);

    private Task<IReadOnlyDictionary<(int TmdbId, MovieMediaType MediaType), TmdbMovieEnrichment?>> BuildEnrichmentMapAsync(
        IReadOnlyList<Movie> movies,
        CatalogLanguage language,
        CancellationToken ct) =>
        TmdbEnrichments.LoadAsync(movies.Select(m => (m.TmdbId, m.MediaType)), _tmdbMovieSearch, _options, language, ct);

    private static List<string> ResolvePseudos(
        IEnumerable<string> participantIds,
        Dictionary<string, Participant> participantById)
    {
        var result = new List<string>();
        foreach (var pid in participantIds)
        {
            if (result.Count >= MaxPseudosPerMovie)
                break;
            if (participantById.TryGetValue(pid, out var p) && !string.IsNullOrWhiteSpace(p.Pseudo))
                result.Add(p.Pseudo);
        }
        return result;
    }
}
