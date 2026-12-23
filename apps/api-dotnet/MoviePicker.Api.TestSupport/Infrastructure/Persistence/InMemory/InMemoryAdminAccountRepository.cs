using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.SearchUsers;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAdminAccountRepository : IAdminAccountRepository
{
    private readonly ConcurrentDictionary<string, AdminAccountSummary> _accounts = new(StringComparer.Ordinal);

    public AdminAccountQuery? LastQuery { get; private set; }

    public void Add(User user, DateTimeOffset? sessionSeenAt = null, DateTimeOffset? deviceSeenAt = null) =>
        _accounts[user.Id] = new AdminAccountSummary
        {
            Id = user.Id,
            Handle = string.IsNullOrEmpty(user.Handle) ? null : user.Handle,
            DisplayName = user.DisplayName,
            Email = string.IsNullOrEmpty(user.Email) ? null : user.Email,
            EmailVerified = user.EmailVerifiedAt is not null,
            HasPassword = !string.IsNullOrEmpty(user.PasswordHash),
            HasPasskey = user.Passkeys.Count > 0,
            IdentityProviders = user.Identities.Select(identity => identity.Provider).ToList(),
            GuestExpiresAt = user.GuestExpiresAt,
            CreatedAt = user.CreatedAt,
            LastSeenAt = AdminAccountLastSeen.Latest(sessionSeenAt, deviceSeenAt, user.GuestExpiresAt),
            SuspendedAt = user.Suspension?.Since,
            AvatarId = user.DisplayedAvatarId,
            AvatarFrame = user.AvatarFrame
        };

    public Task<AdminAccountPage> ListAsync(AdminAccountQuery query, CancellationToken ct = default)
    {
        LastQuery = query;
        var scoped = _accounts.Values.Where(account => InScope(account, query)).ToList();
        var ordered = scoped
            .Where(account => OfKind(account, query.Kind))
            .Select(account => (Account: account, Key: SortKeyOf(account, query.Sort)))
            .Where(entry => After(entry.Key, entry.Account.Id, query.After))
            .OrderByDescending(entry => entry.Key)
            .ThenByDescending(entry => entry.Account.Id, StringComparer.Ordinal)
            .Take(query.Limit)
            .Select(entry => entry.Account)
            .ToList();
        return Task.FromResult(new AdminAccountPage(
            ordered,
            scoped.Count,
            scoped.Count(account => account.IsGuest),
            scoped.Count(account => account.SuspendedAt is not null)));
    }

    private static bool InScope(AdminAccountSummary account, AdminAccountQuery query)
    {
        if (query.CreatedSince is { } since && account.CreatedAt < since)
            return false;
        if (query.Search?.Email is { } email)
            return string.Equals(account.Email, email, StringComparison.Ordinal);
        if (query.Search?.Text is { } text)
            return UserSearchPolicy.Contains(account.Handle, text) || UserSearchPolicy.Contains(account.DisplayName, text);
        return true;
    }

    private static bool OfKind(AdminAccountSummary account, AdminAccountKind kind) => kind switch
    {
        AdminAccountKind.Guests => account.IsGuest,
        AdminAccountKind.Members => !account.IsGuest,
        AdminAccountKind.Suspended => account.SuspendedAt is not null,
        _ => true
    };

    private static DateTimeOffset? SortKeyOf(AdminAccountSummary account, AdminAccountSort sort) =>
        sort == AdminAccountSort.LastSeen ? account.LastSeenAt : account.CreatedAt;

    private static bool After(DateTimeOffset? key, string id, AdminAccountCursor? cursor)
    {
        if (cursor is null)
            return true;
        if (key == cursor.At)
            return string.CompareOrdinal(id, cursor.Id) < 0;
        return cursor.At is not null && (key is null || key < cursor.At);
    }
}
