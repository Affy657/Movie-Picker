using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class ListAdminAccountsHandlerTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

    private readonly InMemoryAdminAccountRepository _accounts = new();
    private int _seq;

    private ListAdminAccountsHandler Handler() => new(_accounts, new MovableClock(Now));

    private User Member(string email = "") => new()
    {
        Id = $"65f0c0ffee00000000{++_seq:x6}",
        Email = email,
        DisplayName = "Léa Moreau",
        Handle = $"lea{_seq}",
        CreatedAt = Now.AddHours(-_seq)
    };

    private User Guest(DateTimeOffset expiresAt) => Member() with { Handle = string.Empty, GuestExpiresAt = expiresAt };

    [Fact]
    public async Task HandleAsync_MasksTheEmail_AndNamesTheSignInMethodsFromTheClosedList()
    {
        var member = Member("lea.moreau@example.fr") with
        {
            EmailVerifiedAt = Now,
            PasswordHash = "hash",
            Passkeys = [new Passkey { Id = "p1", CredentialId = "c1" }],
            Identities =
            [
                new LinkedIdentity { Provider = "github", Subject = "secret-subject" },
                new LinkedIdentity { Provider = "unknown-provider", Subject = "s" }
            ]
        };
        _accounts.Add(member);

        var item = Assert.Single((await Handler().HandleAsync(new AdminAccountsFilter())).Items);

        Assert.Equal("l***@example.fr", item.MaskedEmail);
        Assert.True(item.EmailVerified);
        Assert.Equal(["passkey", "password", "github"], item.SignInMethods);
        Assert.Equal(member.Handle, item.Handle);
    }

    [Fact]
    public async Task HandleAsync_AGuest_HasNoEmailNoHandleNoSignInMethod_AndWasLastSeenAtItsLatestRenewal()
    {
        var expiresAt = Now.AddDays(80);
        _accounts.Add(Guest(expiresAt));

        var item = Assert.Single((await Handler().HandleAsync(new AdminAccountsFilter())).Items);

        Assert.True(item.IsGuest);
        Assert.Null(item.MaskedEmail);
        Assert.Null(item.Handle);
        Assert.Empty(item.SignInMethods);
        Assert.Equal(expiresAt, item.GuestExpiresAt);
        Assert.Equal(expiresAt.AddDays(-90), item.LastSeenAt);
    }

    [Theory]
    [InlineData(AdminAccountKinds.All, 3)]
    [InlineData(AdminAccountKinds.Members, 2)]
    [InlineData(AdminAccountKinds.Guests, 1)]
    [InlineData(AdminAccountKinds.Suspended, 1)]
    public async Task HandleAsync_TheTotalFollowsTheKind_WhileTheCountsIgnoreIt(string kind, long total)
    {
        _accounts.Add(Member());
        _accounts.Add(Member() with { Suspension = new AccountSuspension(Now, ModerationRule.SpamOrBot) });
        _accounts.Add(Guest(Now.AddDays(90)));

        var page = await Handler().HandleAsync(new AdminAccountsFilter(Kind: kind));

        Assert.Equal(total, page.Total);
        Assert.Equal(total, page.Items.Count);
        Assert.Equal((3L, 2L, 1L, 1L), (page.Counts.All, page.Counts.Members, page.Counts.Guests, page.Counts.Suspended));
    }

    [Fact]
    public async Task HandleAsync_GivesTheCursorOfTheNextPage_OnlyWhileThereIsOne()
    {
        var accounts = new[] { Member(), Member(), Member() };
        foreach (var account in accounts)
            _accounts.Add(account);

        var first = await Handler().HandleAsync(new AdminAccountsFilter(Limit: 2));
        var second = await Handler().HandleAsync(new AdminAccountsFilter(Limit: 2, Cursor: first.NextCursor));

        Assert.Equal([accounts[0].Id, accounts[1].Id], first.Items.Select(item => item.Id));
        Assert.NotNull(first.NextCursor);
        Assert.Equal([accounts[2].Id], second.Items.Select(item => item.Id));
        Assert.Null(second.NextCursor);
    }

    [Fact]
    public async Task HandleAsync_ACursorOfAnotherSortOrder_IsRefused()
    {
        _accounts.Add(Member());
        _accounts.Add(Member());
        var newest = await Handler().HandleAsync(new AdminAccountsFilter(Limit: 1));

        var refused = await Assert.ThrowsAsync<BadRequestException>(() =>
            Handler().HandleAsync(new AdminAccountsFilter(Sort: AdminAccountSorts.LastSeen, Cursor: newest.NextCursor)));

        Assert.Equal(ErrorCodes.ValidationFailed, refused.Reason);
    }

    [Fact]
    public async Task HandleAsync_AnUnreadableCursor_IsRefused()
    {
        var refused = await Assert.ThrowsAsync<BadRequestException>(() =>
            Handler().HandleAsync(new AdminAccountsFilter(Cursor: "garbage")));

        Assert.Equal(ErrorCodes.ValidationFailed, refused.Reason);
    }

    [Theory]
    [InlineData(AdminAccountCreatedWithin.SevenDays, 7)]
    [InlineData(AdminAccountCreatedWithin.ThirtyDays, 30)]
    public async Task HandleAsync_CreatedWithin_StartsWhereTheUsagePeriodOfTheSameLengthStarts(string createdWithin, int days)
    {
        await Handler().HandleAsync(new AdminAccountsFilter(CreatedWithin: createdWithin));

        Assert.Equal(AdminUsagePeriod.LastDays(days, Now).From, _accounts.LastQuery!.CreatedSince);
    }

    [Fact]
    public async Task HandleAsync_ByDefault_ListsEveryAccountNewestFirst_TwentyAtATime()
    {
        await Handler().HandleAsync(new AdminAccountsFilter(Q: "  @lea "));

        var query = _accounts.LastQuery!;
        Assert.Equal(
            (AdminAccountKind.All, (DateTimeOffset?)null, AdminAccountSort.Newest, ListAdminAccountsHandler.DefaultLimit + 1, "lea"),
            (query.Kind, query.CreatedSince, query.Sort, query.Limit, query.Search?.Text));
    }
}
