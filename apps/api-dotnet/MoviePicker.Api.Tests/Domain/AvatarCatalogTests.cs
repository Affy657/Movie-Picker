using System.Text.RegularExpressions;
using MoviePicker.Api.Domain;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed partial class AvatarCatalogTests
{
    [Fact]
    public void Characters_AreNinetySixDistinctPortraits()
    {
        Assert.Equal(96, AvatarCatalog.Characters.Count);
        Assert.Equal(AvatarCatalog.Characters.Count, AvatarCatalog.Characters.Distinct().Count());
    }

    [Fact]
    public void Characters_AreLowerCaseWordsJoinedByHyphens()
    {
        Assert.All(AvatarCatalog.Characters, id => Assert.Matches(KebabCase(), id));
    }

    [Fact]
    public void Characters_NeverReuseARobotOrEmojiName()
    {
        Assert.Empty(AvatarCatalog.Characters.Intersect(AvatarCatalog.LegacyGenerated));
    }

    [Theory]
    [InlineData("sheriff")]
    [InlineData("femme-fatale")]
    [InlineData("penguin")]
    [InlineData("bolt")]
    [InlineData("luxe")]
    public void IsSelectable_AcceptsACharacterOrARobotOrEmojiChosenBefore(string avatarId)
    {
        Assert.True(AvatarCatalog.IsSelectable(avatarId));
    }

    [Theory]
    [InlineData("")]
    [InlineData("Sheriff")]
    [InlineData("darth-vader")]
    [InlineData("photo:0123456789abcdef0123456789abcdef")]
    public void IsSelectable_RefusesAnyOtherValue(string avatarId)
    {
        Assert.False(AvatarCatalog.IsSelectable(avatarId));
    }

    [Fact]
    public void Selectable_ListsTheCharactersThenTheRobotsAndEmojis()
    {
        Assert.Equal(AvatarCatalog.Characters.Concat(AvatarCatalog.LegacyGenerated), AvatarCatalog.Selectable);
    }

    [GeneratedRegex("^[a-z]+(-[a-z]+)*$")]
    private static partial Regex KebabCase();
}
