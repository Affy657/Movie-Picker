using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.Avatars;
using MoviePicker.Api.Application.Banners;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class PhotoModerationHandlersTests
{
    private const string Admin = "65f0c0ffee0000000000a001";
    private const string Site = "https://www.movie-picker.fr";
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 10, 0, 0, TimeSpan.Zero);
    private static readonly byte[] Image = [1, 2, 3];

    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryPhotoReportRepository _reports = new();
    private readonly InMemoryAvatarPhotoRepository _avatars = new();
    private readonly InMemoryBannerPhotoRepository _banners = new();
    private readonly InMemoryAdminAuditRepository _audit = new();
    private readonly InterleavingUnitOfWork _unitOfWork = new(new RecordingUnitOfWork());
    private readonly MovableClock _clock = new(Now);
    private readonly Mock<IEmailSender> _email = new();
    private readonly List<EmailMessage> _sent = [];
    private readonly Mock<IAdminAlerts> _alerts = new();
    private readonly CapturingLogger<ModerationNotices> _noticeLogs = new();
    private readonly MoviePickerOptions _options = new() { PublicWebBaseUrl = Site, ContactEmailAddress = "contact@movie-picker.fr" };

    public PhotoModerationHandlersTests()
    {
        _email.Setup(email => email.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Callback<EmailMessage, CancellationToken>((message, _) => _sent.Add(message))
            .Returns(Task.CompletedTask);
    }

    private AdminAuditJournal Journal() => new(_audit, _unitOfWork, _clock, NullLogger<AdminAuditJournal>.Instance);

    private ModerationNotices Notices() => new(_users, _email.Object, _alerts.Object, Options.Create(_options), _noticeLogs);

    private ListPhotoReportsHandler List() => new(_reports, _users, _clock);

    private RemoveReportedPhotoHandler Remove() => new(
        _reports,
        Journal(),
        new AvatarPhotoWriter(_users, _avatars, _unitOfWork, _clock, Options.Create(_options), NullLogger<AvatarPhotoWriter>.Instance),
        new ProfileBannerWriter(_users, _banners, _unitOfWork, _clock, Options.Create(_options), NullLogger<ProfileBannerWriter>.Instance),
        Notices(),
        _clock);

    private DismissPhotoReportHandler Dismiss() => new(_reports, _users, Journal(), Notices(), _clock);

    private async Task<User> MemberAsync(string name, Func<User, User>? photos = null)
    {
        var member = new User
        {
            Email = $"{name}@example.test",
            DisplayName = name,
            Handle = name,
            AvatarId = "bolt",
            CreatedAt = Now.AddDays(-30),
            UpdatedAt = Now.AddDays(-30)
        };
        return await _users.AddAsync(photos is null ? member : photos(member));
    }

    private async Task<User> WithAvatarAsync(string name, bool active = true)
    {
        var key = AvatarPhoto.NewKey();
        var owner = await MemberAsync(name, member => member with { AvatarPhoto = new AvatarPhoto { Key = key, IsActive = active, UpdatedAt = Now } });
        await _avatars.SaveAsync(StoredPhoto.Create(key, owner.Id, "image/webp", Image, Now));
        return owner;
    }

    private async Task<User> WithBannerPhotoAsync(string name, bool shownAsBanner = true)
    {
        var key = AvatarPhoto.NewKey();
        var banner = shownAsBanner ? ProfileBanner.FromPhoto(Now) : ProfileBanner.FromFilm(693134, "Dune", "/sunset.jpg", Now);
        var owner = await MemberAsync(name, member => member with { BannerPhoto = new BannerPhoto { Key = key, UpdatedAt = Now }, Banner = banner });
        await _banners.SaveAsync(StoredPhoto.Create(key, owner.Id, "image/webp", Image, Now));
        return owner;
    }

    private Task<PhotoReport> ReportAsync(User owner, User reporter, ReportedPhotoKind kind = ReportedPhotoKind.Avatar, DateTimeOffset? at = null) =>
        _reports.RecordAsync(new PhotoReportSubmission(
            owner.Id,
            kind,
            ReportedPhotos.StoredKeyOf(owner, kind)!,
            reporter.Id,
            at ?? Now.AddDays(-1)));

    private static AdminRemovePhotoRequest Removal(string rule = ModerationRules.Impersonation, string? note = null) =>
        new() { Rule = rule, Note = note };

    private sealed class InterleavingUnitOfWork(IUnitOfWork inner) : IUnitOfWork
    {
        public Func<Task>? BeforeNextWork { get; set; }

        public async Task ExecuteAsync(Func<CancellationToken, Task> work, CancellationToken ct = default)
        {
            if (BeforeNextWork is { } interleaved)
            {
                BeforeNextWork = null;
                await interleaved();
            }
            await inner.ExecuteAsync(work, ct);
        }
    }

    private string[] SentTo() => [.. _sent.Select(message => message.ToEmail).Order(StringComparer.Ordinal)];

    [Fact]
    public async Task List_KeepsTheOpenReportsWhosePhotoIsStillShown_LastReportedFirst()
    {
        var reporter = await MemberAsync("sam");
        var avatarOwner = await WithAvatarAsync("lea");
        var bannerOwner = await WithBannerPhotoAsync("noe");
        var hiddenAvatar = await WithAvatarAsync("ines", active: false);
        var hiddenBanner = await WithBannerPhotoAsync("theo", shownAsBanner: false);
        var avatarReport = await ReportAsync(avatarOwner, reporter, at: Now.AddHours(-5));
        var bannerReport = await ReportAsync(bannerOwner, reporter, ReportedPhotoKind.Banner, Now.AddHours(-1));
        await ReportAsync(hiddenAvatar, reporter);
        await ReportAsync(hiddenBanner, reporter, ReportedPhotoKind.Banner);

        var page = await List().HandleAsync();

        Assert.Equal([bannerReport.Id, avatarReport.Id], page.Items.Select(item => item.Id).ToArray());
        Assert.Equivalent(
            new AdminPhotoReportResponse
            {
                Id = bannerReport.Id,
                Photo = "banner",
                OwnerId = bannerOwner.Id,
                OwnerHandle = "noe",
                OwnerDisplayName = "noe",
                ImagePath = "/api/v1/banners/" + bannerOwner.BannerPhoto!.Key,
                ReportCount = 1,
                FirstReportedAt = Now.AddHours(-1),
                LastReportedAt = Now.AddHours(-1)
            },
            page.Items[0],
            strict: true);
        Assert.Equal("/api/v1/avatars/" + avatarOwner.AvatarPhoto!.Key, page.Items[1].ImagePath);
    }

    [Fact]
    public async Task List_LeavesOutDecidedReportsAndThePhotosReplacedSince()
    {
        var reporter = await MemberAsync("sam");
        var dismissed = await WithAvatarAsync("lea");
        var replaced = await WithAvatarAsync("noe");
        await Dismiss().HandleAsync(Admin, (await ReportAsync(dismissed, reporter)).Id, new AdminDismissPhotoReportRequest());
        _sent.Clear();
        var replacedReport = await ReportAsync(replaced, reporter);
        await _users.UpdateAsync(replaced with { AvatarPhoto = new AvatarPhoto { Key = AvatarPhoto.NewKey(), IsActive = true, UpdatedAt = Now } });

        Assert.Empty((await List().HandleAsync()).Items);
        Assert.Equal(PhotoReportStatus.Obsolete, (await _reports.GetAsync(replacedReport.Id))!.Status);
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task List_KeepsTheReportOfAPhotoOnlyHiddenOpen_SinceItCanBeShownAgain()
    {
        var reporter = await MemberAsync("sam");
        var hidden = await WithAvatarAsync("ines", active: false);
        var report = await ReportAsync(hidden, reporter);

        Assert.Empty((await List().HandleAsync()).Items);

        Assert.Equal(PhotoReportStatus.Open, (await _reports.GetAsync(report.Id))!.Status);
    }

    [Fact]
    public async Task List_ReportsOfReplacedPhotos_CannotHideTheShownOnesBehindThem()
    {
        var reporter = await MemberAsync("sam");
        var shown = await ReportAsync(await WithAvatarAsync("lea"), reporter, at: Now.AddDays(-2));
        var scanned = ListPhotoReportsHandler.BatchSize * ListPhotoReportsHandler.MaxBatches;
        for (var index = 0; index < scanned; index++)
        {
            var replaced = await WithAvatarAsync($"r{index}");
            await ReportAsync(replaced, reporter, at: Now.AddMinutes(-index));
            await _users.UpdateAsync(replaced with { AvatarPhoto = null });
        }

        var page = await List().HandleAsync();

        Assert.Equal([shown.Id], page.Items.Select(item => item.Id).ToArray());
    }

    [Fact]
    public async Task List_ShowsFiftyReportsAtMost()
    {
        var reporter = await MemberAsync("sam");
        for (var index = 0; index < ListPhotoReportsHandler.MaxItems + 5; index++)
            await ReportAsync(await WithAvatarAsync($"m{index}"), reporter, at: Now.AddMinutes(-index));

        Assert.Equal(ListPhotoReportsHandler.MaxItems, (await List().HandleAsync()).Items.Count);
    }

    [Fact]
    public async Task Remove_Avatar_TakesItDown_DecidesTheReport_JournalsAndTellsTheOwnerAndTheReporters()
    {
        var owner = await WithAvatarAsync("lea");
        var key = owner.AvatarPhoto!.Key;
        var first = await MemberAsync("sam");
        var second = await MemberAsync("noe");
        await ReportAsync(owner, first, at: Now.AddDays(-2));
        var report = await ReportAsync(owner, second);

        await Remove().HandleAsync(Admin, report.Id, Removal(note: "same photo as a public figure"));

        var stored = await _users.GetByIdAsync(owner.Id);
        Assert.Null(stored!.AvatarPhoto);
        Assert.Equal(owner.Version + 1, stored.Version);
        Assert.Null(await _avatars.GetByKeyAsync(key));
        var decided = Assert.Single(_reports.All);
        Assert.Equal((PhotoReportStatus.Removed, ModerationRule.Impersonation, Now), (decided.Status, decided.Rule!.Value, decided.DecidedAt!.Value));
        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(
            (Admin, AdminActionNames.PhotoRemoved, owner.Id, $"kind=avatar key={key} rule=impersonation note=same photo as a public figure"),
            (entry.ActorUserId, entry.Action, entry.TargetUserId, entry.Reason));
        Assert.Equal(["lea@example.test", "noe@example.test", "sam@example.test"], SentTo());
        Assert.Equal("Votre photo de profil a été retirée", _sent.Single(message => message.ToEmail == "lea@example.test").Subject);
        var toFirstReporter = _sent.Single(message => message.ToEmail == "sam@example.test");
        Assert.Equal("Votre signalement a été traité", toFirstReporter.Subject);
        Assert.Contains("20 décembre 2026", toFirstReporter.TextBody);
        Assert.Contains("@lea", toFirstReporter.TextBody);
    }

    [Fact]
    public async Task Remove_BannerPhoto_LeavesTheProfileWithoutBanner()
    {
        var owner = await WithBannerPhotoAsync("lea");
        var key = owner.BannerPhoto!.Key;
        var report = await ReportAsync(owner, await MemberAsync("sam"), ReportedPhotoKind.Banner);

        await Remove().HandleAsync(Admin, report.Id, Removal(ModerationRules.ViolentSexualHateful));

        var stored = await _users.GetByIdAsync(owner.Id);
        Assert.Null(stored!.BannerPhoto);
        Assert.Null(stored.Banner);
        Assert.Null(await _banners.GetByKeyAsync(key));
        Assert.Equal("Votre bannière a été retirée", _sent.Single(message => message.ToEmail == "lea@example.test").Subject);
    }

    [Fact]
    public async Task Remove_PhotoChangedSinceTheReport_IsAConflict_AndChangesNothing()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        var replaced = await _users.UpdateAsync(owner with { AvatarPhoto = new AvatarPhoto { Key = AvatarPhoto.NewKey(), IsActive = true, UpdatedAt = Now } });

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Remove().HandleAsync(Admin, report.Id, Removal()));

        Assert.Equal(ErrorCodes.ReportedPhotoChanged, refused.Reason);
        Assert.Equal(replaced.AvatarPhoto, (await _users.GetByIdAsync(owner.Id))!.AvatarPhoto);
        Assert.Equal(PhotoReportStatus.Obsolete, Assert.Single(_reports.All).Status);
        Assert.Empty(await _audit.ListOldestFirstAsync());
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Remove_DecidedReport_IsAConflict()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        await Dismiss().HandleAsync(Admin, report.Id, new AdminDismissPhotoReportRequest());

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Remove().HandleAsync(Admin, report.Id, Removal()));

        Assert.Equal(ErrorCodes.PhotoReportDecided, refused.Reason);
        Assert.NotNull((await _users.GetByIdAsync(owner.Id))!.AvatarPhoto);
    }

    [Fact]
    public async Task Remove_UnknownReport_IsNotFound()
    {
        var refused = await Assert.ThrowsAsync<NotFoundException>(() => Remove().HandleAsync(Admin, "65f0c0ffee0000000000b001", Removal()));

        Assert.Equal(ErrorCodes.PhotoReportNotFound, refused.Reason);
    }

    [Fact]
    public async Task Remove_UnknownRule_IsRefusedBeforeAnything()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));

        var refused = await Assert.ThrowsAsync<BadRequestException>(() => Remove().HandleAsync(Admin, report.Id, Removal(ModerationRules.SpamOrBot)));

        Assert.Equal(ErrorCodes.ValidationFailed, refused.Reason);
        Assert.NotNull((await _users.GetByIdAsync(owner.Id))!.AvatarPhoto);
    }

    [Fact]
    public async Task Remove_EmailThatFails_AlertsTheAdministrators_AndTheRemovalStands()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        _email.Setup(email => email.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new EmailDeliveryException("Resend is down"));

        await Remove().HandleAsync(Admin, report.Id, Removal());

        Assert.Null((await _users.GetByIdAsync(owner.Id))!.AvatarPhoto);
        Assert.Equal(2, _noticeLogs.Entries.Count(entry => entry.Level == LogLevel.Error));
        _alerts.Verify(alerts => alerts.ModerationEmailFailedAsync(
            It.Is<User>(user => user.Handle == "lea"), ModerationNotices.PhotoRemovedTag, It.IsAny<CancellationToken>()), Times.Once);
        _alerts.Verify(alerts => alerts.ModerationEmailFailedAsync(
            It.Is<User>(user => user.Handle == "sam"), ModerationNotices.ReportHandledTag, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Dismiss_KeepsThePhoto_JournalsAndTellsTheReportersOnly()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));

        await Dismiss().HandleAsync(Admin, report.Id, new AdminDismissPhotoReportRequest { Note = "a film still" });

        Assert.NotNull((await _users.GetByIdAsync(owner.Id))!.AvatarPhoto);
        Assert.Equal(PhotoReportStatus.Dismissed, Assert.Single(_reports.All).Status);
        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(
            (AdminActionNames.PhotoDismissed, owner.Id, $"kind=avatar key={owner.AvatarPhoto!.Key} note=a film still"),
            (entry.Action, entry.TargetUserId, entry.Reason));
        var told = Assert.Single(_sent);
        Assert.Equal(("sam@example.test", "Votre signalement a été traité"), (told.ToEmail, told.Subject));
        Assert.Contains("reste en ligne", told.TextBody);
    }

    [Fact]
    public async Task Remove_AfterADismissalReopenedByANewReporter_TellsOnlyTheReportersNotYetTold()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        await Dismiss().HandleAsync(Admin, report.Id, new AdminDismissPhotoReportRequest());
        await ReportAsync(owner, await MemberAsync("noe"));
        _sent.Clear();

        await Remove().HandleAsync(Admin, report.Id, Removal());

        Assert.Equal(["lea@example.test", "noe@example.test"], SentTo());
    }

    [Fact]
    public async Task Remove_TellsAReporterWhoReportedWhileTheDecisionWasUnderWay()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        var late = await MemberAsync("noe");
        _unitOfWork.BeforeNextWork = () => ReportAsync(owner, late, at: Now);

        await Remove().HandleAsync(Admin, report.Id, Removal());

        Assert.Equal(["lea@example.test", "noe@example.test", "sam@example.test"], SentTo());
        Assert.Contains(late.Id, Assert.Single(_reports.All).NotifiedUserIds);
    }

    [Fact]
    public async Task Dismiss_TellsAReporterWhoReportedWhileTheDecisionWasUnderWay()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        var late = await MemberAsync("noe");
        _unitOfWork.BeforeNextWork = () => ReportAsync(owner, late, at: Now);

        await Dismiss().HandleAsync(Admin, report.Id, new AdminDismissPhotoReportRequest());

        Assert.Equal(["noe@example.test", "sam@example.test"], SentTo());
        Assert.Contains(late.Id, Assert.Single(_reports.All).NotifiedUserIds);
    }

    [Fact]
    public async Task Remove_RacingAnotherRemoval_IsRefusedAsDecided_AndJournalsOnce()
    {
        var owner = await WithAvatarAsync("lea");
        var report = await ReportAsync(owner, await MemberAsync("sam"));
        _unitOfWork.BeforeNextWork = () => Remove().HandleAsync(Admin, report.Id, Removal());

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Remove().HandleAsync(Admin, report.Id, Removal()));

        Assert.Equal(ErrorCodes.PhotoReportDecided, refused.Reason);
        Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(PhotoReportStatus.Removed, Assert.Single(_reports.All).Status);
    }
}
