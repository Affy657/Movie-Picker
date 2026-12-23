using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Posters;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoIndexInitializer : IHostedService
{
    private readonly IMongoDatabase _database;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeProvider _clock;
    private readonly ILogger<MongoIndexInitializer> _logger;

    public MongoIndexInitializer(
        IMongoDatabase database,
        IServiceScopeFactory scopeFactory,
        TimeProvider clock,
        ILogger<MongoIndexInitializer> logger)
    {
        _database = database;
        _scopeFactory = scopeFactory;
        _clock = clock;
        _logger = logger;
    }

    public string MarkerId => BuildPlan(_database).MarkerId;

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        var plan = BuildPlan(_database);
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var history = scope.ServiceProvider.GetRequiredService<IMigrationHistoryRepository>();
            if (await history.IsAppliedAsync(plan.MarkerId, cancellationToken))
            {
                _logger.LogInformation("MongoDB indexes already up to date ({MarkerId}).", plan.MarkerId);
                return;
            }

            await plan.ExecuteAsync(cancellationToken);
            await history.MarkAppliedAsync(plan.MarkerId, plan.StepCount, _clock.GetUtcNow(), cancellationToken);
            _logger.LogInformation("MongoDB indexes created ({MarkerId}).", plan.MarkerId);
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException("MongoDB index creation failed at startup", ex);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    internal static MongoIndexPlan BuildPlan(IMongoDatabase database)
    {
        var plan = new MongoIndexPlan(database);
        EnsureUserIndexes(plan);
        EnsureEventIndexes(plan);
        EnsureParticipantIndexes(plan);
        EnsureMovieIndexes(plan);
        EnsureVoteIndexes(plan);
        EnsureAuthSessionIndexes(plan);
        EnsureSeenMarkIndexes(plan);
        EnsureMovieReactionIndexes(plan);
        EnsureMovieRatingIndexes(plan);
        EnsurePasswordResetTokenIndexes(plan);
        EnsureEmailVerificationTokenIndexes(plan);
        EnsureAssistantIndexes(plan);
        EnsureKnownDeviceIndexes(plan);
        EnsurePushSubscriptionIndexes(plan);
        EnsureFollowIndexes(plan);
        EnsureWatchlistIndexes(plan);
        EnsureMovieListIndexes(plan);
        EnsureFriendGroupIndexes(plan);
        EnsureWatchedTitleIndexes(plan);
        EnsureSavedListIndexes(plan);
        EnsureUserNotificationIndexes(plan);
        EnsureKofiWebhookLogIndexes(plan);
        EnsurePushDedupIndexes(plan);
        EnsureNotificationOutboxIndexes(plan);
        EnsureLetterboxdImportIndexes(plan);
        EnsureRateLimitCounterIndexes(plan);
        EnsureSharedCacheIndexes(plan);
        EnsurePosterCacheIndexes(plan);
        EnsureAvatarPhotoIndexes(plan);
        EnsureBannerPhotoIndexes(plan);
        EnsureEventPresenceIndexes(plan);
        EnsureServiceStatusIndexes(plan);
        EnsureAdminAuditIndexes(plan);
        EnsurePhotoReportIndexes(plan);
        return plan;
    }

    private static void EnsureUserIndexes(MongoIndexPlan plan)
    {
        var email = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(x => x.Email),
            new CreateIndexOptions<UserDocument>
            {
                Name = "users_email_present_unique",
                Unique = true,
                PartialFilterExpression = Builders<UserDocument>.Filter.Exists(x => x.Email, true)
            });
        var emailFingerprint = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(x => x.EmailFingerprint),
            new CreateIndexOptions<UserDocument>
            {
                Name = "users_emailFingerprint_present_unique",
                Unique = true,
                PartialFilterExpression = Builders<UserDocument>.Filter.Exists(x => x.EmailFingerprint, true)
            });
        var handle = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(x => x.Handle),
            new CreateIndexOptions<UserDocument>
            {
                Name = "users_handle_unique",
                Unique = true,
                PartialFilterExpression = Builders<UserDocument>.Filter.Exists(x => x.Handle, true)
            });
        var updatedAt = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Descending(x => x.UpdatedAt),
            new CreateIndexOptions { Name = "users_updatedAt" });
        var identity = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys
                .Ascending("identities.provider")
                .Ascending("identities.subject"),
            new CreateIndexOptions { Name = "users_identities_provider_subject_unique", Unique = true, Sparse = true });
        var passkeyCredential = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending("passkeys.credentialId"),
            new CreateIndexOptions<UserDocument>
            {
                Name = MongoUserRepository.PasskeyCredentialIndexName,
                Unique = true,
                PartialFilterExpression = Builders<UserDocument>.Filter.Exists("passkeys.credentialId", true)
            });
        var guestExpiry = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(x => x.GuestExpiresAt),
            new CreateIndexOptions { Name = "users_guestExpiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        var guestReturnToken = new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(x => x.GuestReturnTokenHash),
            new CreateIndexOptions<UserDocument>
            {
                Name = "users_guestReturnTokenHash_unique",
                Unique = true,
                PartialFilterExpression = Builders<UserDocument>.Filter.Exists(x => x.GuestReturnTokenHash, true)
            });
        plan.DropIfExists<UserDocument>("users", "users_email_unique");
        plan.Create("users", email, emailFingerprint, handle, updatedAt, identity, passkeyCredential, guestExpiry, guestReturnToken);
    }

    private static void EnsureEventIndexes(MongoIndexPlan plan)
    {
        var slug = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.Slug),
            new CreateIndexOptions { Name = "events_slug_unique", Unique = true });
        var recapSlug = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.RecapSlug),
            new CreateIndexOptions { Name = "events_recapSlug_unique", Unique = true, Sparse = true });
        var creator = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.CreatorUserId),
            new CreateIndexOptions { Name = "events_creatorUserId", Sparse = true });
        var recurrence = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.Recurrence).Ascending(x => x.CreatorUserId),
            new CreateIndexOptions { Name = "events_recurrence_creatorUserId", Sparse = true });
        var group = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.GroupId).Ascending(x => x.StartAtUtc),
            new CreateIndexOptions { Name = "events_groupId_startAtUtc" });
        var startAt = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.StartAtUtc),
            new CreateIndexOptions { Name = "events_startAtUtc", Sparse = true });
        var winnersPickedAt = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending("winners.pickedAt"),
            new CreateIndexOptions { Name = "events_winners_pickedAt", Sparse = true });
        var removedUsers = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.RemovedUserIds),
            new CreateIndexOptions { Name = "events_removedUserIds", Sparse = true });
        var coHosts = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.CoHostUserIds),
            new CreateIndexOptions { Name = "events_coHostUserIds", Sparse = true });
        var creationRequest = new CreateIndexModel<EventDocument>(
            Builders<EventDocument>.IndexKeys.Ascending(x => x.CreatorUserId).Ascending(x => x.CreationRequestId),
            new CreateIndexOptions<EventDocument>
            {
                Name = MongoEventRepository.CreationRequestIndexName,
                Unique = true,
                PartialFilterExpression = Builders<EventDocument>.Filter.Exists(x => x.CreationRequestId, true)
            });
        plan.Create("events", slug, recapSlug, creator, recurrence, group, startAt, winnersPickedAt, removedUsers, coHosts, creationRequest);
        plan.DropIfExists<EventDocument>("events", "events_winners_movieId");
        plan.DropIfExists<EventDocument>("events", "events_groupId");
    }

    private static void EnsureMovieIndexes(MongoIndexPlan plan)
    {
        var byEventTmdb = new CreateIndexModel<MovieDocument>(
            Builders<MovieDocument>.IndexKeys.Ascending(x => x.EventId).Ascending(x => x.TmdbId).Ascending(x => x.MediaType),
            new CreateIndexOptions { Name = "movies_eventId_tmdbId_mediaType_unique", Unique = true });
        var byParticipant = new CreateIndexModel<MovieDocument>(
            Builders<MovieDocument>.IndexKeys.Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "movies_participantId" });
        plan.Create("movies", byEventTmdb, byParticipant);
        plan.DropIfExists<MovieDocument>("movies", "movies_eventId_tmdbId_unique");
        plan.DropIfExists<MovieDocument>("movies", "movies_eventId");
    }

    private static void EnsureVoteIndexes(MongoIndexPlan plan)
    {
        var byMovie = new CreateIndexModel<VoteDocument>(
            Builders<VoteDocument>.IndexKeys.Ascending(x => x.MovieId),
            new CreateIndexOptions { Name = "votes_movieId" });
        var unique = new CreateIndexModel<VoteDocument>(
            Builders<VoteDocument>.IndexKeys
                .Ascending(x => x.EventId)
                .Ascending(x => x.MovieId)
                .Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "votes_event_movie_participant_unique", Unique = true });
        var byParticipant = new CreateIndexModel<VoteDocument>(
            Builders<VoteDocument>.IndexKeys.Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "votes_participantId" });
        plan.Create("votes", byMovie, unique, byParticipant);
    }

    private static void EnsureParticipantIndexes(MongoIndexPlan plan)
    {

        plan.DropIfExists<ParticipantDocument>("participants", "participants_eventId_pseudo");

        var eventUserUnique = new CreateIndexModel<ParticipantDocument>(
            Builders<ParticipantDocument>.IndexKeys.Ascending(x => x.EventId).Ascending(x => x.UserId),
            new CreateIndexOptions<ParticipantDocument>
            {
                Name = "participants_eventId_userId_unique",
                Unique = true,
                PartialFilterExpression = Builders<ParticipantDocument>.Filter.Exists(x => x.UserId, true)
            });

        var byUser = new CreateIndexModel<ParticipantDocument>(
            Builders<ParticipantDocument>.IndexKeys.Ascending(x => x.UserId),
            new CreateIndexOptions { Name = "participants_userId", Sparse = true });

        var eventPseudo = new CreateIndexModel<ParticipantDocument>(
            Builders<ParticipantDocument>.IndexKeys.Ascending(x => x.EventId).Ascending(x => x.Pseudo),
            new CreateIndexOptions { Name = MongoParticipantRepository.EventPseudoIndexName, Unique = true });

        var eventCreated = new CreateIndexModel<ParticipantDocument>(
            Builders<ParticipantDocument>.IndexKeys.Ascending(x => x.EventId).Ascending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "participants_eventId_createdAt" });

        plan.Create("participants", eventUserUnique, byUser, eventPseudo, eventCreated);
    }

    private static void EnsureAuthSessionIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<AuthSessionDocument>(
            Builders<AuthSessionDocument>.IndexKeys.Ascending(x => x.ExpiresAtUtc),
            new CreateIndexOptions { Name = "auth_sessions_expires_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create("auth_sessions", ttl);

        var byUser = new CreateIndexModel<AuthSessionDocument>(
            Builders<AuthSessionDocument>.IndexKeys.Ascending(x => x.UserId),
            new CreateIndexOptions { Name = "auth_sessions_userId", Sparse = true });
        plan.Create("auth_sessions", byUser);
    }

    private static void EnsurePasswordResetTokenIndexes(MongoIndexPlan plan)
    {
        var tokenHash = new CreateIndexModel<PasswordResetTokenDocument>(
            Builders<PasswordResetTokenDocument>.IndexKeys.Ascending(x => x.TokenHash),
            new CreateIndexOptions { Name = "password_reset_tokens_tokenHash_unique", Unique = true });
        var byUser = new CreateIndexModel<PasswordResetTokenDocument>(
            Builders<PasswordResetTokenDocument>.IndexKeys.Ascending(x => x.UserId),
            new CreateIndexOptions { Name = "password_reset_tokens_userId", Sparse = true });
        var ttl = new CreateIndexModel<PasswordResetTokenDocument>(
            Builders<PasswordResetTokenDocument>.IndexKeys.Ascending(x => x.ExpiresAtUtc),
            new CreateIndexOptions { Name = "password_reset_tokens_expires_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create("password_reset_tokens", tokenHash, byUser, ttl);
    }

    private static void EnsureAssistantIndexes(MongoIndexPlan plan)
    {
        var requestKeys = Builders<AssistantAuthorizationRequestDocument>.IndexKeys;
        plan.Create(
            MongoAssistantAuthorizationRepository.CollectionName,
            new CreateIndexModel<AssistantAuthorizationRequestDocument>(
                requestKeys.Ascending(request => request.CodeHash),
                new CreateIndexOptions { Name = "assistant_authorization_requests_codeHash", Sparse = true }),
            new CreateIndexModel<AssistantAuthorizationRequestDocument>(
                requestKeys.Ascending(request => request.UserId),
                new CreateIndexOptions { Name = "assistant_authorization_requests_userId", Sparse = true }),
            new CreateIndexModel<AssistantAuthorizationRequestDocument>(
                requestKeys.Ascending(request => request.ExpiresAt),
                new CreateIndexOptions { Name = "assistant_authorization_requests_expires_ttl", ExpireAfter = TimeSpan.Zero }));

        var connectionKeys = Builders<AssistantConnectionDocument>.IndexKeys;
        plan.Create(
            MongoAssistantConnectionRepository.ConnectionsCollectionName,
            new CreateIndexModel<AssistantConnectionDocument>(
                connectionKeys.Ascending(connection => connection.UserId),
                new CreateIndexOptions { Name = "assistant_connections_userId" }),
            new CreateIndexModel<AssistantConnectionDocument>(
                connectionKeys.Ascending(connection => connection.ExpiresAt),
                new CreateIndexOptions { Name = "assistant_connections_expires_ttl", ExpireAfter = TimeSpan.Zero }));

        var tokenKeys = Builders<AssistantTokenDocument>.IndexKeys;
        plan.Create(
            MongoAssistantConnectionRepository.TokensCollectionName,
            new CreateIndexModel<AssistantTokenDocument>(
                tokenKeys.Ascending(token => token.TokenHash),
                new CreateIndexOptions { Name = "assistant_tokens_tokenHash_unique", Unique = true }),
            new CreateIndexModel<AssistantTokenDocument>(
                tokenKeys.Ascending(token => token.ConnectionId),
                new CreateIndexOptions { Name = "assistant_tokens_connectionId" }),
            new CreateIndexModel<AssistantTokenDocument>(
                tokenKeys.Ascending(token => token.UserId),
                new CreateIndexOptions { Name = "assistant_tokens_userId" }),
            new CreateIndexModel<AssistantTokenDocument>(
                tokenKeys.Ascending(token => token.ExpiresAt),
                new CreateIndexOptions { Name = "assistant_tokens_expires_ttl", ExpireAfter = TimeSpan.Zero }));
    }

    private static void EnsureEmailVerificationTokenIndexes(MongoIndexPlan plan)
    {
        var keys = Builders<EmailVerificationTokenDocument>.IndexKeys;
        plan.Create(
            MongoEmailVerificationTokenRepository.CollectionName,
            new CreateIndexModel<EmailVerificationTokenDocument>(
                keys.Ascending(token => token.TokenHash),
                new CreateIndexOptions { Name = "email_verification_tokens_tokenHash_unique", Unique = true }),
            new CreateIndexModel<EmailVerificationTokenDocument>(
                keys.Ascending(token => token.UserId),
                new CreateIndexOptions { Name = "email_verification_tokens_userId" }),
            new CreateIndexModel<EmailVerificationTokenDocument>(
                keys.Ascending(token => token.ExpiresAtUtc),
                new CreateIndexOptions { Name = "email_verification_tokens_expires_ttl", ExpireAfter = TimeSpan.Zero }));
    }

    private static void EnsureKnownDeviceIndexes(MongoIndexPlan plan)
    {
        var keys = Builders<KnownDeviceDocument>.IndexKeys;
        plan.Create(
            MongoKnownDeviceRepository.CollectionName,
            new CreateIndexModel<KnownDeviceDocument>(
                keys.Ascending(device => device.UserId).Ascending(device => device.TokenHash),
                new CreateIndexOptions { Name = "known_devices_userId_tokenHash_unique", Unique = true }),
            new CreateIndexModel<KnownDeviceDocument>(
                keys.Ascending(device => device.ExpiresAtUtc),
                new CreateIndexOptions { Name = "known_devices_expires_ttl", ExpireAfter = TimeSpan.Zero }));
    }

    private static void EnsureSeenMarkIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<SeenMarkDocument>(
            Builders<SeenMarkDocument>.IndexKeys
                .Ascending(x => x.EventId)
                .Ascending(x => x.MovieId)
                .Ascending(x => x.ParticipantId),
            new CreateIndexOptions<SeenMarkDocument>
            {
                Name = "seen_marks_event_movie_participant_unique",
                Unique = true
            });
        var byParticipant = new CreateIndexModel<SeenMarkDocument>(
            Builders<SeenMarkDocument>.IndexKeys.Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "seen_marks_participantId" });
        plan.Create("seen_marks", unique, byParticipant);
        plan.DropIfExists<SeenMarkDocument>("seen_marks", "seen_marks_movieId");
    }

    private static void EnsureMovieReactionIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<MovieReactionDocument>(
            Builders<MovieReactionDocument>.IndexKeys
                .Ascending(x => x.EventId)
                .Ascending(x => x.MovieId)
                .Ascending(x => x.ParticipantId)
                .Ascending(x => x.Reaction),
            new CreateIndexOptions<MovieReactionDocument>
            {
                Name = "movie_reactions_event_movie_participant_reaction_unique",
                Unique = true
            });
        var byParticipant = new CreateIndexModel<MovieReactionDocument>(
            Builders<MovieReactionDocument>.IndexKeys.Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "movie_reactions_participantId" });
        plan.Create(MongoMovieReactionRepository.CollectionName, unique, byParticipant);
    }

    private static void EnsureMovieRatingIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<MovieRatingDocument>(
            Builders<MovieRatingDocument>.IndexKeys
                .Ascending(x => x.EventId)
                .Ascending(x => x.MovieId)
                .Ascending(x => x.ParticipantId),
            new CreateIndexOptions<MovieRatingDocument>
            {
                Name = "movie_ratings_event_movie_participant_unique",
                Unique = true
            });
        var byParticipant = new CreateIndexModel<MovieRatingDocument>(
            Builders<MovieRatingDocument>.IndexKeys.Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "movie_ratings_participantId" });
        plan.Create("movie_ratings", unique, byParticipant);
    }

    private static void EnsurePushSubscriptionIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<PushSubscriptionDocument>(
            Builders<PushSubscriptionDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Ascending(x => x.Endpoint),
            new CreateIndexOptions { Name = "push_subscriptions_userId_endpoint_unique", Unique = true });
        var byEndpoint = new CreateIndexModel<PushSubscriptionDocument>(
            Builders<PushSubscriptionDocument>.IndexKeys.Ascending(x => x.Endpoint),
            new CreateIndexOptions { Name = "push_subscriptions_endpoint" });
        plan.Create("push_subscriptions", unique, byEndpoint);
        plan.DropIfExists<PushSubscriptionDocument>("push_subscriptions", "push_subscriptions_userId");
    }

    private static void EnsureFollowIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<FollowDocument>(
            Builders<FollowDocument>.IndexKeys
                .Ascending(x => x.FollowerId)
                .Ascending(x => x.FolloweeId),
            new CreateIndexOptions { Name = "follows_followerId_followeeId_unique", Unique = true });
        var byFollowerDate = new CreateIndexModel<FollowDocument>(
            Builders<FollowDocument>.IndexKeys
                .Ascending(x => x.FollowerId)
                .Descending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "follows_followerId_createdAt" });
        var byFolloweeDate = new CreateIndexModel<FollowDocument>(
            Builders<FollowDocument>.IndexKeys
                .Ascending(x => x.FolloweeId)
                .Descending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "follows_followeeId_createdAt" });
        plan.Create("follows", unique, byFollowerDate, byFolloweeDate);
    }

    private static void EnsureWatchlistIndexes(MongoIndexPlan plan)
    {
        var unique = new CreateIndexModel<WatchlistItemDocument>(
            Builders<WatchlistItemDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Ascending(x => x.TmdbId)
                .Ascending(x => x.MediaType),
            new CreateIndexOptions { Name = "watchlist_userId_tmdbId_mediaType_unique", Unique = true });
        var byUserDate = new CreateIndexModel<WatchlistItemDocument>(
            Builders<WatchlistItemDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Descending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "watchlist_userId_createdAt" });
        plan.Create("watchlist", unique, byUserDate);
        plan.DropIfExists<WatchlistItemDocument>("watchlist", "watchlist_runtimeMinutes_missing");
    }

    private static void EnsureFriendGroupIndexes(MongoIndexPlan plan)
    {
        var owner = new CreateIndexModel<FriendGroupDocument>(
            Builders<FriendGroupDocument>.IndexKeys.Ascending(x => x.OwnerId),
            new CreateIndexOptions { Name = MongoFriendGroupRepository.OwnerIndexName });
        var members = new CreateIndexModel<FriendGroupDocument>(
            Builders<FriendGroupDocument>.IndexKeys.Ascending("members.userId"),
            new CreateIndexOptions { Name = MongoFriendGroupRepository.MemberIndexName });
        var invitations = new CreateIndexModel<FriendGroupDocument>(
            Builders<FriendGroupDocument>.IndexKeys.Ascending("invitations.userId"),
            new CreateIndexOptions { Name = MongoFriendGroupRepository.InvitationIndexName });
        var inviteToken = new CreateIndexModel<FriendGroupDocument>(
            Builders<FriendGroupDocument>.IndexKeys.Ascending("inviteLink.token"),
            new CreateIndexOptions { Name = MongoFriendGroupRepository.InviteTokenIndexName, Unique = true, Sparse = true });
        var yearReviewSlug = new CreateIndexModel<FriendGroupDocument>(
            Builders<FriendGroupDocument>.IndexKeys.Ascending("yearReviewShares.slug"),
            new CreateIndexOptions { Name = MongoFriendGroupRepository.YearReviewSlugIndexName });
        plan.Create(MongoFriendGroupRepository.CollectionName, owner, members, invitations, inviteToken, yearReviewSlug);
    }

    private static void EnsureMovieListIndexes(MongoIndexPlan plan)
    {
        var ownerName = new CreateIndexModel<MovieListDocument>(
            Builders<MovieListDocument>.IndexKeys
                .Ascending(x => x.OwnerId)
                .Ascending(x => x.NormalizedName),
            new CreateIndexOptions { Name = MongoMovieListRepository.OwnerNameIndexName, Unique = true });
        var members = new CreateIndexModel<MovieListDocument>(
            Builders<MovieListDocument>.IndexKeys.Ascending("members.userId"),
            new CreateIndexOptions { Name = MongoMovieListRepository.MemberIndexName });
        var invitations = new CreateIndexModel<MovieListDocument>(
            Builders<MovieListDocument>.IndexKeys.Ascending("invitations.userId"),
            new CreateIndexOptions { Name = MongoMovieListRepository.InvitationIndexName });
        var inviteToken = new CreateIndexModel<MovieListDocument>(
            Builders<MovieListDocument>.IndexKeys.Ascending("inviteLink.token"),
            new CreateIndexOptions { Name = MongoMovieListRepository.InviteTokenIndexName, Unique = true, Sparse = true });
        plan.Create(MongoMovieListRepository.CollectionName, ownerName, members, invitations, inviteToken);
    }

    private static void EnsureWatchedTitleIndexes(MongoIndexPlan plan)
    {
        var ownerTitle = new CreateIndexModel<WatchedTitleDocument>(
            Builders<WatchedTitleDocument>.IndexKeys
                .Ascending(x => x.OwnerId)
                .Ascending(x => x.TmdbId)
                .Ascending(x => x.MediaType),
            new CreateIndexOptions { Name = MongoWatchedTitleRepository.OwnerTitleIndexName, Unique = true });
        plan.Create(MongoWatchedTitleRepository.CollectionName, ownerTitle);
    }

    private static void EnsureSavedListIndexes(MongoIndexPlan plan)
    {
        var ownerSource = new CreateIndexModel<SavedListDocument>(
            Builders<SavedListDocument>.IndexKeys
                .Ascending(x => x.OwnerId)
                .Ascending(x => x.SourceType)
                .Ascending(x => x.SourceId),
            new CreateIndexOptions { Name = MongoSavedListRepository.OwnerSourceIndexName, Unique = true });
        var sourceOwner = new CreateIndexModel<SavedListDocument>(
            Builders<SavedListDocument>.IndexKeys.Ascending(x => x.SourceOwnerId),
            new CreateIndexOptions { Name = MongoSavedListRepository.SourceOwnerIndexName, Sparse = true });
        plan.Create(MongoSavedListRepository.CollectionName, ownerSource, sourceOwner);
    }

    private static void EnsureUserNotificationIndexes(MongoIndexPlan plan)
    {
        var byUser = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Descending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "user_notifications_userId_createdAt" });
        var unread = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Ascending(x => x.IsRead),
            new CreateIndexOptions { Name = "user_notifications_userId_isRead" });
        var byEvent = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys.Ascending(x => x.EventId),
            new CreateIndexOptions<UserNotificationDocument>
            {
                Name = "user_notifications_eventId",
                PartialFilterExpression = Builders<UserNotificationDocument>.Filter.Exists(x => x.EventId, true)
            });
        var byActor = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys.Ascending(x => x.ActorHandle),
            new CreateIndexOptions<UserNotificationDocument>
            {
                Name = "user_notifications_actorHandle",
                PartialFilterExpression = Builders<UserNotificationDocument>.Filter.Exists(x => x.ActorHandle, true)
            });
        var byList = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys.Ascending(x => x.ListId),
            new CreateIndexOptions<UserNotificationDocument>
            {
                Name = "user_notifications_listId",
                PartialFilterExpression = Builders<UserNotificationDocument>.Filter.Exists(x => x.ListId, true)
            });
        var byGroup = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys.Ascending(x => x.GroupId),
            new CreateIndexOptions<UserNotificationDocument>
            {
                Name = "user_notifications_groupId",
                PartialFilterExpression = Builders<UserNotificationDocument>.Filter.Exists(x => x.GroupId, true)
            });
        var ttl = new CreateIndexModel<UserNotificationDocument>(
            Builders<UserNotificationDocument>.IndexKeys.Ascending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "user_notifications_createdAt_ttl", ExpireAfter = UserNotification.Lifetime });
        plan.Create("user_notifications", byUser, unread, byEvent, byActor, byList, byGroup, ttl);
    }

    private static void EnsurePushDedupIndexes(MongoIndexPlan plan)
    {
        plan.DropIfExists<PushDedupMarkerDocument>("push_dedup_markers", "push_dedup_markers_unique");
        var unique = new CreateIndexModel<PushDedupMarkerDocument>(
            Builders<PushDedupMarkerDocument>.IndexKeys
                .Ascending(x => x.UserId)
                .Ascending(x => x.Type)
                .Ascending(x => x.EventId)
                .Ascending(x => x.Channel),
            new CreateIndexOptions { Name = "push_dedup_markers_channel_unique", Unique = true });
        plan.DropIfExists<PushDedupMarkerDocument>("push_dedup_markers", "push_dedup_markers_createdAt_ttl");
        var ttl = new CreateIndexModel<PushDedupMarkerDocument>(
            Builders<PushDedupMarkerDocument>.IndexKeys.Ascending(x => x.CreatedAt),
            new CreateIndexOptions { Name = "push_dedup_markers_createdAt_ttl_8d", ExpireAfter = TimeSpan.FromDays(8) });
        plan.Create("push_dedup_markers", unique, ttl);
    }

    private static void EnsureNotificationOutboxIndexes(MongoIndexPlan plan)
    {
        var due = new CreateIndexModel<NotificationOutboxDocument>(
            Builders<NotificationOutboxDocument>.IndexKeys.Ascending(x => x.AvailableAt),
            new CreateIndexOptions { Name = "notification_outbox_availableAt" });
        var byEvent = new CreateIndexModel<NotificationOutboxDocument>(
            Builders<NotificationOutboxDocument>.IndexKeys.Ascending(x => x.EventId),
            new CreateIndexOptions { Name = "notification_outbox_eventId" });
        var failedExpiry = new CreateIndexModel<NotificationOutboxDocument>(
            Builders<NotificationOutboxDocument>.IndexKeys.Ascending(x => x.FailedAt),
            new CreateIndexOptions { Name = "notification_outbox_failedAt_ttl", ExpireAfter = NotificationOutboxPass.FailedRetention });
        plan.Create(MongoNotificationOutboxRepository.CollectionName, due, byEvent, failedExpiry);
    }

    private static void EnsureLetterboxdImportIndexes(MongoIndexPlan plan)
    {
        var onePerKind = new CreateIndexModel<LetterboxdImportDocument>(
            Builders<LetterboxdImportDocument>.IndexKeys.Ascending(x => x.UserId).Ascending(x => x.Kind),
            new CreateIndexOptions { Name = "letterboxd_imports_user_kind_unique", Unique = true });
        plan.Create(MongoLetterboxdImportRepository.CollectionName, onePerKind);
    }

    private static void EnsureRateLimitCounterIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<RateLimitCounterDocument>(
            Builders<RateLimitCounterDocument>.IndexKeys.Ascending(x => x.ExpiresAt),
            new CreateIndexOptions { Name = "rate_limit_counters_expiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create("rate_limit_counters", ttl);
    }

    private static void EnsureSharedCacheIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<SharedCacheDocument>(
            Builders<SharedCacheDocument>.IndexKeys.Ascending(x => x.ExpiresAt),
            new CreateIndexOptions { Name = "shared_cache_expiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create(MongoSharedCache.CollectionName, ttl);
    }

    private static void EnsurePosterCacheIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<PosterCacheDocument>(
            Builders<PosterCacheDocument>.IndexKeys.Ascending(x => x.ExpiresAtUtc),
            new CreateIndexOptions { Name = "poster_cache_expiresAtUtc_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create(MongoPosterImageStore.CollectionName, ttl);
    }

    private static void EnsureAvatarPhotoIndexes(MongoIndexPlan plan)
    {
        var userId = new CreateIndexModel<AvatarPhotoBlobDocument>(
            Builders<AvatarPhotoBlobDocument>.IndexKeys.Ascending(x => x.UserId),
            new CreateIndexOptions { Name = "avatar_photos_userId" });
        var ttl = new CreateIndexModel<AvatarPhotoBlobDocument>(
            Builders<AvatarPhotoBlobDocument>.IndexKeys.Ascending(x => x.ExpiresAt),
            new CreateIndexOptions { Name = "avatar_photos_expiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create(MongoAvatarPhotoRepository.CollectionName, userId, ttl);
    }

    private static void EnsureBannerPhotoIndexes(MongoIndexPlan plan)
    {
        var userId = new CreateIndexModel<BannerPhotoBlobDocument>(
            Builders<BannerPhotoBlobDocument>.IndexKeys.Ascending(x => x.UserId),
            new CreateIndexOptions { Name = "banner_photos_userId" });
        var ttl = new CreateIndexModel<BannerPhotoBlobDocument>(
            Builders<BannerPhotoBlobDocument>.IndexKeys.Ascending(x => x.ExpiresAt),
            new CreateIndexOptions { Name = "banner_photos_expiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create(MongoBannerPhotoRepository.CollectionName, userId, ttl);
    }

    private static void EnsureEventPresenceIndexes(MongoIndexPlan plan)
    {
        var byEvent = new CreateIndexModel<EventPresenceDocument>(
            Builders<EventPresenceDocument>.IndexKeys.Ascending(x => x.EventId).Ascending(x => x.ParticipantId),
            new CreateIndexOptions { Name = "event_presence_eventId_participantId" });
        var ttl = new CreateIndexModel<EventPresenceDocument>(
            Builders<EventPresenceDocument>.IndexKeys.Ascending(x => x.ExpiresAt),
            new CreateIndexOptions { Name = "event_presence_expiresAt_ttl", ExpireAfter = TimeSpan.Zero });
        plan.Create(MongoEventPresenceRepository.CollectionName, byEvent, ttl);
    }

    private static void EnsureKofiWebhookLogIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<KofiWebhookLogDocument>(
            Builders<KofiWebhookLogDocument>.IndexKeys.Ascending(x => x.ReceivedAt),
            new CreateIndexOptions { Name = "kofi_webhook_log_receivedAt_ttl", ExpireAfter = TimeSpan.FromDays(365) });
        plan.Create("kofi_webhook_log", ttl);
    }

    private static void EnsureAdminAuditIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<AdminAuditEntryDocument>(
            Builders<AdminAuditEntryDocument>.IndexKeys.Ascending(x => x.At),
            new CreateIndexOptions { Name = "admin_audit_at_ttl", ExpireAfter = AdminAuditChain.Retention });
        plan.Create(MongoAdminAuditRepository.EntriesCollectionName, ttl);
    }

    private static void EnsurePhotoReportIndexes(MongoIndexPlan plan)
    {
        var keys = Builders<PhotoReportDocument>.IndexKeys;
        plan.Create(
            MongoPhotoReportRepository.CollectionName,
            new CreateIndexModel<PhotoReportDocument>(
                keys.Ascending(report => report.PhotoKey),
                new CreateIndexOptions { Name = "photo_reports_photoKey_unique", Unique = true }),
            new CreateIndexModel<PhotoReportDocument>(
                keys.Ascending(report => report.Status).Descending(report => report.LastReportedAt).Descending(report => report.Id),
                new CreateIndexOptions { Name = "photo_reports_status_lastReportedAt" }),
            new CreateIndexModel<PhotoReportDocument>(
                keys.Ascending(report => report.OwnerUserId),
                new CreateIndexOptions { Name = "photo_reports_ownerUserId" }),
            new CreateIndexModel<PhotoReportDocument>(
                keys.Ascending(PhotoReportDocument.ReportersElement + "." + PhotoReporterDocument.UserIdElement),
                new CreateIndexOptions { Name = "photo_reports_reporters_userId" }),
            new CreateIndexModel<PhotoReportDocument>(
                keys.Ascending(report => report.LastReportedAt),
                new CreateIndexOptions { Name = "photo_reports_lastReportedAt_ttl", ExpireAfter = PhotoReport.Retention }));
    }

    private static void EnsureServiceStatusIndexes(MongoIndexPlan plan)
    {
        var ttl = new CreateIndexModel<ServiceStatusSampleDocument>(
            Builders<ServiceStatusSampleDocument>.IndexKeys.Ascending(x => x.At),
            new CreateIndexOptions { Name = "service_status_samples_at_ttl", ExpireAfter = TimeSpan.FromDays(91) });
        plan.Create(MongoServiceStatusRepository.CollectionName, ttl);
    }
}
