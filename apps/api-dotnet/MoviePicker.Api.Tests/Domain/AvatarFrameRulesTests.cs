using MoviePicker.Api.Domain.AvatarFrames;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class AvatarFrameRulesTests
{
    private static readonly AvatarFrameMilestones NoMilestone = new(
        BestStreakWeeks: 0,
        NightsAttended: 0,
        NightsHosted: 0,
        WinningProposals: 0,
        MoviesRated: 0,
        PopcornBest: 0,
        IsSupporter: false);

    public static TheoryData<AvatarFrame, int> Targets => new()
    {
        { AvatarFrame.Flame, 3 },
        { AvatarFrame.Patron, 1 },
        { AvatarFrame.FilmBronze, 5 },
        { AvatarFrame.FilmSilver, 15 },
        { AvatarFrame.FilmGold, 30 },
        { AvatarFrame.Clap, 5 },
        { AvatarFrame.Wheel, 3 },
        { AvatarFrame.Critic, 20 },
        { AvatarFrame.Popcorn, 5000 },
    };

    [Theory]
    [MemberData(nameof(Targets))]
    public void EveryFrame_StartsLockedWithItsTarget(AvatarFrame frame, int target)
    {
        var progress = AvatarFrameRules.ProgressOf(frame, NoMilestone);

        Assert.Equal(new AvatarFrameProgress(frame, 0, target), progress);
        Assert.False(progress.IsUnlocked);
    }

    [Fact]
    public void TheRulesCoverEveryFrameInDisplayOrder()
    {
        Assert.Equal(Enum.GetValues<AvatarFrame>(), AvatarFrameRules.All);
    }

    [Theory]
    [InlineData(2, false)]
    [InlineData(3, true)]
    [InlineData(9, true)]
    public void Flame_UnlocksWithAThreeWeekBestStreak(int bestStreakWeeks, bool unlocked)
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Flame, NoMilestone with { BestStreakWeeks = bestStreakWeeks });

        Assert.Equal(bestStreakWeeks, progress.Current);
        Assert.Equal(unlocked, progress.IsUnlocked);
    }

    [Fact]
    public void Patron_UnlocksForASupporter()
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Patron, NoMilestone with { IsSupporter = true });

        Assert.Equal(new AvatarFrameProgress(AvatarFrame.Patron, 1, 1), progress);
        Assert.True(progress.IsUnlocked);
    }

    [Theory]
    [InlineData(4, false, false, false)]
    [InlineData(5, true, false, false)]
    [InlineData(15, true, true, false)]
    [InlineData(30, true, true, true)]
    public void FilmFrames_FollowTheNightsAttended(int nights, bool bronze, bool silver, bool gold)
    {
        var milestones = NoMilestone with { NightsAttended = nights };

        Assert.Equal(bronze, AvatarFrameRules.ProgressOf(AvatarFrame.FilmBronze, milestones).IsUnlocked);
        Assert.Equal(silver, AvatarFrameRules.ProgressOf(AvatarFrame.FilmSilver, milestones).IsUnlocked);
        Assert.Equal(gold, AvatarFrameRules.ProgressOf(AvatarFrame.FilmGold, milestones).IsUnlocked);
    }

    [Fact]
    public void Clap_CountsTheNightsHosted()
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Clap, NoMilestone with { NightsHosted = 5, NightsAttended = 1 });

        Assert.Equal(5, progress.Current);
        Assert.True(progress.IsUnlocked);
    }

    [Fact]
    public void Wheel_CountsTheWinningProposals()
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Wheel, NoMilestone with { WinningProposals = 2 });

        Assert.Equal(2, progress.Current);
        Assert.False(progress.IsUnlocked);
    }

    [Fact]
    public void Critic_CountsTheMoviesRated()
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Critic, NoMilestone with { MoviesRated = 20 });

        Assert.True(progress.IsUnlocked);
    }

    [Theory]
    [InlineData(4999, false)]
    [InlineData(5000, true)]
    public void Popcorn_UnlocksAtTheFinalStageScore(int best, bool unlocked)
    {
        var progress = AvatarFrameRules.ProgressOf(AvatarFrame.Popcorn, NoMilestone with { PopcornBest = best });

        Assert.Equal(unlocked, progress.IsUnlocked);
    }

    [Fact]
    public void IsUnlocked_ReadsTheMilestonesOfTheFrame()
    {
        Assert.True(AvatarFrameRules.IsUnlocked(AvatarFrame.Critic, NoMilestone with { MoviesRated = 25 }));
        Assert.False(AvatarFrameRules.IsUnlocked(AvatarFrame.Clap, NoMilestone with { MoviesRated = 25 }));
    }
}
