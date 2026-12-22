using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public static class UserNotificationDocumentMapper
{
    public static UserNotificationDocument ToDocument(UserNotification notification, string id) => new()
    {
        Id = id,
        UserId = notification.UserId,
        Type = (int)notification.Type,
        ActorHandle = notification.ActorHandle,
        ActorDisplayName = notification.ActorDisplayName,
        ActorAvatarId = notification.ActorAvatarId,
        EventId = notification.EventId,
        EventSlug = notification.EventSlug,
        EventTitle = notification.EventTitle,
        MovieTitle = notification.MovieTitle,
        ListId = notification.ListId,
        ListName = notification.ListName,
        GroupId = notification.GroupId,
        GroupName = notification.GroupName,
        TmdbId = notification.TmdbId,
        MediaType = notification.MediaType is { } mediaType ? MovieMapper.MediaTypeToString(mediaType) : null,
        ReportedPhoto = notification.ReportedPhoto is { } photo ? ReportedPhotos.CodeOf(photo) : null,
        Providers = notification.Providers.Count == 0
            ? null
            : [.. notification.Providers.Select(provider => new StreamingProviderDocument { Name = provider.Name, LogoPath = provider.LogoPath })],
        IsRead = notification.IsRead,
        IsWithheld = notification.IsWithheld,
        CreatedAt = notification.CreatedAt.UtcDateTime
    };

    public static UserNotification ToNotification(UserNotificationDocument document) => new()
    {
        Id = document.Id,
        UserId = document.UserId,
        Type = (UserNotificationType)document.Type,
        ActorHandle = document.ActorHandle,
        ActorDisplayName = document.ActorDisplayName,
        ActorAvatarId = document.ActorAvatarId,
        EventId = document.EventId,
        EventSlug = document.EventSlug,
        EventTitle = document.EventTitle,
        MovieTitle = document.MovieTitle,
        ListId = document.ListId,
        ListName = document.ListName,
        GroupId = document.GroupId,
        GroupName = document.GroupName,
        TmdbId = document.TmdbId,
        MediaType = document.MediaType is null ? null : MovieMapper.ParseMediaType(document.MediaType),
        ReportedPhoto = ReportedPhotos.Parse(document.ReportedPhoto),
        Providers = document.Providers is null ? [] : [.. document.Providers.Select(provider => new StreamingProvider(provider.Name, provider.LogoPath))],
        IsRead = document.IsRead,
        IsWithheld = document.IsWithheld,
        CreatedAt = new DateTimeOffset(document.CreatedAt, TimeSpan.Zero)
    };
}
