namespace MoviePicker.Api.Domain.AvatarFrames;

public sealed record AvatarFrameMilestones(
    int BestStreakWeeks,
    int NightsAttended,
    int NightsHosted,
    int WinningProposals,
    int MoviesRated,
    int PopcornBest,
    bool IsSupporter);

public readonly record struct AvatarFrameProgress(AvatarFrame Frame, int Current, int Target)
{
    public bool IsUnlocked => Current >= Target;
}
