using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Admin;

public sealed record AdminAccountsFilter(
    string? Kind = AdminAccountKinds.All,
    string? CreatedWithin = AdminAccountCreatedWithin.All,
    string? Sort = AdminAccountSorts.Newest,
    string? Q = null,
    string? Cursor = null,
    int Limit = ListAdminAccountsHandler.DefaultLimit);

public interface IListAdminAccountsHandler
{
    Task<AdminAccountsPageResponse> HandleAsync(AdminAccountsFilter filter, CancellationToken ct = default);
}

public sealed class ListAdminAccountsHandler : IListAdminAccountsHandler
{
    public const int DefaultLimit = AdminAccountsSearchRequest.DefaultLimit;
    public const int MaxLimit = AdminAccountsSearchRequest.MaxLimit;

    private readonly IAdminAccountRepository _accounts;
    private readonly TimeProvider _clock;

    public ListAdminAccountsHandler(IAdminAccountRepository accounts, TimeProvider clock)
    {
        _accounts = accounts;
        _clock = clock;
    }

    public async Task<AdminAccountsPageResponse> HandleAsync(AdminAccountsFilter filter, CancellationToken ct = default)
    {
        var kind = AdminAccountKinds.Parse(filter.Kind);
        var sort = AdminAccountSorts.Parse(filter.Sort);
        var limit = Math.Clamp(filter.Limit, 1, MaxLimit);
        var query = new AdminAccountQuery(
            kind,
            AdminAccountCreatedWithin.SinceOf(filter.CreatedWithin, _clock.GetUtcNow()),
            AdminAccountSearch.Parse(filter.Q),
            sort,
            CursorOf(filter.Cursor, sort),
            limit + 1);

        var page = await _accounts.ListAsync(query, ct);
        var items = page.Items.Take(limit).ToList();
        return new AdminAccountsPageResponse
        {
            Items = items.Select(AdminAccountResponse.From).ToList(),
            Total = kind switch
            {
                AdminAccountKind.Members => page.Members,
                AdminAccountKind.Guests => page.Guests,
                AdminAccountKind.Suspended => page.Suspended,
                _ => page.All
            },
            Counts = new AdminAccountCountsResponse
            {
                All = page.All,
                Members = page.Members,
                Guests = page.Guests,
                Suspended = page.Suspended
            },
            NextCursor = page.Items.Count > limit ? CursorAfter(items[^1], sort).Encode() : null
        };
    }

    private static AdminAccountCursor? CursorOf(string? encoded, AdminAccountSort sort)
    {
        if (string.IsNullOrEmpty(encoded))
            return null;
        return AdminAccountCursor.Decode(encoded) is { } cursor && cursor.Sort == sort
            ? cursor
            : throw Errors.AdminAccountsCursorInvalid();
    }

    private static AdminAccountCursor CursorAfter(AdminAccountSummary last, AdminAccountSort sort) =>
        new(sort, sort == AdminAccountSort.LastSeen ? last.LastSeenAt : last.CreatedAt, last.Id);
}
