using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public sealed record AdminAccountSeed(
    User User,
    DateTimeOffset? SessionSeenAt = null,
    DateTimeOffset? DeviceSeenAt = null);

public abstract class AdminAccountRepositoryContract
{
    private const int Plenty = 20;

    private static readonly DateTimeOffset Start = new(2031, 3, 20, 12, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan GuestRetention = TimeSpan.FromDays(90);

    private readonly string _marker = Guid.NewGuid().ToString("N")[..12];

    protected abstract IAdminAccountRepository Accounts { get; }

    protected abstract Task SeedAsync(AdminAccountSeed seed);

    private static string NewId() => Guid.NewGuid().ToString("N")[..24];

    private User Member(DateTimeOffset createdAt, string? name = null) => new()
    {
        Id = NewId(),
        Email = $"m{NewId()}@example.test",
        DisplayName = name ?? $"Membre {_marker}",
        Handle = "h" + NewId(),
        CreatedAt = createdAt
    };

    private User Guest(DateTimeOffset createdAt, DateTimeOffset expiresAt) => new()
    {
        Id = NewId(),
        DisplayName = $"Invité {_marker}",
        GuestExpiresAt = expiresAt,
        CreatedAt = createdAt
    };

    private async Task SeedAllAsync(params User[] users)
    {
        foreach (var user in users)
            await SeedAsync(new AdminAccountSeed(user));
    }

    private AdminAccountQuery Query(
        AdminAccountKind kind = AdminAccountKind.All,
        AdminAccountSort sort = AdminAccountSort.Newest,
        AdminAccountCursor? after = null,
        int limit = Plenty,
        string? search = null,
        DateTimeOffset? createdSince = null) =>
        new(kind, createdSince, AdminAccountSearch.Parse(search ?? _marker), sort, after, limit);

    private static string[] IdsOf(AdminAccountPage page) => [.. page.Items.Select(account => account.Id)];

    [Fact]
    public async Task ListAsync_KeepsTheAccountsOfTheAskedKind_AndCountsEveryKindOfTheScope()
    {
        var first = Member(Start);
        var second = Member(Start.AddHours(1));
        var guest = Guest(Start.AddHours(2), Start.AddDays(90));
        await SeedAllAsync(first, second, guest);

        var guests = await Accounts.ListAsync(Query(AdminAccountKind.Guests));
        var members = await Accounts.ListAsync(Query(AdminAccountKind.Members));

        Assert.Equal([guest.Id], IdsOf(guests));
        Assert.Equal([second.Id, first.Id], IdsOf(members));
        Assert.Equal((3, 1, 2), (guests.All, guests.Guests, guests.Members));
        Assert.Equal((3, 1), (members.All, members.Guests));
    }

    [Fact]
    public async Task ListAsync_SaysSinceWhenASuspendedAccountIsSuspended()
    {
        var suspendedSince = Start.AddDays(3);
        var active = Member(Start);
        var suspended = Member(Start.AddHours(1)) with { Suspension = new AccountSuspension(suspendedSince, ModerationRule.SpamOrBot) };
        await SeedAllAsync(active, suspended);

        var page = await Accounts.ListAsync(Query());

        Assert.Equal(
            [(suspended.Id, (DateTimeOffset?)suspendedSince), (active.Id, null)],
            page.Items.Select(account => (account.Id, account.SuspendedAt)).ToArray());
    }

    [Fact]
    public async Task ListAsync_Suspended_KeepsOnlyTheSuspendedAccounts_AndCountsThem()
    {
        var active = Member(Start);
        var suspended = Member(Start.AddHours(1)) with { Suspension = new AccountSuspension(Start.AddDays(3), ModerationRule.SpamOrBot) };
        var guest = Guest(Start.AddHours(2), Start.AddDays(90));
        await SeedAllAsync(active, suspended, guest);

        var page = await Accounts.ListAsync(Query(AdminAccountKind.Suspended));

        Assert.Equal([suspended.Id], IdsOf(page));
        Assert.Equal((3, 2, 1, 1), (page.All, page.Members, page.Guests, page.Suspended));
    }

    [Fact]
    public async Task ListAsync_CreatedSince_LeavesOlderAccountsOutOfThePageAndTheCounts()
    {
        var older = Member(Start);
        var recent = Member(Start.AddDays(10));
        await SeedAllAsync(older, recent);

        var page = await Accounts.ListAsync(Query(createdSince: Start.AddDays(1)));

        Assert.Equal([recent.Id], IdsOf(page));
        Assert.Equal(1, page.All);
    }

    [Fact]
    public async Task ListAsync_AnEmailSearch_FindsTheExactAddressWhateverItsCase_AndNothingThatOnlyContainsIt()
    {
        var owner = Member(Start) with { Email = $"lea.{_marker}@example.test" };
        var lookalike = Member(Start) with { Email = $"x-lea.{_marker}@example.test" };
        await SeedAllAsync(owner, lookalike);

        var page = await Accounts.ListAsync(Query(search: $"  LEA.{_marker.ToUpperInvariant()}@Example.TEST "));

        Assert.Equal([owner.Id], IdsOf(page));
        Assert.Equal(1, page.All);
    }

    [Fact]
    public async Task ListAsync_ATextSearch_MatchesTheHandleWithOrWithoutItsAt_AndTheDisplayNameWhateverCaseAndAccents()
    {
        var byHandle = Member(Start, name: "Quelqu'un") with { Handle = $"cine{_marker}" };
        var byName = Member(Start.AddHours(1), name: $"Élodie {_marker}");
        await SeedAllAsync(byHandle, byName);

        var withAt = await Accounts.ListAsync(Query(search: $"@CINE{_marker.ToUpperInvariant()}"));
        var withoutAt = await Accounts.ListAsync(Query(search: $"ine{_marker}"));
        var folded = await Accounts.ListAsync(Query(search: $"elodie {_marker.ToUpperInvariant()}"));

        Assert.Equal([byHandle.Id], IdsOf(withAt));
        Assert.Equal([byHandle.Id], IdsOf(withoutAt));
        Assert.Equal([byName.Id], IdsOf(folded));
    }

    [Fact]
    public async Task ListAsync_ATextSearch_ReadsRegexCharactersLiterally()
    {
        var literal = Member(Start, name: $"{_marker} a.b (c)");
        var wildcardOnly = Member(Start, name: $"{_marker} aXb (c)");
        await SeedAllAsync(literal, wildcardOnly);

        var page = await Accounts.ListAsync(Query(search: $"{_marker} a.b (c)"));

        Assert.Equal([literal.Id], IdsOf(page));
    }

    [Fact]
    public async Task ListAsync_NewestFirst_PagesFromTheCursorWithoutRepeatingOrSkippingAnAccount()
    {
        var oldest = Member(Start);
        var tiedA = Member(Start.AddHours(1));
        var tiedB = Member(Start.AddHours(1));
        var newest = Member(Start.AddHours(2));
        await SeedAllAsync(oldest, tiedA, tiedB, newest);
        var tied = new[] { tiedA, tiedB }.OrderByDescending(user => user.Id, StringComparer.Ordinal).ToArray();

        var first = await Accounts.ListAsync(Query(limit: 2));
        var last = first.Items[^1];
        var second = await Accounts.ListAsync(Query(limit: 2, after: new AdminAccountCursor(AdminAccountSort.Newest, last.CreatedAt, last.Id)));

        Assert.Equal([newest.Id, tied[0].Id], IdsOf(first));
        Assert.Equal([tied[1].Id, oldest.Id], IdsOf(second));
        Assert.Equal(4, second.All);
    }

    [Fact]
    public async Task ListAsync_LastSeenFirst_TakesTheLatestOfSessionsDevicesAndGuestRenewal_AndPutsAccountsNeverSeenLast()
    {
        var bySession = Member(Start);
        var byDevice = Member(Start);
        var guest = Guest(Start, Start.AddHours(2) + GuestRetention);
        var neverSeen = Member(Start);
        await SeedAsync(new AdminAccountSeed(bySession, SessionSeenAt: Start.AddHours(5)));
        await SeedAsync(new AdminAccountSeed(byDevice, SessionSeenAt: Start.AddHours(1), DeviceSeenAt: Start.AddHours(3)));
        await SeedAsync(new AdminAccountSeed(guest));
        await SeedAsync(new AdminAccountSeed(neverSeen));

        var all = await Accounts.ListAsync(Query(sort: AdminAccountSort.LastSeen));
        var afterByDevice = await Accounts.ListAsync(Query(
            sort: AdminAccountSort.LastSeen,
            limit: 1,
            after: new AdminAccountCursor(AdminAccountSort.LastSeen, Start.AddHours(3), byDevice.Id)));
        var afterGuest = await Accounts.ListAsync(Query(
            sort: AdminAccountSort.LastSeen,
            after: new AdminAccountCursor(AdminAccountSort.LastSeen, Start.AddHours(2), guest.Id)));
        var afterNeverSeen = await Accounts.ListAsync(Query(
            sort: AdminAccountSort.LastSeen,
            after: new AdminAccountCursor(AdminAccountSort.LastSeen, null, neverSeen.Id)));

        Assert.Equal([bySession.Id, byDevice.Id, guest.Id, neverSeen.Id], IdsOf(all));
        Assert.Equal(
            [Start.AddHours(5), Start.AddHours(3), Start.AddHours(2), null],
            all.Items.Select(account => account.LastSeenAt));
        Assert.Equal([guest.Id], IdsOf(afterByDevice));
        Assert.Equal([neverSeen.Id], IdsOf(afterGuest));
        Assert.Empty(afterNeverSeen.Items);
    }

    [Fact]
    public async Task ListAsync_DescribesEachAccountWithWhatTheConsoleShows()
    {
        var credential = NewId();
        var member = Member(Start) with
        {
            Email = $"full.{_marker}@example.test",
            EmailVerifiedAt = Start,
            PasswordHash = "hash",
            Passkeys = [new Passkey { Id = NewId(), CredentialId = credential, CreatedAt = Start }],
            Identities = [new LinkedIdentity { Provider = "google", Subject = "g-" + credential, Email = "g@example.test", LinkedAt = Start }],
            AvatarId = "popcorn",
            AvatarFrame = AvatarFrame.Patron
        };
        var guest = Guest(Start.AddHours(1), Start.AddDays(90));
        await SeedAsync(new AdminAccountSeed(member));
        await SeedAsync(new AdminAccountSeed(guest));

        var page = await Accounts.ListAsync(Query());

        var guestRow = page.Items[0];
        var memberRow = page.Items[1];
        Assert.Equal(
            (member.Id, member.Handle, member.DisplayName, member.Email, true, true, true, false, Start, "popcorn", AvatarFrame.Patron),
            (memberRow.Id, memberRow.Handle, memberRow.DisplayName, memberRow.Email, memberRow.EmailVerified, memberRow.HasPassword,
                memberRow.HasPasskey, memberRow.IsGuest, memberRow.CreatedAt, memberRow.AvatarId, memberRow.AvatarFrame.GetValueOrDefault()));
        Assert.Equal(["google"], memberRow.IdentityProviders);
        Assert.Equal(
            (guest.Id, true, false, false, (string?)null, guest.GuestExpiresAt),
            (guestRow.Id, guestRow.IsGuest, guestRow.HasPassword, guestRow.EmailVerified, guestRow.Email, guestRow.GuestExpiresAt));
        Assert.True(string.IsNullOrEmpty(guestRow.Handle));
    }
}
