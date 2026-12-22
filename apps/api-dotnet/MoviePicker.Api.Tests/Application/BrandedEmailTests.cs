using System.Net;
using System.Text.RegularExpressions;
using MoviePicker.Api.Application;
using Xunit;

namespace MoviePicker.Api.Tests.Application;

public sealed partial class BrandedEmailTests
{
    private const string Site = "https://www.movie-picker.fr";

    private static readonly BrandedEmail Bare = new("fr", "Un sujet", "Un aperçu.", ["Un paragraphe."], Site);

    private static readonly BrandedEmail Complete = Bare with
    {
        Facts = [new EmailFact("Appareil", "Safari sur iOS"), new EmailFact("Date", "22 décembre 2026 à 02:15")],
        AfterFacts = ["Après les faits."],
        Button = new EmailLink("Ouvrir", Site + "/login?a=1&b=2"),
        CopyLinkPrompt = "Copiez ce lien :",
        Outro = ["Une note."],
        OutroLink = new EmailLink("Voir mes appareils", Site + "/settings/securite")
    };

    [Fact]
    public void Text_ReadsInTheSameOrderAsTheHtml()
    {
        Assert.Equal(
            string.Join("\n\n",
                "Un paragraphe.",
                "Appareil : Safari sur iOS\nDate : 22 décembre 2026 à 02:15",
                "Après les faits.",
                "Ouvrir : https://www.movie-picker.fr/login?a=1&b=2",
                "Une note.",
                "Voir mes appareils : https://www.movie-picker.fr/settings/securite",
                "Movie Picker\nhttps://www.movie-picker.fr"),
            BrandedEmailText.Render(Complete));
    }

    [Fact]
    public void Text_InEnglish_KeepsTheColonAgainstTheWord()
    {
        Assert.Contains("Device: Safari", BrandedEmailText.Render(Bare with { Lang = "en", Facts = [new EmailFact("Device", "Safari")] }));
    }

    [Fact]
    public void Html_ShowsTheWhiteInkedLogoOfEachColorScheme()
    {
        var html = BrandedEmailHtml.Render(Bare);

        Assert.Contains("<img class=\"logo-light\" src=\"https://www.movie-picker.fr/icons/clap-192x192.png\"", html);
        Assert.Contains("<img class=\"logo-dark\" src=\"https://www.movie-picker.fr/icons/clap-dark-192x192.png\"", html);
        Assert.Contains("@media (prefers-color-scheme: dark)", html);
        Assert.Contains("<meta name=\"color-scheme\" content=\"light dark\">", html);
    }

    [Fact]
    public void Html_EveryClassTheDarkSchemePaints_IsUsed()
    {
        var html = BrandedEmailHtml.Render(Complete);
        var painted = PaintedClass().Matches(html).Select(match => match.Groups[1].Value);
        var used = ClassAttribute().Matches(html).SelectMany(match => match.Groups[1].Value.Split(' ')).ToHashSet();

        Assert.Equal(used.Order(), painted.Order());
    }

    [Fact]
    public void Html_PutsThePreviewBeforeAnyVisibleText()
    {
        var html = WebUtility.HtmlDecode(BrandedEmailHtml.Render(Bare));

        Assert.InRange(html.IndexOf("Un aperçu.", StringComparison.Ordinal), 0, html.IndexOf("picker</span>", StringComparison.Ordinal));
    }

    [Fact]
    public void Html_WithoutAButton_LeavesNoEmptyLink()
    {
        var html = BrandedEmailHtml.Render(Bare);

        Assert.Equal("https://www.movie-picker.fr", Assert.Single(LinkTarget().Matches(html)).Groups[1].Value);
    }

    [Fact]
    public void Html_RepeatsTheAddressOnlyWhenAsked()
    {
        Assert.Contains(">https://www.movie-picker.fr/login?a=1&amp;b=2</a>", BrandedEmailHtml.Render(Complete));
        Assert.DoesNotContain(">https://www.movie-picker.fr/login", BrandedEmailHtml.Render(Complete with { CopyLinkPrompt = null }));
    }

    [Fact]
    public void Html_MakesAContactAddressClickable()
    {
        var html = BrandedEmailHtml.Render(Bare with { Outro = ["Écrivez à contact@movie-picker.fr."] });

        Assert.Contains("href=\"mailto:contact@movie-picker.fr\"", html);
        Assert.Contains(">contact@movie-picker.fr</a>.", html);
    }

    [Fact]
    public void Html_LeavesAHandleAndAMaskedAddressAsText()
    {
        Assert.DoesNotContain("mailto:", BrandedEmailHtml.Render(Bare with { Outro = ["Votre compte @lea utilise l•••@exemple.fr."] }));
    }

    [Fact]
    public void Html_KeepsPunctuationAndHyphenOnTheLineOfTheirWord()
    {
        var html = BrandedEmailHtml.Render(Bare with { Outro = ["Rien reçu ? Ignorez cet e-mail."] });

        Assert.Contains("&nbsp;? Ignorez", html);
        Assert.Contains("nowrap;\">e-mail</span>", html);
    }

    [Fact]
    public void Html_EscapesWhatItIsGiven()
    {
        var html = BrandedEmailHtml.Render(Bare with { Lead = ["<b>1</b>"], Facts = [new EmailFact("Passkey", "<i>2</i>")] });

        Assert.DoesNotContain("<b>", html);
        Assert.DoesNotContain("<i>", html);
        Assert.Contains("&lt;i&gt;2&lt;/i&gt;", html);
    }

    [Fact]
    public void To_CarriesBothBodies()
    {
        var message = Bare.To("lea@example.test", "tag");

        Assert.Equal(("lea@example.test", "Un sujet", "tag"), (message.ToEmail, message.Subject, message.Tag));
        Assert.Contains("Un paragraphe.", message.HtmlBody);
        Assert.Contains("Un paragraphe.", message.TextBody);
    }

    [GeneratedRegex(@"^\.([a-z-]+) \{", RegexOptions.Multiline)]
    private static partial Regex PaintedClass();

    [GeneratedRegex("class=\"([^\"]+)\"")]
    private static partial Regex ClassAttribute();

    [GeneratedRegex("href=\"([^\"]*)\"")]
    private static partial Regex LinkTarget();
}
