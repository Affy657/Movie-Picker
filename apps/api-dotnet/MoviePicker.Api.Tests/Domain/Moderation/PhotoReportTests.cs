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
}
