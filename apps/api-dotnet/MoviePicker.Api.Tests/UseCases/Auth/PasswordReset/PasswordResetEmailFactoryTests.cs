using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.PasswordReset;

public class PasswordResetEmailFactoryTests
{
    private static readonly Uri ResetUrl = new("https://www.movie-picker.fr/reset?token=abc");
    private static readonly User Lea = new() { Id = "lea", Email = "u@x.fr", Handle = "lea" };
    private static readonly LinkedIdentity Google = new() { Provider = "google", Subject = "g" };
    private static readonly LinkedIdentity GitHub = new() { Provider = "github", Subject = "h" };
    private static readonly Passkey Phone = new() { Id = "phone" };

    private static EmailMessage Build(Uri url, string? locale, User? user = null, bool keepsPasskeys = false) =>
        PasswordResetEmailFactory.Build(user ?? Lea, keepsPasskeys, url, locale);

    public static TheoryData<LinkedIdentity[], Passkey[], string, string, string> RemovedSignIns() => new()
    {
        { [Google], [], "fr", "Par sécurité, la connexion avec Google sera retirée.", "passkeys" },
        { [Google, GitHub], [], "fr", "Par sécurité, la connexion avec Google ou GitHub sera retirée.", "passkeys" },
        { [], [Phone], "fr", "Par sécurité, vos passkeys seront retirées.", "Google" },
        { [GitHub], [Phone], "fr", "Par sécurité, la connexion avec GitHub et vos passkeys seront retirées.", "Google" },
        { [Google], [Phone], "en", "For your security, signing in with Google and your passkeys will be removed.", "GitHub" },
        { [Google], [], "en", "For your security, signing in with Google will be removed.", "passkeys" },
        { [], [Phone], "en", "For your security, your passkeys will be removed.", "Google" }
    };

    [Theory]
    [MemberData(nameof(RemovedSignIns))]
    public void Build_WarnsAboutTheSignInsTheResetRemoves(
        LinkedIdentity[] identities, Passkey[] passkeys, string locale, string warning, string unsaid)
    {
        var message = Build(ResetUrl, locale, Lea with { Identities = identities, Passkeys = passkeys });

        Assert.Contains(warning, message.TextBody);
        Assert.DoesNotContain(unsaid, message.TextBody);
    }

    [Theory]
    [InlineData("fr", "retiré")]
    [InlineData("en", "removed")]
    public void Build_WithNothingToRemove_SaysNothingAboutIt(string locale, string removed)
    {
        Assert.DoesNotContain(removed, Build(ResetUrl, locale).TextBody);
        Assert.DoesNotContain(removed, Build(ResetUrl, locale, Lea with { Passkeys = [Phone] }, keepsPasskeys: true).TextBody);
    }

    [Fact]
    public void Build_French_HasFrenchSubjectAndContainsResetUrl()
    {
        var msg = Build(ResetUrl, "fr");
        Assert.Contains("Choisissez", msg.Subject);
        Assert.Contains(ResetUrl.AbsoluteUri, msg.HtmlBody);
        Assert.Contains(ResetUrl.AbsoluteUri, msg.TextBody);
        Assert.Contains("30", msg.HtmlBody);
        Assert.Equal("password-reset", msg.Tag);
        Assert.Equal("u@x.fr", msg.ToEmail);
    }

    [Fact]
    public void Build_English_HasEnglishSubject()
    {
        var msg = Build(ResetUrl, "en");
        Assert.Contains("Choose", msg.Subject);
        Assert.Contains(ResetUrl.AbsoluteUri, msg.HtmlBody);
        Assert.Contains(ResetUrl.AbsoluteUri, msg.TextBody);
        Assert.Contains("30", msg.HtmlBody);
        Assert.Equal("password-reset", msg.Tag);
    }

    [Fact]
    public void Build_UnknownLocale_FallsBackToFrench()
    {
        var msg = Build(ResetUrl, "es");
        Assert.Contains("Choisissez", msg.Subject);
    }

    [Fact]
    public void Build_NullOrEmptyLocale_FallsBackToFrench()
    {
        var msg1 = Build(ResetUrl, locale: "");
        var msg2 = Build(ResetUrl, locale: null);
        Assert.Contains("Choisissez", msg1.Subject);
        Assert.Contains("Choisissez", msg2.Subject);
    }

    [Theory]
    [InlineData("fr")]
    [InlineData("en")]
    public void Build_NamesTheAccount(string locale)
    {
        Assert.Contains("@lea", Build(ResetUrl, locale).TextBody);
    }

    [Theory]
    [InlineData("fr")]
    [InlineData("en")]
    public void Build_TextBodyStaysPlainText(string locale)
    {
        var text = Build(ResetUrl, locale).TextBody;

        Assert.DoesNotContain("<", text);
        Assert.Contains(ResetUrl.AbsoluteUri, text);
    }

    [Fact]
    public void Build_UrlWithAnAmpersand_IsEncodedInTheHtmlAttribute()
    {
        var html = Build(new Uri("https://www.movie-picker.fr/reset?token=abc&lang=fr"), "fr").HtmlBody;

        Assert.Contains("href=\"https://www.movie-picker.fr/reset?token=abc&amp;lang=fr\"", html);
    }

    [Fact]
    public void Build_HtmlAndTextBodyEscapeUrl_NoBrokenLink()
    {
        var msg = Build(ResetUrl, "fr");
        Assert.Contains("https://www.movie-picker.fr/reset?token=abc", msg.HtmlBody);
        Assert.Contains("https://www.movie-picker.fr/reset?token=abc", msg.TextBody);
    }
}
