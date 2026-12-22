using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Moderation;

public sealed class ModerationRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 9, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData("violent_sexual_hateful", ModerationRule.ViolentSexualHateful, 1)]
    [InlineData("person_without_consent", ModerationRule.PersonWithoutConsent, 2)]
    [InlineData("impersonation", ModerationRule.Impersonation, 3)]
    [InlineData("illegal", ModerationRule.Illegal, 4)]
    [InlineData("spam_or_bot", ModerationRule.SpamOrBot, 5)]
    public void EveryRule_HasACodeAndTheNumberOfThePublishedRules(string code, ModerationRule rule, int number)
    {
        Assert.Equal(rule, ModerationRules.Parse(code));
        Assert.Equal(code, ModerationRules.CodeOf(rule));
        Assert.Equal(number, ModerationRules.NumberOf(rule));
    }

    [Fact]
    public void APhoto_IsJudgedByTheFourPhotoRules_AndAnAccountByAllFive()
    {
        Assert.Equal(["violent_sexual_hateful", "person_without_consent", "impersonation", "illegal"], ModerationRules.PhotoCodes);
        Assert.Equal([.. ModerationRules.PhotoCodes, "spam_or_bot"], ModerationRules.AccountCodes);
    }

    [Fact]
    public void ThePhotoRules_LeaveTheSpamRuleToAccounts()
    {
        Assert.Equal(ModerationRule.Illegal, ModerationRules.ParsePhotoRule("illegal"));
        Assert.Null(ModerationRules.ParsePhotoRule("spam_or_bot"));
        Assert.Null(ModerationRules.ParsePhotoRule(null));
    }

    [Fact]
    public void AnUnknownCode_IsNoRule()
    {
        Assert.Null(ModerationRules.Parse("rude"));
        Assert.Null(ModerationRules.Parse(null));
    }

    [Fact]
    public void TheShownAvatarKey_IsThatOfAnActivePhotoOnly()
    {
        var withPhoto = new User { AvatarPhoto = new AvatarPhoto { Key = "aa", IsActive = true, UpdatedAt = Now } };
        var keptAside = withPhoto with { AvatarPhoto = withPhoto.AvatarPhoto! with { IsActive = false } };

        Assert.Equal("aa", ReportedPhotos.ShownKeyOf(withPhoto, ReportedPhotoKind.Avatar));
        Assert.Null(ReportedPhotos.ShownKeyOf(keptAside, ReportedPhotoKind.Avatar));
        Assert.Null(ReportedPhotos.ShownKeyOf(new User(), ReportedPhotoKind.Avatar));
    }

    [Fact]
    public void TheShownBannerKey_IsThatOfABannerPhotoShownAsTheBanner()
    {
        var shown = new User { BannerPhoto = new BannerPhoto { Key = "bb", UpdatedAt = Now }, Banner = ProfileBanner.FromPhoto(Now) };
        var behindAFilm = shown with { Banner = ProfileBanner.FromFilm(693134, "Dune", "/dune.jpg", Now) };

        Assert.Equal("bb", ReportedPhotos.ShownKeyOf(shown, ReportedPhotoKind.Banner));
        Assert.Null(ReportedPhotos.ShownKeyOf(behindAFilm, ReportedPhotoKind.Banner));
    }

    [Fact]
    public void TheStoredKey_IgnoresWhetherThePhotoIsShown()
    {
        var keptAside = new User { AvatarPhoto = new AvatarPhoto { Key = "aa", IsActive = false, UpdatedAt = Now } };
        var behindAFilm = new User
        {
            BannerPhoto = new BannerPhoto { Key = "bb", UpdatedAt = Now },
            Banner = ProfileBanner.FromFilm(693134, "Dune", "/dune.jpg", Now)
        };

        Assert.Equal("aa", ReportedPhotos.StoredKeyOf(keptAside, ReportedPhotoKind.Avatar));
        Assert.Equal("bb", ReportedPhotos.StoredKeyOf(behindAFilm, ReportedPhotoKind.Banner));
    }

    [Theory]
    [InlineData(ReportedPhotoKind.Avatar, "avatar", "/api/v1/avatars/cc")]
    [InlineData(ReportedPhotoKind.Banner, "banner", "/api/v1/banners/cc")]
    public void AReportedPhoto_HasACodeAndAPublicImagePath(ReportedPhotoKind kind, string code, string path)
    {
        Assert.Equal(code, ReportedPhotos.CodeOf(kind));
        Assert.Equal(kind, ReportedPhotos.Parse(code));
        Assert.Equal(path, ReportedPhotos.ImagePathOf(kind, "cc"));
    }
}
