using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.Favorites.FavoriteFixtures;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryUserRepositoryTests
{
    private static readonly string[] NewestHandlesFirst = ["newer", "older"];

    private readonly InMemoryUserRepository _repo = new();

    private static User Mk(
        string id = "",
        string email = "Alice@Test.Local",
        string handle = "alice",
        string displayName = "Alice") => new()
        {
            Id = id,
            Email = email,
            PasswordHash = "hash",
            DisplayName = displayName,
            Handle = handle,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

    [Fact]
    public async Task AddAsync_GeneratesId_AndNormalizesEmailAndHandle()
    {
        var created = await _repo.AddAsync(Mk(email: "Alice@Test.Local", handle: "Alice"));

        Assert.Equal(24, created.Id.Length);
        Assert.Equal("alice@test.local", created.Email);
        Assert.Equal("alice", created.Handle);
    }

    [Fact]
    public async Task GetByEmailAsync_IsCaseInsensitive()
    {
        await _repo.AddAsync(Mk(email: "alice@test.local"));

        Assert.NotNull(await _repo.GetByEmailAsync("ALICE@TEST.LOCAL"));
        Assert.Null(await _repo.GetByEmailAsync("bob@test.local"));
        Assert.Null(await _repo.GetByEmailAsync("   "));
    }

    [Fact]
    public async Task GetByHandleAsync_IsCaseInsensitive()
    {
        await _repo.AddAsync(Mk(handle: "alice"));

        Assert.NotNull(await _repo.GetByHandleAsync("ALICE"));
        Assert.Null(await _repo.GetByHandleAsync("bob"));
        Assert.Null(await _repo.GetByHandleAsync(""));
    }

    [Fact]
    public async Task GetByIdAsync_ReturnsNull_WhenMissing()
    {
        Assert.Null(await _repo.GetByIdAsync("ghost"));
    }

    [Fact]
    public async Task ListByIdsAsync_ReturnsOnlyKnown()
    {
        var a = await _repo.AddAsync(Mk(email: "a@test.local", handle: "a"));
        var b = await _repo.AddAsync(Mk(email: "b@test.local", handle: "b"));

        var list = await _repo.ListByIdsAsync([a.Id, b.Id, "ghost"]);

        Assert.Equal(2, list.Count);
    }

    [Fact]
    public async Task ListCardsByHandlesAsync_FindsEachKnownHandleOnce_WhateverItsCaseOrPadding()
    {
        var alice = await _repo.AddAsync(Mk(email: "a@test.local", handle: "alice") with { AvatarId = "avatar-1" });
        var bob = await _repo.AddAsync(Mk(email: "b@test.local", handle: "bob") with { IsProfilePublic = false });

        var cards = await _repo.ListCardsByHandlesAsync(["ALICE", " alice ", "bob", "nobody", "  "]);

        Assert.Equal(
            [new UserCard(alice.Id, "avatar-1", "alice", true, alice.DisplayName), new UserCard(bob.Id, string.Empty, "bob", false, bob.DisplayName)],
            cards.OrderBy(card => card.Handle, StringComparer.Ordinal));
        Assert.Empty(await _repo.ListCardsByHandlesAsync([]));
    }

    [Fact]
    public async Task ListCardsByIdsAsync_ShowsTheActivePhotoAndOtherwiseTheGeneratedAvatar()
    {
        var photo = new AvatarPhoto { Key = AvatarPhotoKeys.Sample, IsActive = true, UpdatedAt = TemplateNow };
        var withPhoto = await _repo.AddAsync(Mk(email: "p@test.local", handle: "photo") with { AvatarId = "bolt", AvatarPhoto = photo });
        var setAside = await _repo.AddAsync(Mk(email: "s@test.local", handle: "aside") with
        {
            AvatarId = "cute",
            AvatarPhoto = photo with { IsActive = false }
        });

        var cards = await _repo.ListCardsByIdsAsync([withPhoto.Id, setAside.Id]);

        Assert.Equal(
            [(withPhoto.Id, photo.AvatarId), (setAside.Id, "cute")],
            cards.OrderBy(card => card.Handle == "aside").Select(card => (card.Id, card.DisplayedAvatarId)));
    }

    [Fact]
    public async Task ListCardsByIdsAsync_SaysWhoIsSuspended()
    {
        var active = await _repo.AddAsync(Mk(email: "a@test.local", handle: "active"));
        var suspended = await _repo.AddAsync(Mk(email: "s@test.local", handle: "suspended") with { Suspension = new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) });

        var cards = await _repo.ListCardsByIdsAsync([active.Id, suspended.Id]);

        Assert.Equal([("active", false), ("suspended", true)], cards.Select(card => (card.Handle!, card.IsSuspended)).Order());
    }

    [Fact]
    public async Task ListMissingHandleAsync_ReturnsOnlyHandleless()
    {
        await _repo.AddAsync(Mk(email: "a@test.local", handle: "a"));
        await _repo.AddAsync(Mk(email: "b@test.local", handle: ""));

        var missing = await _repo.ListMissingHandleAsync();

        Assert.Single(missing);
        Assert.Equal("b@test.local", missing[0].Email);
    }

    [Fact]
    public async Task UpdateAsync_RemapsEmailAndHandleIndexes()
    {
        var created = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice"));

        await _repo.UpdateAsync(created with { Email = "alice2@test.local", Handle = "alice2" });

        Assert.Null(await _repo.GetByEmailAsync("alice@test.local"));
        Assert.Null(await _repo.GetByHandleAsync("alice"));
        Assert.NotNull(await _repo.GetByEmailAsync("alice2@test.local"));
        Assert.NotNull(await _repo.GetByHandleAsync("alice2"));
    }

    private static LinkedIdentity Google(string subject) => new()
    {
        Provider = "google",
        Subject = subject,
        Email = "linked@test.local",
        LinkedAt = DateTimeOffset.UtcNow
    };

    [Theory]
    [InlineData("ALICE@test.local", "alice", "google-alice", ErrorCodes.EmailTaken)]
    [InlineData("ALICE@test.local", "bob", "google-bob", ErrorCodes.EmailTaken)]
    [InlineData("bob@test.local", "ALICE", "google-alice", ErrorCodes.HandleTaken)]
    [InlineData("bob@test.local", "bob", "google-alice", ErrorCodes.IdentityConflict)]
    public async Task AddAsync_OnATakenKey_IsRefusedLikeTheMongoUniqueIndexes(
        string email,
        string handle,
        string subject,
        string expectedReason)
    {
        var alice = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice") with { Identities = [Google("google-alice")] });

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _repo.AddAsync(Mk(email: email, handle: handle) with { Identities = [Google(subject)] }));

        Assert.Equal(expectedReason, ex.Reason);
        Assert.Equal(alice.Id, (await _repo.GetByEmailAsync("alice@test.local"))!.Id);
        Assert.Equal(alice.Id, (await _repo.GetByHandleAsync("alice"))!.Id);
        Assert.Null(await _repo.GetByEmailAsync("bob@test.local"));
        Assert.Null(await _repo.GetByHandleAsync("bob"));
    }

    [Theory]
    [InlineData("ALICE@test.local", "alice", "google-alice", ErrorCodes.EmailTaken)]
    [InlineData("bob@test.local", "Alice", "google-alice", ErrorCodes.HandleTaken)]
    [InlineData("bob@test.local", "bob", "google-alice", ErrorCodes.IdentityConflict)]
    public async Task UpdateAsync_TowardsAKeyOfAnotherUser_IsRefusedAndKeepsBothUsers(
        string email,
        string handle,
        string subject,
        string expectedReason)
    {
        var alice = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice") with { Identities = [Google("google-alice")] });
        var bob = await _repo.AddAsync(Mk(email: "bob@test.local", handle: "bob"));

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _repo.UpdateAsync(bob with { Email = email, Handle = handle, Identities = [Google(subject)] }));

        Assert.Equal(expectedReason, ex.Reason);
        Assert.Equal(alice.Id, (await _repo.GetByEmailAsync("alice@test.local"))!.Id);
        Assert.Equal(alice.Id, (await _repo.GetByHandleAsync("alice"))!.Id);
        Assert.Equal(alice.Id, (await _repo.GetByIdentityAsync("google", "google-alice"))!.Id);
        Assert.Equal(bob, await _repo.GetByIdAsync(bob.Id));
        Assert.Equal(bob.Id, (await _repo.GetByEmailAsync("bob@test.local"))!.Id);
        Assert.Equal(bob.Id, (await _repo.GetByHandleAsync("bob"))!.Id);
    }

    [Fact]
    public async Task UpdateAsync_KeepingItsOwnEmailHandleAndIdentity_Succeeds()
    {
        var alice = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice") with { Identities = [Google("google-alice")] });

        var updated = await _repo.UpdateAsync(alice with { Email = "ALICE@test.local", Handle = "Alice", DisplayName = "Alice bis" });

        Assert.Equal("Alice bis", updated.DisplayName);
        Assert.Equal(alice.Id, (await _repo.GetByEmailAsync("alice@test.local"))!.Id);
        Assert.Equal(alice.Id, (await _repo.GetByHandleAsync("alice"))!.Id);
    }

    [Fact]
    public async Task UpdateAsync_ReleasesThePreviousEmailAndHandleForOtherUsers()
    {
        var alice = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice"));
        await _repo.UpdateAsync(alice with { Email = "alice2@test.local", Handle = "alice2" });

        var newcomer = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice"));

        Assert.Equal(newcomer.Id, (await _repo.GetByEmailAsync("alice@test.local"))!.Id);
        Assert.Equal(newcomer.Id, (await _repo.GetByHandleAsync("alice"))!.Id);
    }

    [Fact]
    public async Task UpdateAsync_PreservesSupporterSinceAvatarIdAndDimWatched()
    {
        var since = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        var created = await _repo.AddAsync(Mk() with { SupporterSince = since, AvatarId = "bolt", DimWatched = true });

        var updated = await _repo.UpdateAsync(created with { DisplayName = "Alice renamed" });

        Assert.Equal(since, updated.SupporterSince);
        Assert.Equal("bolt", updated.AvatarId);
        Assert.True(updated.DimWatched);

        var reloaded = await _repo.GetByIdAsync(created.Id);
        Assert.Equal(since, reloaded!.SupporterSince);
        Assert.Equal("bolt", reloaded.AvatarId);
        Assert.True(reloaded.DimWatched);
    }

    [Fact]
    public async Task MarkEmailVerifiedAsync_KeepsTheFirstConfirmationDate()
    {
        var first = new DateTimeOffset(2026, 11, 25, 9, 0, 0, TimeSpan.Zero);
        var created = await _repo.AddAsync(Mk());

        Assert.True(await _repo.MarkEmailVerifiedAsync(created.Id, first));
        Assert.False(await _repo.MarkEmailVerifiedAsync(created.Id, first.AddDays(1)));
        Assert.False(await _repo.MarkEmailVerifiedAsync("ghost", first));

        var reloaded = await _repo.GetByIdAsync(created.Id);
        Assert.Equal(first, reloaded!.EmailVerifiedAt);
        Assert.Equal(created.Version + 1, reloaded.Version);
    }

    [Fact]
    public async Task UpdateAsync_PreservesTheConfirmationDate()
    {
        var confirmedAt = new DateTimeOffset(2026, 11, 25, 9, 0, 0, TimeSpan.Zero);
        var created = await _repo.AddAsync(Mk() with { EmailVerifiedAt = confirmedAt });

        await _repo.UpdateAsync(created with { DisplayName = "Alice renamed" });

        Assert.Equal(confirmedAt, (await _repo.GetByIdAsync(created.Id))!.EmailVerifiedAt);
    }

    [Fact]
    public async Task DeleteAsync_RemovesUserAndIndexes()
    {
        var created = await _repo.AddAsync(Mk(email: "alice@test.local", handle: "alice"));

        Assert.False(await _repo.DeleteAsync("ghost"));
        Assert.True(await _repo.DeleteAsync(created.Id));
        Assert.Null(await _repo.GetByIdAsync(created.Id));
        Assert.Null(await _repo.GetByEmailAsync("alice@test.local"));
        Assert.Null(await _repo.GetByHandleAsync("alice"));
    }

    [Fact]
    public async Task ListPublicProfilesAsync_ExcludesPrivateSuspendedAndHandleless()
    {
        await _repo.AddAsync(Mk(email: "pub@test.local", handle: "publicuser"));
        await _repo.AddAsync(Mk(email: "priv@test.local", handle: "privateuser") with { IsProfilePublic = false });
        await _repo.AddAsync(Mk(email: "suspended@test.local", handle: "suspended") with { Suspension = new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) });
        await _repo.AddAsync(Mk(email: "none@test.local", handle: ""));

        var result = await _repo.ListPublicProfilesAsync(100);

        Assert.Single(result);
        Assert.Equal("publicuser", result[0].Handle);
    }

    [Fact]
    public async Task ListPublicProfilesAsync_OrdersByUpdatedAtDescending()
    {
        var older = Mk(email: "old@test.local", handle: "older") with { UpdatedAt = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero) };
        var newer = Mk(email: "new@test.local", handle: "newer") with { UpdatedAt = new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero) };
        await _repo.AddAsync(older);
        await _repo.AddAsync(newer);

        var result = await _repo.ListPublicProfilesAsync(100);

        Assert.Equal(NewestHandlesFirst, result.Select(p => p.Handle).ToArray());
    }

    [Fact]
    public async Task ListPublicProfilesAsync_RespectsLimit()
    {
        for (var i = 0; i < 5; i++)
            await _repo.AddAsync(Mk(email: $"u{i}@test.local", handle: $"user{i}"));

        var result = await _repo.ListPublicProfilesAsync(3);

        Assert.Equal(3, result.Count);
    }

    [Fact]
    public async Task AddAsync_PersistsNotifyOnNewFollower()
    {
        var created = await _repo.AddAsync(Mk() with
        {
            NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.NewFollower] = false }
        });

        Assert.False(created.NotifiesOn(UserNotificationType.NewFollower));
    }

    [Fact]
    public async Task UpdateAsync_PersistsNotifyOnNewFollower()
    {
        var created = await _repo.AddAsync(Mk() with
        {
            NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.NewFollower] = true }
        });
        var toUpdate = created with
        {
            NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.NewFollower] = false }
        };
        Assert.False(toUpdate.NotifiesOn(UserNotificationType.NewFollower));

        var updated = await _repo.UpdateAsync(toUpdate);

        Assert.False(updated.NotifiesOn(UserNotificationType.NewFollower));
        Assert.False((await _repo.GetByIdAsync(created.Id))!.NotifiesOn(UserNotificationType.NewFollower));
    }

    [Fact]
    public async Task AddAsync_PersistsLetterboxdUsername()
    {
        var created = await _repo.AddAsync(Mk() with { LetterboxdUsername = "dave_v" });

        Assert.Equal("dave_v", created.LetterboxdUsername);
    }

    [Fact]
    public async Task UpdateAsync_KeepsTheLetterboxdSyncTogglesAndCounts()
    {
        var created = await _repo.AddAsync(Mk() with
        {
            LetterboxdSyncWatchlist = false,
            LetterboxdSyncWatched = false,
            LetterboxdWatchlistCount = 4,
            LetterboxdWatchedCount = 9
        });

        await _repo.UpdateAsync(created with { DisplayName = "Alice renamed" });
        var reloaded = await _repo.GetByIdAsync(created.Id);

        Assert.Equal(
            (false, false, 4, 9),
            (reloaded!.LetterboxdSyncWatchlist, reloaded.LetterboxdSyncWatched, reloaded.LetterboxdWatchlistCount, reloaded.LetterboxdWatchedCount));
    }

    [Fact]
    public async Task SetLetterboxdLinkedCountsAsync_StoresBothCountsAndBumpsTheVersion()
    {
        var created = await _repo.AddAsync(Mk() with { LetterboxdUsername = "dave_v" });

        await _repo.SetLetterboxdLinkedCountsAsync(created.Id, 7, 120);
        var reloaded = await _repo.GetByIdAsync(created.Id);

        Assert.Equal((7, 120), (reloaded!.LetterboxdWatchlistCount, reloaded.LetterboxdWatchedCount));
        Assert.Equal(created.Version + 1, reloaded.Version);
        Assert.Equal("dave_v", reloaded.LetterboxdUsername);
    }

    [Fact]
    public async Task SearchPublicAsync_MatchesDisplayNameAndHandleAnywhere()
    {
        await _repo.AddAsync(Mk(email: "lea@test.local", handle: "lea_m", displayName: "Léa Moreau"));
        await _repo.AddAsync(Mk(email: "sofia@test.local", handle: "sofiamorgane", displayName: "Sofia Benali"));
        await _repo.AddAsync(Mk(email: "paul@test.local", handle: "paulv", displayName: "Paul Vidal"));

        var found = await _repo.SearchPublicAsync("mor", 20);

        Assert.Equal(["lea_m", "sofiamorgane"], found.Select(u => u.Handle).Order());
    }

    [Fact]
    public async Task SearchPublicAsync_IgnoresDiacritics()
    {
        await _repo.AddAsync(Mk(email: "lea@test.local", handle: "lea_m", displayName: "Léa Moreau"));

        var found = await _repo.SearchPublicAsync("lea", 20);

        Assert.Equal("lea_m", found.Single().Handle);
    }

    [Fact]
    public async Task SearchPublicAsync_ExcludesPrivateProfiles()
    {
        var user = Mk(email: "lea@test.local", handle: "lea_m", displayName: "Léa Moreau") with { IsProfilePublic = false };
        await _repo.AddAsync(user);

        var found = await _repo.SearchPublicAsync("moreau", 20);

        Assert.Empty(found);
    }

    [Fact]
    public async Task SearchPublicAsync_ExcludesSuspendedMembers()
    {
        var user = Mk(email: "lea@test.local", handle: "lea_m", displayName: "Léa Moreau") with { Suspension = new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) };
        await _repo.AddAsync(user);

        Assert.Empty(await _repo.SearchPublicAsync("moreau", 20));
    }

    [Fact]
    public async Task SearchPublicAsync_ExcludesUsersWithoutHandle()
    {
        await _repo.AddAsync(Mk(email: "lea@test.local", handle: "", displayName: "Léa Moreau"));

        var found = await _repo.SearchPublicAsync("moreau", 20);

        Assert.Empty(found);
    }

    [Fact]
    public async Task SearchPublicAsync_QueryTooShort_ReturnsEmpty()
    {
        await _repo.AddAsync(Mk(email: "lea@test.local", handle: "lea_m", displayName: "Léa Moreau"));

        Assert.Empty(await _repo.SearchPublicAsync("m", 20));
        Assert.Empty(await _repo.SearchPublicAsync("  ", 20));
    }

    [Fact]
    public async Task SearchPublicAsync_HonoursTheLimit()
    {
        await _repo.AddAsync(Mk(email: "a@test.local", handle: "morgane_a", displayName: "Morgane A"));
        await _repo.AddAsync(Mk(email: "b@test.local", handle: "morgane_b", displayName: "Morgane B"));

        var found = await _repo.SearchPublicAsync("morgane", 1);

        Assert.Single(found);
    }

    [Fact]
    public async Task SearchPublicAsync_KeepsPrefixMatchesWhenTheLimitTruncates()
    {
        for (var index = 0; index < 300; index++)
            await _repo.AddAsync(Mk(
                email: $"noise{index}@test.local",
                handle: $"contested{index}morgane",
                displayName: $"Bruit {index}"));
        await _repo.AddAsync(Mk(email: "lea@test.local", handle: "lea_m", displayName: "Morgane Leroy"));

        var found = await _repo.SearchPublicAsync("morgane", 20);

        Assert.Equal(20, found.Count);
        Assert.Equal("lea_m", found[0].Handle);
    }

    [Fact]
    public async Task SearchPublicAsync_OrdersDeterministicallyAcrossCalls()
    {
        for (var index = 0; index < 10; index++)
            await _repo.AddAsync(Mk(
                email: $"user{index}@test.local",
                handle: $"morgane{index}",
                displayName: $"Morgane {index}"));

        var first = await _repo.SearchPublicAsync("morgane", 5);
        var second = await _repo.SearchPublicAsync("morgane", 5);

        Assert.Equal(first.Select(u => u.Handle), second.Select(u => u.Handle));
    }

    [Fact]
    public async Task UpdateAsync_KeepsEventTemplates()
    {
        var added = await _repo.AddAsync(Mk());

        await _repo.UpdateAsync(added with
        {
            EventTemplates =
            [
                new EventTemplate
                {
                    Id = "tpl1",
                    Name = "Soirée horreur",
                    Config = new EventConfig { Theme = "🎃 Halloween", MaxProposalsPerParticipant = 3 },
                    CreatedAt = DateTimeOffset.UtcNow
                }
            ]
        });

        var reloaded = await _repo.GetByIdAsync(added.Id);

        var template = Assert.Single(reloaded!.EventTemplates);
        Assert.Equal("Soirée horreur", template.Name);
        Assert.Equal("🎃 Halloween", template.Config.Theme);
        Assert.Equal(3, template.Config.MaxProposalsPerParticipant);
    }

    private static EventTemplate Template(string id, string name) => new()
    {
        Id = id,
        Name = name,
        Config = new EventConfig(),
        CreatedAt = DateTimeOffset.UtcNow
    };

    private static readonly DateTimeOffset TemplateNow = new(2030, 1, 1, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task AddEventTemplateAsync_AppendsAndTouchesUpdatedAt()
    {
        var added = await _repo.AddAsync(Mk());

        var ok = await _repo.AddEventTemplateAsync(added.Id, Template("t1", "Un"), 5, TemplateNow);
        var reloaded = await _repo.GetByIdAsync(added.Id);

        Assert.True(ok);
        Assert.Equal(["Un"], reloaded!.EventTemplates.Select(t => t.Name));
        Assert.Equal(TemplateNow, reloaded.UpdatedAt);
    }

    [Fact]
    public async Task AddEventTemplateAsync_RefusesBeyondTheCap()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddEventTemplateAsync(added.Id, Template("t1", "Un"), 2, TemplateNow);
        await _repo.AddEventTemplateAsync(added.Id, Template("t2", "Deux"), 2, TemplateNow);

        var ok = await _repo.AddEventTemplateAsync(added.Id, Template("t3", "Trois"), 2, TemplateNow);

        Assert.False(ok);
        Assert.Equal(2, (await _repo.GetByIdAsync(added.Id))!.EventTemplates.Count);
    }

    [Fact]
    public async Task AddEventTemplateAsync_UnknownUser_ReturnsFalse()
    {
        Assert.False(await _repo.AddEventTemplateAsync("nope", Template("t1", "Un"), 5, TemplateNow));
    }

    [Fact]
    public async Task ReplaceEventTemplateAsync_KeepsThePosition()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddEventTemplateAsync(added.Id, Template("t1", "Un"), 5, TemplateNow);
        await _repo.AddEventTemplateAsync(added.Id, Template("t2", "Deux"), 5, TemplateNow);
        await _repo.AddEventTemplateAsync(added.Id, Template("t3", "Trois"), 5, TemplateNow);

        var ok = await _repo.ReplaceEventTemplateAsync(added.Id, Template("t2", "Deux bis"), TemplateNow);

        Assert.True(ok);
        Assert.Equal(["Un", "Deux bis", "Trois"], (await _repo.GetByIdAsync(added.Id))!.EventTemplates.Select(t => t.Name));
    }

    [Fact]
    public async Task ReplaceEventTemplateAsync_UnknownTemplate_ReturnsFalse()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddEventTemplateAsync(added.Id, Template("t1", "Un"), 5, TemplateNow);

        Assert.False(await _repo.ReplaceEventTemplateAsync(added.Id, Template("nope", "X"), TemplateNow));
    }

    [Fact]
    public async Task RemoveEventTemplateAsync_RemovesOnlyThatTemplate()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddEventTemplateAsync(added.Id, Template("t1", "Un"), 5, TemplateNow);
        await _repo.AddEventTemplateAsync(added.Id, Template("t2", "Deux"), 5, TemplateNow);

        var ok = await _repo.RemoveEventTemplateAsync(added.Id, "t1", TemplateNow);

        Assert.True(ok);
        Assert.Equal(["Deux"], (await _repo.GetByIdAsync(added.Id))!.EventTemplates.Select(t => t.Name));
    }

    [Fact]
    public async Task RemoveEventTemplateAsync_UnknownTemplate_ReturnsFalse()
    {
        var added = await _repo.AddAsync(Mk());

        Assert.False(await _repo.RemoveEventTemplateAsync(added.Id, "nope", TemplateNow));
    }

    [Fact]
    public async Task AddAndUpdate_KeepTheAvatarPhoto()
    {
        var photo = new AvatarPhoto { Key = AvatarPhotoKeys.Sample, IsActive = true, UpdatedAt = TemplateNow };
        var added = await _repo.AddAsync(Mk() with { AvatarPhoto = photo });

        Assert.Equal(photo, (await _repo.GetByIdAsync(added.Id))!.AvatarPhoto);

        var inactive = photo with { IsActive = false };
        await _repo.UpdateAsync((await _repo.GetByIdAsync(added.Id))! with { AvatarPhoto = inactive });

        Assert.Equal(inactive, (await _repo.GetByIdAsync(added.Id))!.AvatarPhoto);
    }

    [Fact]
    public async Task AddFavoriteAsync_AppendsInOrderAndTouchesUpdatedAt()
    {
        var added = await _repo.AddAsync(Mk());

        Assert.True(await _repo.AddFavoriteAsync(added.Id, Favorite(949, "Heat"), 3, TemplateNow));
        Assert.True(await _repo.AddFavoriteAsync(added.Id, Favorite(27205, "Inception"), 3, TemplateNow));
        var reloaded = await _repo.GetByIdAsync(added.Id);

        Assert.Equal(["Heat", "Inception"], reloaded!.Favorites.Select(f => f.Title));
        Assert.Equal(TemplateNow, reloaded.UpdatedAt);
    }

    [Fact]
    public async Task AddFavoriteAsync_RefusesBeyondTheCap()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddFavoriteAsync(added.Id, Favorite(1, "Un"), 2, TemplateNow);
        await _repo.AddFavoriteAsync(added.Id, Favorite(2, "Deux"), 2, TemplateNow);

        var ok = await _repo.AddFavoriteAsync(added.Id, Favorite(3, "Trois"), 2, TemplateNow);

        Assert.False(ok);
        Assert.Equal(2, (await _repo.GetByIdAsync(added.Id))!.Favorites.Count);
    }

    [Fact]
    public async Task AddFavoriteAsync_RefusesTheSameTitleTwice()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddFavoriteAsync(added.Id, Favorite(949, "Heat"), 3, TemplateNow);

        var ok = await _repo.AddFavoriteAsync(added.Id, Favorite(949, "Heat"), 3, TemplateNow);

        Assert.False(ok);
        Assert.Single((await _repo.GetByIdAsync(added.Id))!.Favorites);
    }

    [Fact]
    public async Task AddFavoriteAsync_AcceptsAFilmAndASeriesSharingANumber()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddFavoriteAsync(added.Id, Favorite(1920, "Twin Peaks"), 3, TemplateNow);

        var ok = await _repo.AddFavoriteAsync(added.Id, Favorite(1920, "Twin Peaks", MovieMediaType.Tv), 3, TemplateNow);

        Assert.True(ok);
        Assert.Equal(2, (await _repo.GetByIdAsync(added.Id))!.Favorites.Count);
    }

    [Fact]
    public async Task AddFavoriteAsync_UnknownUser_ReturnsFalse()
    {
        Assert.False(await _repo.AddFavoriteAsync("nope", Favorite(949, "Heat"), 3, TemplateNow));
    }

    [Fact]
    public async Task RemoveFavoriteAsync_RemovesOnlyThatTitle()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddFavoriteAsync(added.Id, Favorite(1920, "Twin Peaks"), 3, TemplateNow);
        await _repo.AddFavoriteAsync(added.Id, Favorite(1920, "Twin Peaks", MovieMediaType.Tv), 3, TemplateNow);
        await _repo.AddFavoriteAsync(added.Id, Favorite(949, "Heat"), 3, TemplateNow);

        var ok = await _repo.RemoveFavoriteAsync(added.Id, 1920, MovieMediaType.Tv, TemplateNow);
        var remaining = (await _repo.GetByIdAsync(added.Id))!.Favorites;

        Assert.True(ok);
        Assert.Equal([(1920, MovieMediaType.Movie), (949, MovieMediaType.Movie)], remaining.Select(f => (f.TmdbId, f.MediaType)));
    }

    [Fact]
    public async Task RemoveFavoriteAsync_AbsentTitle_ReturnsFalse()
    {
        var added = await _repo.AddAsync(Mk());

        Assert.False(await _repo.RemoveFavoriteAsync(added.Id, 949, MovieMediaType.Movie, TemplateNow));
    }

    [Fact]
    public async Task UpdateAsync_KeepsFavorites()
    {
        var added = await _repo.AddAsync(Mk());
        await _repo.AddFavoriteAsync(added.Id, Favorite(949, "Heat"), 3, TemplateNow);
        var current = (await _repo.GetByIdAsync(added.Id))!;

        await _repo.UpdateAsync(current with { Bio = "Cinéphile" });

        Assert.Equal(["Heat"], (await _repo.GetByIdAsync(added.Id))!.Favorites.Select(f => f.Title));
    }

    private Task TargetedWriteAsync(string writer, string userId, int write) => writer switch
    {
        "letterboxdListSyncs" => _repo.SetLetterboxdListSyncsAsync(userId, new Dictionary<LetterboxdImportTarget, LetterboxdListSync> { [LetterboxdImportTarget.Watchlist] = new(TemplateNow.AddSeconds(write), null) }),
        "letterboxdPendingCount" => _repo.SetLetterboxdPendingReconciliationCountAsync(userId, write),
        "letterboxdLinkedCounts" => _repo.SetLetterboxdLinkedCountsAsync(userId, write, write),
        "addTemplate" => _repo.AddEventTemplateAsync(userId, Template($"t{write}", "Ajout"), int.MaxValue, TemplateNow),
        _ => _repo.ReplaceEventTemplateAsync(userId, Template("t0", $"Remplacement {write}"), TemplateNow),
    };

    [Theory]
    [InlineData("letterboxdListSyncs")]
    [InlineData("letterboxdPendingCount")]
    [InlineData("letterboxdLinkedCounts")]
    [InlineData("addTemplate")]
    [InlineData("replaceTemplate")]
    public async Task TargetedWrites_RacingADelete_NeverBringTheUserBack(string writer)
    {
        for (var round = 0; round < 100; round++)
        {
            var user = await _repo.AddAsync(Mk(email: $"gone{round}@test.local", handle: $"gone{round}") with
            {
                EventTemplates = [Template("t0", "Initial")]
            });
            using var writing = new ManualResetEventSlim();

            await StartingLine.RunTogetherAsync(
                async () =>
                {
                    try
                    {
                        for (var write = 1; write <= 2_000; write++)
                        {
                            await TargetedWriteAsync(writer, user.Id, write);
                            writing.Set();
                        }
                    }
                    finally
                    {
                        writing.Set();
                    }
                },
                async () =>
                {
                    writing.Wait();
                    await _repo.DeleteAsync(user.Id);
                });

            Assert.Null(await _repo.GetByIdAsync(user.Id));
            Assert.Null(await _repo.GetByHandleAsync($"gone{round}"));
        }
    }

    [Theory]
    [InlineData("letterboxdListSyncs")]
    [InlineData("letterboxdPendingCount")]
    [InlineData("letterboxdLinkedCounts")]
    [InlineData("addTemplate")]
    [InlineData("replaceTemplate")]
    public async Task TargetedWrites_RacingHandleChanges_NeverRollBackAChange(string writer)
    {
        const int writes = 5_000;
        const int handleChanges = 50;
        const int writesBetweenHandleChanges = writes / handleChanges;
        var user = await _repo.AddAsync(Mk(email: "busy@test.local", handle: "busy0") with
        {
            EventTemplates = [Template("t0", "Initial")]
        });
        var writesMade = 0;

        async Task<bool> TryChangeHandleAsync(string handle)
        {
            var current = await _repo.GetByIdAsync(user.Id);
            try
            {
                await _repo.UpdateAsync(current! with { Handle = handle });
                return true;
            }
            catch (ConflictException ex) when (ex.Reason == ErrorCodes.ConcurrentUpdate)
            {
                return false;
            }
        }

        await StartingLine.RunTogetherAsync(
            async () =>
            {
                for (var write = 1; write <= writes; write++)
                {
                    await TargetedWriteAsync(writer, user.Id, write);
                    Interlocked.Increment(ref writesMade);
                    Thread.SpinWait(100);
                }
            },
            async () =>
            {
                for (var change = 1; change <= handleChanges; change++)
                {
                    while (Volatile.Read(ref writesMade) < (change - 1) * writesBetweenHandleChanges)
                        Thread.SpinWait(20);
                    while (!await TryChangeHandleAsync($"busy{change}"))
                        Thread.SpinWait(20);
                }
            });

        var reloaded = await _repo.GetByIdAsync(user.Id);
        Assert.Equal(user.Version + writes + handleChanges, reloaded!.Version);
        Assert.Equal($"busy{handleChanges}", reloaded.Handle);
        Assert.Equal(user.Id, (await _repo.GetByHandleAsync(reloaded.Handle))!.Id);
    }
}
