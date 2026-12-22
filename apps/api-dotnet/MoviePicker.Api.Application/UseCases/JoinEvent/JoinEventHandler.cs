using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.JoinEvent;

public sealed class JoinEventHandler : IJoinEventHandler
{
    private const int MaxPseudoLength = 100;
    private const int MaxJoinAttempts = 3;

    private readonly IEventRepository _eventRepository;
    private readonly IParticipantRepository _participantRepository;
    private readonly IUserRepository _userRepository;
    private readonly IPushSubscriptionRepository _pushSubscriptions;
    private readonly IPushNotificationSender _pushSender;
    private readonly IUserNotificationRepository _notifications;
    private readonly IUsageRecorder _usage;
    private readonly IWatchedSeenMarks _seenMarks;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ILogger<JoinEventHandler> _logger;
    private readonly TimeProvider _clock;

    public JoinEventHandler(
        IEventRepository eventRepository,
        IParticipantRepository participantRepository,
        IUserRepository userRepository,
        IPushSubscriptionRepository pushSubscriptions,
        IPushNotificationSender pushSender,
        IUserNotificationRepository notifications,
        IUsageRecorder usage,
        IWatchedSeenMarks seenMarks,
        IUnitOfWork unitOfWork,
        ILogger<JoinEventHandler> logger,
        TimeProvider clock)
    {
        _eventRepository = eventRepository;
        _participantRepository = participantRepository;
        _userRepository = userRepository;
        _pushSubscriptions = pushSubscriptions;
        _pushSender = pushSender;
        _notifications = notifications;
        _usage = usage;
        _seenMarks = seenMarks;
        _unitOfWork = unitOfWork;
        _logger = logger;
        _clock = clock;
    }

    public async Task<JoinEventResult> HandleAsync(string slug, JoinEventRequest request, string authenticatedUserId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(authenticatedUserId))
            throw Errors.AccountRequired();

        var evt = await _eventRepository.GetRequiredBySlugAsync(slug, ct);

        if (evt.IsFinished(_clock.GetUtcNow()))
            throw Errors.EventFinished();

        if (evt.HasRemoved(authenticatedUserId))
            throw Errors.RemovedFromEvent();

        var userId = authenticatedUserId;
        var alreadyLinked = await _participantRepository.FindByEventAndUserIdAsync(evt.Id, userId, ct);
        if (alreadyLinked is not null)
            return AlreadyJoined(alreadyLinked);

        var requestedPseudo = request.Pseudo.Trim();
        var joiner = await FindJoinerAsync(evt, userId);
        for (var attempt = 0; attempt < MaxJoinAttempts; attempt++)
        {
            var pseudo = await AvailablePseudoAsync(evt.Id, requestedPseudo, ct);
            try
            {
                var created = await InsertAsync(slug, evt, NewParticipant(evt.Id, pseudo, userId, joiner?.IsGuest ?? false), ct);
                await _seenMarks.MarkNewcomerAsync(evt, created, CancellationToken.None);
                await NotifyHostAsync(evt, created.Pseudo, joiner, CancellationToken.None);
                await CountArrivalAsync(joiner);
                return new JoinEventResult
                {
                    Participant = ParticipantResponse.FromDomain(created),
                    IsNew = true,
                    Message = string.Empty
                };
            }
            catch (ParticipantConflictException conflict) when (conflict.Collision == ParticipantCollision.SameAccount)
            {
                var linked = await _participantRepository.FindByEventAndUserIdAsync(evt.Id, userId, ct);
                if (linked is not null)
                    return AlreadyJoined(linked);
                throw;
            }
            catch (ParticipantConflictException conflict) when (conflict.Collision == ParticipantCollision.SamePseudo)
            {
                _logger.LogInformation(conflict, "Pseudo taken concurrently in movie night {EventId}, joining again", evt.Id);
            }
        }

        throw Errors.ConcurrentUpdate();
    }

    private static JoinEventResult AlreadyJoined(Participant participant) => new()
    {
        Participant = ParticipantResponse.FromDomain(participant),
        IsNew = false,
        Message = "Already joined with this account"
    };

    private Participant NewParticipant(string eventId, string pseudo, string userId, bool isGuest)
    {
        var now = _clock.GetUtcNow();
        return new Participant
        {
            Id = string.Empty,
            EventId = eventId,
            Pseudo = pseudo,
            UserId = userId,
            IsGuest = isGuest,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    private async Task<string> AvailablePseudoAsync(string eventId, string requested, CancellationToken ct)
    {
        var taken = (await _participantRepository.ListByEventIdAsync(eventId, ct))
            .Select(p => p.Pseudo)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (!taken.Contains(requested))
            return requested;

        var rank = 1;
        string candidate;
        do
        {
            rank++;
            var suffix = $" {rank}";
            candidate = TextTruncation.ToMaxLength(requested, MaxPseudoLength - suffix.Length) + suffix;
        }
        while (taken.Contains(candidate));

        return candidate;
    }

    private async Task<Participant> InsertAsync(string slug, Event evt, Participant participant, CancellationToken ct)
    {
        var inserted = participant;
        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                await _eventRepository.LockForWriteAsync(evt.Id, token);
                var current = await _eventRepository.GetRequiredBySlugAsync(slug, token);
                if (current.HasRemoved(participant.UserId))
                    throw Errors.RemovedFromEvent();
                if (current.Config?.MaxParticipants is { } cap && cap > 0)
                {
                    var currentCount = await _participantRepository.CountByEventIdAsync(evt.Id, token);
                    if (currentCount >= cap)
                        throw Errors.EventFull(cap);
                }
                inserted = await _participantRepository.AddAsync(participant, token);
            },
            ct);
        return inserted;
    }

    private async Task<User?> FindJoinerAsync(Event evt, string joinerUserId)
    {
        try
        {
            return await _userRepository.GetByIdAsync(joinerUserId, CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Joiner lookup failed for movie night {EventId}", evt.Id);
            return null;
        }
    }

    private async Task CountArrivalAsync(User? joiner)
    {
        if (joiner is not null)
            await _usage.RecordAsync(UsageCount.EventJoined(joiner.CreatedAt, _clock.GetUtcNow()), CancellationToken.None);
    }

    private async Task NotifyHostAsync(Event evt, string joinerPseudo, User? joiner, CancellationToken ct)
    {
        try
        {
            if (string.IsNullOrEmpty(evt.CreatorUserId))
                return;

            var host = await _userRepository.GetByIdAsync(evt.CreatorUserId, ct);
            if (host is null || !host.NotifiesOn(UserNotificationType.ParticipantJoined))
                return;

            var subscriptions = await _pushSubscriptions.ListByUserIdAsync(evt.CreatorUserId, ct);
            if (subscriptions.Count > 0)
            {
                var message = ServerCopy.Push.ParticipantJoined(joinerPseudo, evt.Title).ToMessage(
                    tag: $"join-{evt.Id}",
                    url: FrontRoutes.EventDetail(evt.Slug));

                await PushFanOut.SendToAllAsync(_pushSender, subscriptions, message, ct);
            }

            await _notifications.AddAsync(new UserNotification
            {
                UserId = evt.CreatorUserId,
                Type = UserNotificationType.ParticipantJoined,
                EventId = evt.Id,
                EventSlug = evt.Slug,
                EventTitle = evt.Title,
                IsRead = false,
                CreatedAt = _clock.GetUtcNow()
            }.WithActor(joiner), ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Join notification failed for movie night {EventId}", evt.Id);
        }
    }
}
