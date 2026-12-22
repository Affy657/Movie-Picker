namespace MoviePicker.Api.Domain.AvatarFrames;

public static class AvatarFrameRules
{
    public static IReadOnlyList<AvatarFrame> All { get; } = Enum.GetValues<AvatarFrame>();

    public static AvatarFrameProgress ProgressOf(AvatarFrame frame, AvatarFrameMilestones milestones) =>
        frame switch
        {
            AvatarFrame.Flame => new(frame, milestones.BestStreakWeeks, 3),
            AvatarFrame.Patron => new(frame, milestones.IsSupporter ? 1 : 0, 1),
            AvatarFrame.FilmBronze => new(frame, milestones.NightsAttended, 5),
            AvatarFrame.FilmSilver => new(frame, milestones.NightsAttended, 15),
            AvatarFrame.FilmGold => new(frame, milestones.NightsAttended, 30),
            AvatarFrame.Clap => new(frame, milestones.NightsHosted, 5),
            AvatarFrame.Wheel => new(frame, milestones.WinningProposals, 3),
            AvatarFrame.Critic => new(frame, milestones.MoviesRated, 20),
            AvatarFrame.Popcorn => new(frame, milestones.PopcornBest, 5000),
            _ => throw new ArgumentOutOfRangeException(nameof(frame), frame, null)
        };

    public static bool IsUnlocked(AvatarFrame frame, AvatarFrameMilestones milestones) =>
        ProgressOf(frame, milestones).IsUnlocked;
}
