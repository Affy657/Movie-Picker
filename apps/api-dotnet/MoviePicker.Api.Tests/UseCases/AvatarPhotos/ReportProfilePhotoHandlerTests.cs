using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.AvatarPhotos;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Logging;
using MoviePicker.Api.Tests.UseCases.Auth.Passkeys;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.AvatarPhotos;

public sealed class ReportProfilePhotoHandlerTests
{
    private const string ReporterId = "665f00000000000000000001";
    private const string SecondReporterId = "665f00000000000000000002";

    private static readonly DateTimeOffset Now = new(2026, 11, 25, 9, 0, 0, TimeSpan.Zero);

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryPhotoReportRepository _reports = new();
    private readonly Mock<IAdminAlerts> _alerts = new();
    private readonly CapturingLogger<ReportProfilePhotoHandler> _logs = new();
    private readonly ReportProfilePhotoHandler _sut;

    public ReportProfilePhotoHandlerTests()
    {
        _sut = new ReportProfilePhotoHandler(new ShownProfiles(_users, new ListedAdmins([])), _reports, _alerts.Object, new FixedClock(Now), _logs);
    }

    private static string Key(char letter) => new(letter, 32);

    private async Task<User> OwnerAsync(Func<User, User>? photos = null, bool isPublic = true)
    {
        var user = new User
        {
            Email = "lea.moreau@example.test",
            DisplayName = "Léa Moreau",
            Handle = "lea" + Guid.NewGuid().ToString("N")[..6],
            AvatarId = "bolt",
            IsProfilePublic = isPublic,
            CreatedAt = Now,
            UpdatedAt = Now
        };
        return await _users.AddAsync(photos is null ? user : photos(user));
    }

    private static User WithAvatarPhoto(User user, bool isActive = true) =>
        user with { AvatarPhoto = new AvatarPhoto { Key = Key('a'), IsActive = isActive, UpdatedAt = Now } };

    private static User WithBannerPhoto(User user, bool shown = true) =>
        user with
        {
            BannerPhoto = new BannerPhoto { Key = Key('b'), UpdatedAt = Now },
            Banner = shown ? ProfileBanner.FromPhoto(Now) : ProfileBanner.FromFilm(693134, "Dune", "/dune.jpg", Now)
        };

    private Task ReportAsync(User owner, string photo, string reporterId = ReporterId) =>
        _sut.HandleAsync(reporterId, owner.Handle, new ReportProfilePhotoRequest { Photo = photo });

    private void AssertNoAlert() =>
        _alerts.Verify(
            a => a.PhotoReportedAsync(It.IsAny<User>(), It.IsAny<ReportedPhotoKind>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()),
            Times.Never);

    [Fact]
    public async Task Report_FirstReportOfAShownPhoto_AlertsTheAdministrators()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));

        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto);

        var report = Assert.Single(_reports.All);
        _alerts.Verify(
            a => a.PhotoReportedAsync(It.Is<User>(u => u.Id == owner.Id), ReportedPhotoKind.Avatar, report.Id, ReporterId, It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Report_SecondReporterOfAnOpenReport_DoesNotAlertAgain()
    {
        var owner = await OwnerAsync(user => WithBannerPhoto(user));

        await ReportAsync(owner, ReportProfilePhotoRequest.BannerPhoto);
        await ReportAsync(owner, ReportProfilePhotoRequest.BannerPhoto, SecondReporterId);

        Assert.Equal(2, Assert.Single(_reports.All).ReportCount);
        _alerts.Verify(
            a => a.PhotoReportedAsync(It.IsAny<User>(), ReportedPhotoKind.Banner, It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Report_LogsTheReport()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));

        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto);

        Assert.Contains(
            _logs.States.SelectMany(state => state),
            pair => pair.Key == "{OriginalFormat}" && Equals(pair.Value, ReportProfilePhotoHandler.ReportedLogMessage));
    }

    [Fact]
    public async Task Report_ShownPhoto_IsKeptForTheConsole()
    {
        var owner = await OwnerAsync(user => WithBannerPhoto(user));

        await ReportAsync(owner, ReportProfilePhotoRequest.BannerPhoto);

        var report = Assert.Single(_reports.All);
        Assert.Equal(owner.Id, report.OwnerUserId);
        Assert.Equal(ReportedPhotoKind.Banner, report.Kind);
        Assert.Equal(Key('b'), report.PhotoKey);
        Assert.Equal([new PhotoReporter(ReporterId, Now)], report.Reporters);
        Assert.Equal(PhotoReportStatus.Open, report.Status);
    }

    [Fact]
    public async Task Report_FromAFormerReporterOfADismissedPhoto_IsKeptButAlertsNobody()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));
        var first = await _reports.RecordAsync(new PhotoReportSubmission(owner.Id, ReportedPhotoKind.Avatar, Key('a'), ReporterId, Now.AddDays(-2)));
        await _reports.SaveDecisionAsync(first.Decided(PhotoReportStatus.Dismissed, null, Now.AddDays(-1)));

        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto);

        AssertNoAlert();
        Assert.Equal(PhotoReportStatus.Dismissed, Assert.Single(_reports.All).Status);
    }

    [Fact]
    public async Task Report_NewReporterOfADismissedPhoto_ReopensItAndAlertsTheAdministrators()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));
        var first = await _reports.RecordAsync(new PhotoReportSubmission(owner.Id, ReportedPhotoKind.Avatar, Key('a'), ReporterId, Now.AddDays(-2)));
        await _reports.SaveDecisionAsync(first.Decided(PhotoReportStatus.Dismissed, null, Now.AddDays(-1)));

        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto, SecondReporterId);

        var report = Assert.Single(_reports.All);
        Assert.Equal(PhotoReportStatus.Open, report.Status);
        _alerts.Verify(
            a => a.PhotoReportedAsync(It.Is<User>(u => u.Id == owner.Id), ReportedPhotoKind.Avatar, report.Id, SecondReporterId, It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Report_SecondNewReporterOfAReopenedPhoto_DoesNotAlertAgain()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));
        var first = await _reports.RecordAsync(new PhotoReportSubmission(owner.Id, ReportedPhotoKind.Avatar, Key('a'), ReporterId, Now.AddDays(-2)));
        await _reports.SaveDecisionAsync(first.Decided(PhotoReportStatus.Dismissed, null, Now.AddDays(-1)));

        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto, SecondReporterId);
        await ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto, "665f00000000000000000003");

        _alerts.Verify(
            a => a.PhotoReportedAsync(It.IsAny<User>(), It.IsAny<ReportedPhotoKind>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task Report_OwnPhoto_IsRefused()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user));

        var error = await Assert.ThrowsAsync<BadRequestException>(
            () => ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto, owner.Id));

        Assert.Equal(ErrorCodes.SelfPhotoReport, error.Reason);
        AssertNoAlert();
    }

    [Fact]
    public async Task Report_PrivateProfile_IsNotFound()
    {
        var owner = await OwnerAsync(user => WithAvatarPhoto(user), isPublic: false);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => ReportAsync(owner, ReportProfilePhotoRequest.AvatarPhoto));

        Assert.Equal(ErrorCodes.ProfileNotFound, error.Reason);
        AssertNoAlert();
    }

    public static TheoryData<string, bool> PhotosNoLongerShown() => new()
    {
        { ReportProfilePhotoRequest.AvatarPhoto, false },
        { ReportProfilePhotoRequest.BannerPhoto, false },
        { ReportProfilePhotoRequest.AvatarPhoto, true },
        { ReportProfilePhotoRequest.BannerPhoto, true }
    };

    [Theory]
    [MemberData(nameof(PhotosNoLongerShown))]
    public async Task Report_PhotoNoLongerShown_AlertsNobody(string photo, bool keptAside)
    {
        var owner = await OwnerAsync(user => keptAside ? WithBannerPhoto(WithAvatarPhoto(user, isActive: false), shown: false) : user);

        await ReportAsync(owner, photo);

        AssertNoAlert();
        Assert.Empty(_reports.All);
    }
}
