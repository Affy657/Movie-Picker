using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class PhotoReportRepositoryContract
{
    private const string Alice = "65f0c0ffee0000000000c001";
    private const string Bob = "65f0c0ffee0000000000c002";
    private const string Carol = "65f0c0ffee0000000000c003";

    private static readonly DateTimeOffset At = new(2026, 12, 21, 18, 0, 0, 123, TimeSpan.Zero);

    protected abstract IPhotoReportRepository Reports { get; }

    private static string NewOwner() => Guid.NewGuid().ToString("N")[..24];

    private static string NewKey() => Guid.NewGuid().ToString("N");

    private Task<PhotoReport> ReportAsync(
        string owner,
        string key,
        string reporter,
        DateTimeOffset at,
        ReportedPhotoKind kind = ReportedPhotoKind.Avatar) =>
        Reports.RecordAsync(new PhotoReportSubmission(owner, kind, key, reporter, at));

    [Fact]
    public async Task RecordAsync_FirstReport_OpensAReportOnThePhoto()
    {
        var owner = NewOwner();
        var key = NewKey();

        var report = await ReportAsync(owner, key, Alice, At, ReportedPhotoKind.Banner);

        Assert.False(string.IsNullOrEmpty(report.Id));
        Assert.Equal(owner, report.OwnerUserId);
        Assert.Equal(ReportedPhotoKind.Banner, report.Kind);
        Assert.Equal(key, report.PhotoKey);
        Assert.Equal([new PhotoReporter(Alice, At)], report.Reporters);
        Assert.Equal(At, report.FirstReportedAt);
        Assert.Equal(At, report.LastReportedAt);
        Assert.Equal(1, report.ReportCount);
        Assert.Equal(PhotoReportStatus.Open, report.Status);
        Assert.Equivalent(report, await Reports.GetAsync(report.Id), strict: true);
    }

    [Fact]
    public async Task RecordAsync_OnTheSamePhoto_KeepsOneReport_CountingEachReporterOnce()
    {
        var owner = NewOwner();
        var key = NewKey();

        var first = await ReportAsync(owner, key, Alice, At);
        await ReportAsync(owner, key, Bob, At.AddHours(1));
        var again = await ReportAsync(owner, key, Alice, At.AddHours(2));

        Assert.Equal(first.Id, again.Id);
        Assert.Equal([new PhotoReporter(Alice, At), new PhotoReporter(Bob, At.AddHours(1))], again.Reporters);
        Assert.Equal(2, again.ReportCount);
        Assert.Equal(At, again.FirstReportedAt);
        Assert.Equal(At.AddHours(2), again.LastReportedAt);
    }

    [Fact]
    public async Task RecordAsync_ANewReporterOnADismissedPhoto_ReopensIt_ButAFormerReporterDoesNot()
    {
        var report = await ReportAsync(NewOwner(), NewKey(), Alice, At);
        Assert.True(await Reports.SaveDecisionAsync(report.Decided(PhotoReportStatus.Dismissed, null, At.AddHours(1))));

        var repeated = await ReportAsync(report.OwnerUserId, report.PhotoKey, Alice, At.AddHours(2));
        var reopened = await ReportAsync(report.OwnerUserId, report.PhotoKey, Bob, At.AddHours(3));

        Assert.Equal(PhotoReportStatus.Dismissed, repeated.Status);
        Assert.Equal(PhotoReportStatus.Open, reopened.Status);
        Assert.Null(reopened.DecidedAt);
        Assert.Equal([Alice], reopened.NotifiedUserIds);
        Assert.Equal([new PhotoReporter(Bob, At.AddHours(3))], reopened.ReportersToTell());
    }

    [Fact]
    public async Task SaveDecisionAsync_OnlyDecidesAnOpenReportOnce()
    {
        var report = await ReportAsync(NewOwner(), NewKey(), Alice, At);
        var removed = report.Decided(PhotoReportStatus.Removed, ModerationRule.Illegal, At.AddDays(1));

        Assert.True(await Reports.SaveDecisionAsync(removed));
        Assert.False(await Reports.SaveDecisionAsync(report.Decided(PhotoReportStatus.Dismissed, null, At.AddDays(2))));
        Assert.Equivalent(removed, await Reports.GetAsync(report.Id), strict: true);
    }

    [Fact]
    public async Task SaveDecisionAsync_RefusesADecisionTakenOnAReportThatChangedSince()
    {
        var read = await ReportAsync(NewOwner(), NewKey(), Alice, At);
        var reportedMeanwhile = await ReportAsync(read.OwnerUserId, read.PhotoKey, Bob, At.AddMinutes(1));

        Assert.False(await Reports.SaveDecisionAsync(read.Decided(PhotoReportStatus.Dismissed, null, At.AddHours(1))));

        Assert.Equivalent(reportedMeanwhile, await Reports.GetAsync(read.Id), strict: true);
    }

    [Fact]
    public async Task MarkObsoleteAsync_ClosesOnlyTheOpenReports_WithoutTellingAnyone()
    {
        var obsolete = await ReportAsync(NewOwner(), NewKey(), Alice, At);
        var decided = await ReportAsync(NewOwner(), NewKey(), Alice, At);
        var removed = decided.Decided(PhotoReportStatus.Removed, ModerationRule.Illegal, At.AddHours(1));
        await Reports.SaveDecisionAsync(removed);

        await Reports.MarkObsoleteAsync([obsolete.Id, decided.Id, "not-an-id"], At.AddHours(2));

        var closed = await Reports.GetAsync(obsolete.Id);
        Assert.Equal((PhotoReportStatus.Obsolete, At.AddHours(2)), (closed!.Status, closed.DecidedAt!.Value));
        Assert.Empty(closed.NotifiedUserIds);
        Assert.Equivalent(removed, await Reports.GetAsync(decided.Id), strict: true);
        Assert.DoesNotContain(obsolete.Id, (await Reports.ListOpenAsync(null, 1000)).Select(report => report.Id));
    }

    [Fact]
    public async Task ListOpenAsync_ListsOpenReportsByLastReportNewestFirst_PageAfterPage()
    {
        var start = At.AddYears(5);
        var oldest = await ReportAsync(NewOwner(), NewKey(), Alice, start);
        var dismissed = await ReportAsync(NewOwner(), NewKey(), Alice, start.AddMinutes(1));
        var middle = await ReportAsync(NewOwner(), NewKey(), Alice, start.AddMinutes(2));
        var newest = await ReportAsync(NewOwner(), NewKey(), Alice, start.AddMinutes(3));
        await Reports.SaveDecisionAsync(dismissed.Decided(PhotoReportStatus.Dismissed, null, start.AddMinutes(4)));

        var firstPage = await Reports.ListOpenAsync(null, 2);
        var secondPage = await Reports.ListOpenAsync(new PhotoReportCursor(firstPage[^1].LastReportedAt, firstPage[^1].Id), 2);

        Assert.Equal([newest.Id, middle.Id], firstPage.Select(report => report.Id));
        Assert.Equal(oldest.Id, secondPage[0].Id);
    }

    [Fact]
    public async Task GetAsync_UnknownOrMalformedId_IsNull()
    {
        Assert.Null(await Reports.GetAsync("65f0c0ffee00000000000000"));
        Assert.Null(await Reports.GetAsync("not-an-id"));
    }

    [Fact]
    public async Task DeleteForAccountAsync_DropsTheReportsOnItsPhotos_AndForgetsItAsAReporter()
    {
        var owner = NewOwner();
        var onItsPhoto = await ReportAsync(owner, NewKey(), Alice, At);
        var reportedWithOthers = await ReportAsync(NewOwner(), NewKey(), Carol, At);
        await ReportAsync(reportedWithOthers.OwnerUserId, reportedWithOthers.PhotoKey, Bob, At.AddMinutes(1));
        var reportedAlone = await ReportAsync(NewOwner(), NewKey(), Carol, At);

        await Reports.DeleteForAccountAsync(owner);
        await Reports.DeleteForAccountAsync(Carol);

        Assert.Null(await Reports.GetAsync(onItsPhoto.Id));
        Assert.Null(await Reports.GetAsync(reportedAlone.Id));
        var kept = await Reports.GetAsync(reportedWithOthers.Id);
        Assert.Equal([Bob], kept!.Reporters.Select(reporter => reporter.UserId));
    }
}
