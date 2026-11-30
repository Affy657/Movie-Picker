namespace MoviePicker.Api.Domain.TriggerWarnings;

public static class TriggerWarningClassifier
{
    private const int MinimumVotes = 3;

    private static readonly Dictionary<int, TriggerWarning> WarningByTopic = new()
    {
        [182] = TriggerWarning.SexualViolence,
        [153] = TriggerWarning.AnimalDeath,
        [183] = TriggerWarning.AnimalDeath,
        [186] = TriggerWarning.AnimalDeath,
        [189] = TriggerWarning.AnimalDeath,
        [285] = TriggerWarning.AnimalDeath,
        [167] = TriggerWarning.FlashingLights,
        [187] = TriggerWarning.Suicide,
        [199] = TriggerWarning.SelfHarm,
        [218] = TriggerWarning.ChildAbuse,
        [219] = TriggerWarning.DomesticViolence,
        [201] = TriggerWarning.Vomiting,
    };

    public static IReadOnlyList<TriggerWarning> Classify(IEnumerable<TopicVotes> votes)
    {
        var confirmed = votes
            .Where(IsConfirmed)
            .Select(vote => WarningByTopic.TryGetValue(vote.TopicId, out var warning) ? warning : (TriggerWarning?)null)
            .OfType<TriggerWarning>()
            .ToHashSet();
        return Enum.GetValues<TriggerWarning>().Where(confirmed.Contains).ToList();
    }

    private static bool IsConfirmed(TopicVotes vote) =>
        vote.Yes > vote.No && vote.Yes + vote.No >= MinimumVotes;
}
