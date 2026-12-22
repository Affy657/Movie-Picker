using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Moderation;

public sealed class PhotoReportTests
{
    private static readonly DateTimeOffset First = new(2026, 12, 20, 9, 0, 0, TimeSpan.Zero);

    private static PhotoReport Open() => new()
    {
        Id = "r1",
        OwnerUserId = "owner",
        Kind = ReportedPhotoKind.Avatar,
        PhotoKey = "aa",
        Reporters = [new PhotoReporter("alice", First), new PhotoReporter("bob", First.AddHours(2))],
        FirstReportedAt = First,
        LastReportedAt = First.AddHours(2),
        ReportCount = 2,
        Status = PhotoReportStatus.Open
    };

    [Fact]
    public void ReportersToTell_AreThoseNoDecisionReachedYet()
    {
        var report = Open() with { NotifiedUserIds = ["alice"] };

        Assert.Equal([new PhotoReporter("bob", First.AddHours(2))], report.ReportersToTell());
    }

    [Fact]
    public void Decided_SetsTheStatusTheRuleAndTheDate_AndCountsEveryReporterAsTold()
    {
        var at = First.AddDays(1);

        var decided = Open().Decided(PhotoReportStatus.Removed, ModerationRule.Impersonation, at);

        Assert.Equal(PhotoReportStatus.Removed, decided.Status);
        Assert.Equal(ModerationRule.Impersonation, decided.Rule);
        Assert.Equal(at, decided.DecidedAt);
        Assert.Equal(["alice", "bob"], decided.NotifiedUserIds);
        Assert.Empty(decided.ReportersToTell());
    }

    [Fact]
    public void FirstReportOf_IsTheDateThisReporterFirstReportedThePhoto()
    {
        Assert.Equal(First.AddHours(2), Open().FirstReportOf("bob"));
        Assert.Equal(First, Open().FirstReportOf("someone else"));
    }

    private static PhotoReportSubmission SubmissionOf(string reporterId, DateTimeOffset at) =>
        new("owner", ReportedPhotoKind.Avatar, "aa", reporterId, at);

    private static PhotoReport FirstReportOfAlice() => Open() with
    {
        Reporters = [new PhotoReporter("alice", First)],
        LastReportedAt = First,
        ReportCount = 1
    };

    [Fact]
    public void WasOpenedBy_TheFirstReport_IsTrue()
    {
        Assert.True(FirstReportOfAlice().WasOpenedBy(SubmissionOf("alice", First)));
    }

    [Fact]
    public void WasOpenedBy_ComparesTheDateAtTheMillisecondTheDatabaseKeeps()
    {
        var stored = FirstReportOfAlice();

        Assert.True(stored.WasOpenedBy(SubmissionOf("alice", First.AddTicks(4_321))));
    }

    [Fact]
    public void WasOpenedBy_TheSameReporterReportingAgain_IsFalse()
    {
        Assert.False(FirstReportOfAlice().WasOpenedBy(SubmissionOf("alice", First.AddHours(1))));
    }

    [Fact]
    public void WasOpenedBy_ASecondReporterOfAnOpenReport_IsFalse()
    {
        Assert.False(Open().WasOpenedBy(SubmissionOf("bob", First.AddHours(2))));
    }

    [Fact]
    public void WasOpenedBy_TheNewReporterWhoReopenedADismissedReport_IsTrue()
    {
        var reopened = Open() with { NotifiedUserIds = ["alice"] };

        Assert.True(reopened.WasOpenedBy(SubmissionOf("bob", First.AddHours(2))));
    }

    [Fact]
    public void WasOpenedBy_AReportStillDecided_IsFalse()
    {
        var dismissed = FirstReportOfAlice().Decided(PhotoReportStatus.Dismissed, null, First.AddDays(1));

        Assert.False(dismissed.WasOpenedBy(SubmissionOf("alice", First)));
    }
}
