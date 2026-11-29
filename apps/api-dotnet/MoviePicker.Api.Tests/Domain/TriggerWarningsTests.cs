using MoviePicker.Api.Domain.TriggerWarnings;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class TriggerWarningsTests
{
    private const int DogDies = 153;
    private const int AnimalDies = 189;
    private const int CatDies = 186;
    private const int SexualAssault = 182;
    private const int FlashingLights = 167;
    private const int Suicide = 187;
    private const int SelfHarm = 199;
    private const int ChildAbuse = 218;
    private const int DomesticViolence = 219;
    private const int Vomit = 201;
    private const int JumpScares = 202;

    private static IReadOnlyList<TriggerWarning> Classify(params TopicVotes[] votes) =>
        TriggerWarningClassifier.Classify(votes);

    [Theory]
    [InlineData(SexualAssault, TriggerWarning.SexualViolence)]
    [InlineData(DogDies, TriggerWarning.AnimalDeath)]
    [InlineData(AnimalDies, TriggerWarning.AnimalDeath)]
    [InlineData(CatDies, TriggerWarning.AnimalDeath)]
    [InlineData(FlashingLights, TriggerWarning.FlashingLights)]
    [InlineData(Suicide, TriggerWarning.Suicide)]
    [InlineData(SelfHarm, TriggerWarning.SelfHarm)]
    [InlineData(ChildAbuse, TriggerWarning.ChildAbuse)]
    [InlineData(DomesticViolence, TriggerWarning.DomesticViolence)]
    [InlineData(Vomit, TriggerWarning.Vomiting)]
    public void ConfirmedTopic_GivesItsWarning(int topicId, TriggerWarning expected)
    {
        Assert.Equal([expected], Classify(new TopicVotes(topicId, 5, 1)));
    }

    [Fact]
    public void ThreeVotesWithMoreYes_IsEnough()
    {
        Assert.Equal([TriggerWarning.Suicide], Classify(new TopicVotes(Suicide, 2, 1)));
    }

    [Fact]
    public void FewerThanThreeVotes_IsIgnored()
    {
        Assert.Empty(Classify(new TopicVotes(Suicide, 2, 0)));
    }

    [Fact]
    public void AsManyNoAsYes_IsIgnored()
    {
        Assert.Empty(Classify(new TopicVotes(Suicide, 4, 4)));
    }

    [Fact]
    public void TopicOutsideTheList_IsIgnored()
    {
        Assert.Empty(Classify(new TopicVotes(JumpScares, 40, 1)));
    }

    [Fact]
    public void SeveralAnimalTopics_GiveOneWarning()
    {
        Assert.Equal(
            [TriggerWarning.AnimalDeath],
            Classify(new TopicVotes(DogDies, 10, 1), new TopicVotes(CatDies, 8, 2)));
    }

    [Fact]
    public void Warnings_FollowTheListOrder()
    {
        Assert.Equal(
            [TriggerWarning.SexualViolence, TriggerWarning.AnimalDeath, TriggerWarning.Vomiting],
            Classify(new TopicVotes(Vomit, 3, 0), new TopicVotes(DogDies, 3, 0), new TopicVotes(SexualAssault, 3, 0)));
    }

    [Fact]
    public void NoVotes_GiveNoWarning()
    {
        Assert.Empty(Classify());
    }
}
