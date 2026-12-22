using System.Net;
using MoviePicker.Api.Application;
using Xunit;

namespace MoviePicker.Api.Tests.Application;

public sealed class ModerationEmailCopyTests
{
    private const string Site = "https://www.movie-picker.fr";
    private const string Contact = "contact@movie-picker.fr";
    private const string ByAPerson = "Cette décision a été prise par une personne, sans outil automatique.";

    [Theory]
    [InlineData(1, "image violente, sexuelle ou haineuse")]
    [InlineData(2, "personne montrée sans son accord, ou donnée personnelle")]
    [InlineData(3, "se fait passer pour quelqu’un d’autre")]
    [InlineData(4, "contenu interdit par la loi")]
    [InlineData(5, "compte de spam ou piloté par un robot")]
    public void EveryRule_HasItsLabel(int rule, string label) =>
        Assert.Equal(label, ServerCopy.ModerationEmail.RuleLabel(rule));

    [Fact]
    public void PhotoRemoved_TellsTheOwnerWhenWhyAndHowToAppeal()
    {
        var text = ServerCopy.ModerationEmail.PhotoRemovedTextBody("avatar", "22 décembre 2026", 3, Contact, Site);

        Assert.Equal(
            string.Join("\n\n",
                "Bonjour,",
                "Votre photo de profil a été retirée le 22 décembre 2026 après le signalement d’un membre. Le reste de votre profil et votre compte ne changent pas.",
                "Motif : se fait passer pour quelqu’un d’autre (règle 3 des règles des photos de Movie Picker).",
                ByAPerson,
                "Choisir une autre photo : https://www.movie-picker.fr/settings/profil",
                "Vous pensez que c’est une erreur ? Écrivez à contact@movie-picker.fr dans les six mois en indiquant votre pseudo : une personne réexaminera la décision et vous répondra.",
                "L’équipe Movie Picker"),
            text);
        Assert.Equal("Votre photo de profil a été retirée de Movie Picker", ServerCopy.ModerationEmail.PhotoRemovedSubjectOf("avatar"));
    }

    [Fact]
    public void BannerRemoved_NamesTheBanner()
    {
        var html = WebUtility.HtmlDecode(ServerCopy.ModerationEmail.PhotoRemovedHtmlBody("banner", "22 décembre 2026", 1, Contact, Site));

        Assert.Equal("Votre bannière a été retirée de Movie Picker", ServerCopy.ModerationEmail.PhotoRemovedSubjectOf("banner"));
        Assert.Contains("Votre bannière a été retirée</h1>", html);
        Assert.Contains("Votre bannière a été retirée le 22 décembre 2026 après le signalement d’un membre.", html);
    }

    [Fact]
    public void Suspended_SaysNothingIsDeletedAndPointsToTheRules()
    {
        var text = ServerCopy.ModerationEmail.SuspendedTextBody("lea", "22 décembre 2026", 5, Contact, Site);

        Assert.Equal(
            string.Join("\n\n",
                "Bonjour,",
                "Votre compte @lea est suspendu depuis le 22 décembre 2026. Vos sessions ont été fermées et la connexion vous est refusée tant que la suspension n’est pas levée.",
                "Motif : compte de spam ou piloté par un robot (règle 5 des règles de Movie Picker).",
                "Rien n’est supprimé : vos soirées, listes et notes restent en place. Pour recevoir une copie de vos données ou supprimer votre compte, écrivez à contact@movie-picker.fr.",
                ByAPerson,
                "Lire les règles des photos : https://www.movie-picker.fr/mentions-legales#regles",
                "Vous pensez que c’est une erreur ? Écrivez à contact@movie-picker.fr dans les six mois en indiquant votre pseudo : une personne réexaminera la décision et vous répondra.",
                "L’équipe Movie Picker"),
            text);
    }

    [Fact]
    public void Reactivated_InvitesToSignInAgain_WithoutAnOutro()
    {
        var text = ServerCopy.ModerationEmail.ReactivatedTextBody("lea", "1er janvier 2027", Site);

        Assert.Equal(
            string.Join("\n\n",
                "Bonjour,",
                "La suspension de votre compte @lea est levée depuis le 1er janvier 2027. Vous pouvez de nouveau vous connecter, et tout est resté à sa place.",
                "Me connecter : https://www.movie-picker.fr/login",
                "L’équipe Movie Picker"),
            text);
    }

    [Fact]
    public void ReportRemoved_ThanksTheReporterWithoutNamingThem()
    {
        var text = ServerCopy.ModerationEmail.ReportRemovedTextBody("banner", "lea", "20 décembre 2026", "22 décembre 2026", 2, Site);

        Assert.Equal(
            string.Join("\n\n",
                "Bonjour,",
                "Vous avez signalé la bannière de @lea le 20 décembre 2026. Elle a été retirée le 22 décembre 2026.",
                "Motif : personne montrée sans son accord, ou donnée personnelle (règle 2 des règles des photos de Movie Picker).",
                "@lea ne sait pas qui l’a signalée.",
                ByAPerson,
                "Voir le profil : https://www.movie-picker.fr/u/lea",
                "Merci d’avoir pris le temps de la signaler.",
                "L’équipe Movie Picker"),
            text);
    }

    [Fact]
    public void ReportKept_SaysThePhotoStaysOnline()
    {
        var text = ServerCopy.ModerationEmail.ReportKeptTextBody("avatar", "lea", "20 décembre 2026", "22 décembre 2026", Contact, Site);

        Assert.Equal(
            string.Join("\n\n",
                "Bonjour,",
                "Vous avez signalé la photo de profil de @lea le 20 décembre 2026. Elle a été examinée le 22 décembre 2026 et reste en ligne : elle ne va contre aucune des règles des photos de Movie Picker.",
                ByAPerson,
                "Lire les règles des photos : https://www.movie-picker.fr/mentions-legales#regles",
                "Vous n’êtes pas d’accord ? Écrivez à contact@movie-picker.fr dans les six mois : une personne réexaminera la décision et vous répondra.",
                "L’équipe Movie Picker"),
            text);
    }

    [Theory]
    [InlineData("2026-12-22T09:00:00Z", "22 décembre 2026")]
    [InlineData("2026-12-31T23:30:00Z", "1er janvier 2027")]
    [InlineData("2026-07-14T21:59:00Z", "14 juillet 2026")]
    public void Dates_AreWrittenInFrenchOnParisTime(string at, string written) =>
        Assert.Equal(written, ServerCopy.ModerationEmail.DateOf(DateTimeOffset.Parse(at, System.Globalization.CultureInfo.InvariantCulture)));
}
