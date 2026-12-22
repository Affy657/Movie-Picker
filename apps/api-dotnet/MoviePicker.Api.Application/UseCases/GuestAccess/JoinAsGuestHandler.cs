using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.JoinEvent;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.GuestAccess;

public sealed record GuestJoinResult(JoinEventResult Join, string UserId, string DisplayName, string ReturnToken);

public interface IJoinAsGuestHandler
{
    Task<GuestJoinResult> HandleAsync(string slug, JoinEventRequest request, CancellationToken ct = default);
}

public sealed class JoinAsGuestHandler : IJoinAsGuestHandler
{
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IUserRepository _users;
    private readonly IJoinEventHandler _join;
    private readonly TimeProvider _clock;

    public JoinAsGuestHandler(
        IEventRepository events,
        IParticipantRepository participants,
        IUserRepository users,
        IJoinEventHandler join,
        TimeProvider clock)
    {
        _events = events;
        _participants = participants;
        _users = users;
        _join = join;
        _clock = clock;
    }

    public async Task<GuestJoinResult> HandleAsync(string slug, JoinEventRequest request, CancellationToken ct = default)
    {
        if (AuthInputValidation.ValidateDisplayName(request.Pseudo) is { } invalid)
            throw invalid;
        var pseudo = AuthInputValidation.CleanDisplayName(request.Pseudo);

        var evt = await _events.GetRequiredBySlugAsync(slug, ct);
        var now = _clock.GetUtcNow();
        if (evt.IsFinished(now))
            throw Errors.EventFinished();
        if (evt.Config?.MaxParticipants is { } cap && cap > 0
            && await _participants.CountByEventIdAsync(evt.Id, ct) >= cap)
            throw Errors.EventFull(cap);

        var returnToken = GuestAccount.NewReturnToken();
        var guest = await _users.AddAsync(new User
        {
            DisplayName = pseudo,
            GuestExpiresAt = now.Add(GuestAccount.Retention),
            GuestReturnTokenHash = GuestAccount.HashReturnToken(returnToken),
            CreatedAt = now,
            UpdatedAt = now
        }, ct);

        try
        {
            var joined = await _join.HandleAsync(slug, new JoinEventRequest { Pseudo = pseudo }, guest.Id, ct);
            return new GuestJoinResult(joined, guest.Id, guest.DisplayName, returnToken);
        }
        catch
        {
            await _users.DeleteAsync(guest.Id, CancellationToken.None);
            throw;
        }
    }
}
