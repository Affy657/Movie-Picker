using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Watchers;

public sealed class GetNightWatchersHandler : IGetNightWatchersHandler
{
    public const int MaxTitles = 40;

    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IUserRepository _users;
    private readonly TitleWatchers _watchers;

    public GetNightWatchersHandler(
        IEventRepository events,
        IParticipantRepository participants,
        IUserRepository users,
        TitleWatchers watchers)
    {
        _events = events;
        _participants = participants;
        _users = users;
        _watchers = watchers;
    }

    public async Task<NightWatchersResponse> HandleAsync(
        string slug,
        IReadOnlyCollection<MovieListTitle> titles,
        CancellationToken ct = default)
    {
        var night = await _events.GetBySlugAsync(slug, ct) ?? throw Errors.EventNotFound();
        var asked = titles.Where(title => title.TmdbId > 0).Distinct().Take(MaxTitles).ToList();
        if (asked.Count == 0)
            return new NightWatchersResponse();

        var withAccount = (await _participants.ListByEventIdAsync(night.Id, ct))
            .Where(p => !string.IsNullOrEmpty(p.UserId))
            .ToList();
        if (withAccount.Count == 0)
            return new NightWatchersResponse();

        var users = await _users.ListByIdsAsync(withAccount.Select(p => p.UserId!).Distinct().ToList(), ct);
        var sharing = users.Where(SharesWatchedFilms).Select(user => user.Id).ToList();
        var watches = await _watchers.ListAsync(sharing, asked, ct);
        var participantsByUser = withAccount.ToLookup(p => p.UserId!, StringComparer.Ordinal);

        return new NightWatchersResponse
        {
            Titles = watches
                .GroupBy(watch => watch.Title)
                .Select(group => new NightTitleWatchersResponse
                {
                    TmdbId = group.Key.TmdbId,
                    MediaType = group.Key.MediaType,
                    ParticipantIds = group
                        .SelectMany(watch => participantsByUser[watch.UserId])
                        .Select(p => p.Id)
                        .Distinct(StringComparer.Ordinal)
                        .ToList(),
                })
                .ToList(),
        };
    }

    private static bool SharesWatchedFilms(User user) => user.IsProfilePublic && user.IsWatchedPublic;
}
