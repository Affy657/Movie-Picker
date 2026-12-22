using System.Globalization;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application;

public sealed record PushText(string Title, string Body)
{
    public PushMessage ToMessage(string tag, string url, TimeSpan? timeToLive = null) =>
        new(Title, Body, tag, url, timeToLive);
}

public static class ServerCopy
{
    public static class Push
    {
        public const string WinnerPickedByHostTitle = "Film choisi par l’hôte";
        public const string WinnerDrawnTitle = "Film tiré au sort";
        public const string Tonight = "Ce soir";

        public static PushText MovieAdded(string movieTitle, string eventTitle) =>
            new(eventTitle, $"{movieTitle} a été ajouté à la soirée.");

        public static PushText EventCancelled(string eventTitle) =>
            new("Soirée annulée", $"{eventTitle} a été annulée.");

        public static PushText HostRoleReceived(string eventTitle) =>
            new("Vous êtes l’hôte", $"L’hôte de « {eventTitle} » a supprimé son compte : vous organisez désormais la soirée.");

        public static PushText EventRescheduled(string eventTitle) =>
            new(eventTitle, "La soirée a une nouvelle date.");

        public static PushText NewFollower(string followerName) =>
            new("Nouvel abonné", $"{followerName} vous suit.");

        public static PushText EventInvitation(string? inviterName, string eventTitle) =>
            new("Invitation", $"{inviterName} vous invite à rejoindre {eventTitle}.");

        public static PushText ListInvitation(string? ownerName, string listName) =>
            new("Invitation", $"{ownerName} vous invite à rejoindre la liste « {listName} ».");

        public static PushText GroupInvitation(string? ownerName, string groupName) =>
            new("Invitation", $"{ownerName} vous invite à rejoindre le groupe « {groupName} ».");

        public static PushText GroupNight(string? hostName, string nightTitle, string groupName) =>
            new(groupName, $"{hostName} vous attend à « {nightTitle} ». Proposez vos films.");

        public static PushText GroupPoll(string? authorName, string groupName, int slotCount) =>
            new(groupName, $"{authorName} propose {slotCount} créneaux : indiquez ceux qui vous vont.");

        public static PushText ParticipantJoined(string pseudo, string eventTitle) =>
            new(eventTitle, $"{pseudo} a rejoint la soirée.");

        public static PushText ReminderOneDayBefore(string eventTitle) =>
            new(eventTitle, "La soirée a lieu demain.");

        public static PushText ReminderOneHourBefore(string eventTitle) =>
            new(eventTitle, "La soirée commence dans une heure.");

        public static PushText ReminderWithoutMovie(string eventTitle) =>
            new(eventTitle, "Plus qu’une heure, et aucun film n’est encore choisi.");

        public static PushText EventPending(string eventTitle) =>
            new(eventTitle, "La soirée s’est terminée sans film choisi.");

        public static PushText RemovedFromEvent(string eventTitle) =>
            new("Participation retirée", $"L'hôte a retiré votre participation à {eventTitle}.");

        public static PushText RatingReminder(string movieTitle, string eventTitle) =>
            new($"Votre note pour {movieTitle}", $"Vu pendant {eventTitle}.");

        public static PushText StreamingArrival(string movieTitle, string platforms, string? groupName) =>
            new(
                $"{movieTitle} arrive sur {platforms}",
                groupName is null ? "Dans votre liste À voir." : $"Dans la liste « {groupName} ».");

        internal static string Platforms(IReadOnlyList<string> names) =>
            names.Count <= 1
                ? string.Concat(names)
                : $"{string.Join(", ", names.Take(names.Count - 1))} et {names[^1]}";

        public static PushText YearReviewReady(int year) =>
            new($"Votre bilan {year} est prêt", "Vos films, vos notes et vos partenaires de ciné de l'année.");

        public static string WinnerProgramme(string winnerTitle, string eventTitle) =>
            $"« {winnerTitle} » pour « {eventTitle} »";

        public static string WinnerProgrammeOn(string day, string programme) => $"{day} : {programme}";
    }

    public static class Calendar
    {
        public static string Description(string url) =>
            $"Soirée ciné sur Movie Picker. Rejoignez-la ici\u00A0: {url}";
    }

    public static class SharePreviews
    {
        public const string SiteDescription =
            "Choisissez votre prochain film ensemble : chacun propose, tout le monde vote, la roue tranche.";

        public const string OpenOnSite = "Ouvrir sur Movie Picker";

        public const string JoinAndVote = "Rejoignez la soirée et votez pour votre film.";

        public const string PrivateInvitationTitle = "Invitation à une soirée ciné";

        public const string PrivateInvitationDescription =
            "Vous avez reçu une invitation pour une soirée ciné sur Movie Picker. Ouvrez le lien pour la rejoindre.";

        public const string RecapWithoutWinner =
            "Le film n'est pas encore choisi. Soirée ciné organisée sur Movie Picker.";

        public const string MovieWithoutOverview =
            "Découvrez ce film sur Movie Picker et proposez-le à votre prochaine soirée ciné entre amis.";

        public const string ShowWithoutOverview =
            "Découvrez cette série sur Movie Picker et proposez-la à votre prochaine soirée entre amis.";

        public static string OnDay(string day) => $" le {day}";

        public static string AtHour(string hour) => $" à {hour}";

        public static string Invitation(string when, string? theme) =>
            string.IsNullOrEmpty(theme)
                ? $"Soirée ciné{when}. {JoinAndVote}"
                : $"Soirée ciné{when}. Thème : {theme}. {JoinAndVote}";

        public static string Gathering(string when, string? theme)
        {
            var invitation = string.IsNullOrEmpty(theme) ? JoinAndVote : $"Thème : {theme}. {JoinAndVote}";
            return string.IsNullOrEmpty(when) ? invitation : $"Rendez-vous{when}. {invitation}";
        }

        public static string InvitedTo(string host, string eventTitle) => $"{host} vous invite à « {eventTitle} »";

        public static string InvitedToANight(string host) => $"{host} vous invite à une soirée ciné";

        public static string Programme(string film, string when) => $"Au programme : {film}{when}.";

        public static string PosterOf(string title) => $"Affiche de {title}";

        public static string ImageOf(string title) => $"Image de {title}";

        public static string RecapTitle(string eventTitle) => $"{eventTitle}, le récap";

        public static string RecapUpcoming(string film, string day, string participants) =>
            $"Au programme : {film} le {day}, avec {participants}.";

        public static string RecapWatched(string film, string day, string participants) =>
            $"On a vu {film} le {day}, avec {participants}.";

        public static string RecapRated(string film, string average, string raters, string day) =>
            $"On a vu {film}, noté {average}/5 par {raters}, le {day}.";

        public static string YearReviewTitle(string groupName, int year) => $"{groupName}, le bilan {year}";

        public static string YearReviewEmpty(int year) => $"Le bilan ciné {year} du groupe sur Movie Picker.";

        public static string YearReviewSeen(int nightCount, int filmCount, int year)
        {
            var nights = nightCount == 1 ? "1 soirée" : $"{nightCount} soirées";
            var films = filmCount == 1 ? "1 film vu" : $"{filmCount} films vus";
            return $"{nights} et {films} ensemble en {year}.";
        }

        public static string YearReviewBest(string title) => $" Meilleure note : {title}.";

        public static string Participants(int count) => count == 1 ? "1 participant" : $"{count} participants";

        public static string ProfileTitle(string name, string handle) => $"{name} (@{handle})";

        public static string ProfileDescription(string name, string handle) =>
            $"Profil {Of(name)} (@{handle}) sur Movie Picker : statistiques de soirées ciné, films proposés et abonnements.";

        public static string BannerOf(string name) => $"Bannière du profil {Of(name)}";

        private static string Of(string name) =>
            name.Length > 0 && "aeiouyàâäéèêëîïôöùûüÿæœ".Contains(char.ToLowerInvariant(name[0]), StringComparison.Ordinal)
                ? $"d’{name}"
                : $"de {name}";
    }

    public static class DeletedAccount
    {
        public const string Pseudo = "Compte supprimé";
    }

    public static class IdeaIssue
    {
        public const string BugPrefix = "Bug";
        public const string ImprovementPrefix = "Amélioration";
        public const string IdeaPrefix = "Idée";

        public static string Title(string prefix, string title) => $"[{prefix}] {title}";

        public static string Reference(string reference) => $"Référence : {reference}";

        public static string Page(string page) => $"Page : {page}";

        public static string Version(string version) => $"Version : {version}";
    }

    public static class PasswordResetEmail
    {
        public const string Subject = "Réinitialisez votre mot de passe Movie Picker";

        private static readonly AccountEmail Copy = new(
            AccountEmailVoice.InFrench,
            Subject,
            Heading: "Réinitialisez votre mot de passe",
            HtmlLead: "Vous avez demandé à réinitialiser votre mot de passe Movie Picker. Cliquez sur le bouton ci-dessous, le lien reste valable 30 minutes.",
            TextLead: "Vous avez demandé à réinitialiser votre mot de passe Movie Picker.",
            TextLinkPrompt: "Cliquez sur le lien ci-dessous (valide 30 minutes) :",
            ButtonLabel: "Définir un nouveau mot de passe",
            Outro: "Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe restera inchangé.");

        public static string HtmlBody(string url, string siteUrl) => Copy.HtmlBody(url, siteUrl);

        public static string TextBody(string url) => Copy.TextBody(url);
    }

    public static class EmailVerificationEmail
    {
        public const string Subject = "Confirmez votre adresse e-mail Movie Picker";

        private static readonly AccountEmail Copy = new(
            AccountEmailVoice.InFrench,
            Subject,
            Heading: "Confirmez votre adresse e-mail",
            HtmlLead: "Votre compte Movie Picker est prêt. Confirmez que cette adresse est bien la vôtre en cliquant sur le bouton ci-dessous, le lien reste valable 48 heures.",
            TextLead: "Votre compte Movie Picker est prêt.",
            TextLinkPrompt: "Confirmez que cette adresse est bien la vôtre en ouvrant le lien ci-dessous (valide 48 heures) :",
            ButtonLabel: "Confirmer mon adresse",
            Outro: "Si vous n’avez pas créé ce compte, quelqu’un a saisi votre adresse par erreur : ignorez cet e-mail, ou reprenez le compte avec « Mot de passe oublié » sur la page de connexion.");

        public static string HtmlBody(string url, string siteUrl) => Copy.HtmlBody(url, siteUrl);

        public static string TextBody(string url) => Copy.TextBody(url);
    }

    public static class PhotoReportEmail
    {
        public const string AvatarPhoto = "Photo de profil";
        public const string BannerPhoto = "Bannière";

        private const string Intro = "Un membre l’a signalée depuis le profil public. Elle reste affichée tant qu’elle n’est pas retirée.";

        public static string Subject(string photo, string handle) => $"[modération] {photo} signalée : @{handle}";

        public static string HtmlBody(
            string photo,
            string handle,
            string profileUrl,
            string imageUrl,
            string reporterId,
            string consoleUrl,
            string siteUrl) => BrandedEmailHtml.Render(new BrandedEmail(
            Lang: "fr",
            Title: Subject(photo, handle),
            Heading: Heading(photo, handle),
            Intro: [Intro, ImageLine(imageUrl)],
            ButtonLabel: "Voir le profil",
            ButtonUrl: profileUrl,
            FallbackIntro: "Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :",
            Outro: [ReporterLine(reporterId), ConsoleLine(consoleUrl)],
            Signature: "Movie Picker",
            SiteUrl: siteUrl));

        public static string TextBody(
            string photo,
            string handle,
            string profileUrl,
            string imageUrl,
            string reporterId,
            string consoleUrl) => $"""
            {Heading(photo, handle)}

            {Intro}

            Profil : {profileUrl}
            {ImageLine(imageUrl)}

            {ReporterLine(reporterId)}

            {ConsoleLine(consoleUrl)}
            """;

        private static string Heading(string photo, string handle) => $"{photo} de @{handle} signalée";

        private static string ImageLine(string imageUrl) => $"Image signalée : {imageUrl}";

        private static string ReporterLine(string reporterId) =>
            $"Signalement envoyé par le compte {reporterId}, seule donnée transmise sur son auteur.";

        private static string ConsoleLine(string consoleUrl) =>
            $"Pour la retirer ou la laisser en ligne, ouvrez la console d’administration : {consoleUrl} (procédure dans docs/runbook-photo-moderation.md).";
    }

    public static class ModerationEmail
    {
        public const string PhotoRemovedSubject = "Votre photo de profil a été retirée de Movie Picker";
        public const string BannerRemovedSubject = "Votre bannière a été retirée de Movie Picker";
        public const string SuspendedSubject = "Votre compte Movie Picker est suspendu";
        public const string ReactivatedSubject = "Votre compte Movie Picker est réactivé";
        public const string ReportHandledSubject = "Votre signalement sur Movie Picker a été traité";

        private const string ReportHandledHeading = "Votre signalement a été traité";
        private const string ByAPerson = "Cette décision a été prise par une personne, sans outil automatique.";
        private const string PhotoRulesPath = FrontRoutes.LegalNotice + "#regles";
        private const string RulesButton = "Lire les règles des photos";
        private const string PhotoRulesName = "des règles des photos de Movie Picker";
        private const string AccountRulesName = "des règles de Movie Picker";

        private static readonly CultureInfo French = new("fr-FR");

        public static string RuleLabel(int rule) => rule switch
        {
            1 => "image violente, sexuelle ou haineuse",
            2 => "personne montrée sans son accord, ou donnée personnelle",
            3 => "se fait passer pour quelqu’un d’autre",
            4 => "contenu interdit par la loi",
            5 => "compte de spam ou piloté par un robot",
            _ => throw new ArgumentOutOfRangeException(nameof(rule), rule, "Unknown moderation rule")
        };

        public static string PhotoRemovedSubjectOf(string photo) => IsBanner(photo) ? BannerRemovedSubject : PhotoRemovedSubject;

        public static string PhotoRemovedHtmlBody(string photo, string date, int rule, string contact, string siteUrl) =>
            PhotoRemoved(photo, date, rule, contact, siteUrl).Html(siteUrl);

        public static string PhotoRemovedTextBody(string photo, string date, int rule, string contact, string siteUrl) =>
            PhotoRemoved(photo, date, rule, contact, siteUrl).Text();

        public static string SuspendedHtmlBody(string handle, string date, int rule, string contact, string siteUrl) =>
            Suspended(handle, date, rule, contact, siteUrl).Html(siteUrl);

        public static string SuspendedTextBody(string handle, string date, int rule, string contact, string siteUrl) =>
            Suspended(handle, date, rule, contact, siteUrl).Text();

        public static string ReactivatedHtmlBody(string handle, string date, string siteUrl) =>
            Reactivated(handle, date, siteUrl).Html(siteUrl);

        public static string ReactivatedTextBody(string handle, string date, string siteUrl) =>
            Reactivated(handle, date, siteUrl).Text();

        public static string ReportRemovedHtmlBody(string photo, string handle, string reportedOn, string removedOn, int rule, string siteUrl) =>
            ReportRemoved(photo, handle, reportedOn, removedOn, rule, siteUrl).Html(siteUrl);

        public static string ReportRemovedTextBody(string photo, string handle, string reportedOn, string removedOn, int rule, string siteUrl) =>
            ReportRemoved(photo, handle, reportedOn, removedOn, rule, siteUrl).Text();

        public static string ReportKeptHtmlBody(string photo, string handle, string reportedOn, string examinedOn, string contact, string siteUrl) =>
            ReportKept(photo, handle, reportedOn, examinedOn, contact, siteUrl).Html(siteUrl);

        public static string ReportKeptTextBody(string photo, string handle, string reportedOn, string examinedOn, string contact, string siteUrl) =>
            ReportKept(photo, handle, reportedOn, examinedOn, contact, siteUrl).Text();

        internal static string DateOf(DateTimeOffset at)
        {
            var paris = TimeZoneInfo.ConvertTime(at, Domain.EventSchedule.ParisTimeZone);
            var day = paris.Day == 1 ? "1er" : paris.Day.ToString(CultureInfo.InvariantCulture);
            return $"{day} {paris.ToString("MMMM yyyy", French)}";
        }

        private static bool IsBanner(string photo) => photo == Domain.Moderation.ReportedPhotos.Banner;

        private static string Url(string siteUrl, string path) => siteUrl.TrimEnd('/') + path;

        private static string Reason(int rule, string rules) => $"Motif : {RuleLabel(rule)} (règle {rule} {rules}).";

        private static string Appeal(string contact) =>
            $"Vous pensez que c’est une erreur ? Écrivez à {contact} dans les six mois en indiquant votre pseudo : une personne réexaminera la décision et vous répondra.";

        private static string ReportedPhoto(string photo, string handle) =>
            IsBanner(photo) ? $"la bannière de @{handle}" : $"la photo de profil de @{handle}";

        private static ModerationLetter PhotoRemoved(string photo, string date, int rule, string contact, string siteUrl) => new(
            PhotoRemovedSubjectOf(photo),
            IsBanner(photo) ? "Votre bannière a été retirée" : "Votre photo de profil a été retirée",
            [
                $"{(IsBanner(photo) ? "Votre bannière" : "Votre photo de profil")} a été retirée le {date} après le signalement d’un membre. Le reste de votre profil et votre compte ne changent pas.",
                Reason(rule, PhotoRulesName),
                ByAPerson
            ],
            "Choisir une autre photo",
            Url(siteUrl, FrontRoutes.AccountProfile),
            [Appeal(contact)]);

        private static ModerationLetter Suspended(string handle, string date, int rule, string contact, string siteUrl) => new(
            SuspendedSubject,
            "Votre compte est suspendu",
            [
                $"Votre compte @{handle} est suspendu depuis le {date}. Vos sessions ont été fermées et la connexion vous est refusée tant que la suspension n’est pas levée.",
                Reason(rule, AccountRulesName),
                $"Rien n’est supprimé : vos soirées, listes et notes restent en place. Pour recevoir une copie de vos données ou supprimer votre compte, écrivez à {contact}.",
                ByAPerson
            ],
            RulesButton,
            Url(siteUrl, PhotoRulesPath),
            [Appeal(contact)]);

        private static ModerationLetter Reactivated(string handle, string date, string siteUrl) => new(
            ReactivatedSubject,
            "Votre compte est réactivé",
            [$"La suspension de votre compte @{handle} est levée depuis le {date}. Vous pouvez de nouveau vous connecter, et tout est resté à sa place."],
            "Me connecter",
            Url(siteUrl, FrontRoutes.Login),
            []);

        private static ModerationLetter ReportRemoved(string photo, string handle, string reportedOn, string removedOn, int rule, string siteUrl) => new(
            ReportHandledSubject,
            ReportHandledHeading,
            [
                $"Vous avez signalé {ReportedPhoto(photo, handle)} le {reportedOn}. Elle a été retirée le {removedOn}.",
                Reason(rule, PhotoRulesName),
                $"@{handle} ne sait pas qui l’a signalée.",
                ByAPerson
            ],
            "Voir le profil",
            Url(siteUrl, FrontRoutes.Profile(handle)),
            ["Merci d’avoir pris le temps de la signaler."]);

        private static ModerationLetter ReportKept(string photo, string handle, string reportedOn, string examinedOn, string contact, string siteUrl) => new(
            ReportHandledSubject,
            ReportHandledHeading,
            [
                $"Vous avez signalé {ReportedPhoto(photo, handle)} le {reportedOn}. Elle a été examinée le {examinedOn} et reste en ligne : elle ne va contre aucune des règles des photos de Movie Picker.",
                ByAPerson
            ],
            RulesButton,
            Url(siteUrl, PhotoRulesPath),
            [$"Vous n’êtes pas d’accord ? Écrivez à {contact} dans les six mois : une personne réexaminera la décision et vous répondra."]);
    }

    private sealed record ModerationLetter(
        string Subject,
        string Heading,
        IReadOnlyList<string> Paragraphs,
        string ButtonLabel,
        string ButtonUrl,
        IReadOnlyList<string> Outro)
    {
        private static readonly AccountEmailVoice Voice = AccountEmailVoice.InFrench;

        public string Html(string siteUrl) => BrandedEmailHtml.Render(new BrandedEmail(
            Lang: Voice.Lang,
            Title: Subject,
            Heading: Heading,
            Intro: [Voice.Greeting, .. Paragraphs],
            ButtonLabel: ButtonLabel,
            ButtonUrl: ButtonUrl,
            FallbackIntro: Voice.FallbackIntro,
            Outro: Outro,
            Signature: Voice.Signature,
            SiteUrl: siteUrl));

        public string Text() =>
            string.Join("\n\n", [Voice.Greeting, .. Paragraphs, $"{ButtonLabel} : {ButtonUrl}", .. Outro, Voice.Signature]);
    }

    public static class NewSignInEmail
    {
        public const string Subject = "Nouvelle connexion à votre compte Movie Picker";
        public const string Heading = "Nouvelle connexion à votre compte";
        public const string Lead = "Votre compte Movie Picker vient d’être ouvert sur un appareil ou un navigateur que nous ne connaissions pas.";
        public const string DeviceCaption = "Appareil";
        public const string DateCaption = "Date";
        public const string MethodCaption = "Connexion";
        public const string Warning = "Ce n’était pas vous ? Réinitialisez votre mot de passe : toutes les sessions ouvertes sur votre compte seront fermées.";
        public const string ButtonLabel = "Réinitialiser mon mot de passe";
        public const string IfItWasYou = "Si c’était bien vous, vous n’avez rien à faire.";
        public const string SecurityPrompt = "Vos connexions se gèrent aussi dans Paramètres, Sécurité :";
        public const string BrowserOnSystem = "{0} sur {1}";
        public const string SystemOnly = "Navigateur sur {0}";
        public const string UnrecognisedDevice = "Appareil non reconnu";
        public const string ParisDate = "{0} à {1} (heure de Paris)";
        public const string EmailMethod = "avec votre mot de passe";
        public const string GoogleMethod = "avec Google";
        public const string GitHubMethod = "avec GitHub";
        public const string PasskeyMethod = "avec une passkey";

        internal static readonly SignInAlertEmail Copy = new(
            AccountEmailVoice.InFrench,
            [Subject, Heading, Lead, Warning, ButtonLabel, IfItWasYou, SecurityPrompt],
            new SignInAlertCaptions(DeviceCaption, DateCaption, MethodCaption, " : "),
            new SignInAlertLabels(BrowserOnSystem, SystemOnly, UnrecognisedDevice, ParisDate, EmailMethod, GoogleMethod, GitHubMethod, PasskeyMethod));
    }

    public static class AdminPasskeyEmail
    {
        public const string AddedSubject = "Passkey ajoutée à votre compte administrateur Movie Picker";
        public const string RemovedSubject = "Passkey retirée de votre compte administrateur Movie Picker";
        public const string ResetSubject = "Mot de passe réinitialisé sur votre compte administrateur Movie Picker";

        private const string SecurityPrompt = "Vos passkeys se gèrent dans Paramètres, Sécurité :";
        private const string ButtonLabel = "Voir mes passkeys";
        private const string IfItWasNotYou =
            "Si ce n’était pas vous, quelqu’un d’autre a ouvert votre compte : changez votre mot de passe, puis vérifiez vos passkeys depuis une session ouverte par passkey.";

        private static readonly AccountEmail Added = new(
            AccountEmailVoice.InFrench,
            AddedSubject,
            Heading: "Passkey ajoutée",
            HtmlLead: "Une passkey vient d’être ajoutée à votre compte, qui ouvre la console d’administration. Si c’était bien vous, vous n’avez rien à faire.",
            TextLead: "Une passkey vient d’être ajoutée à votre compte, qui ouvre la console d’administration. Si c’était bien vous, vous n’avez rien à faire.",
            TextLinkPrompt: SecurityPrompt,
            ButtonLabel: ButtonLabel,
            Outro: IfItWasNotYou);

        private static readonly AccountEmail Removed = new(
            AccountEmailVoice.InFrench,
            RemovedSubject,
            Heading: "Passkey retirée",
            HtmlLead: "Une passkey vient d’être retirée de votre compte, qui ouvre la console d’administration. Si c’était bien vous, vous n’avez rien à faire.",
            TextLead: "Une passkey vient d’être retirée de votre compte, qui ouvre la console d’administration. Si c’était bien vous, vous n’avez rien à faire.",
            TextLinkPrompt: SecurityPrompt,
            ButtonLabel: ButtonLabel,
            Outro: IfItWasNotYou);

        private static readonly AccountEmail Reset = new(
            AccountEmailVoice.InFrench,
            ResetSubject,
            Heading: "Mot de passe réinitialisé",
            HtmlLead: "Le mot de passe de votre compte, qui ouvre la console d’administration, vient d’être réinitialisé par le lien envoyé à cette adresse. Vos passkeys sont conservées et toutes vos sessions ont été fermées. Si c’était bien vous, vous n’avez rien à faire.",
            TextLead: "Le mot de passe de votre compte, qui ouvre la console d’administration, vient d’être réinitialisé par le lien envoyé à cette adresse. Vos passkeys sont conservées et toutes vos sessions ont été fermées. Si c’était bien vous, vous n’avez rien à faire.",
            TextLinkPrompt: SecurityPrompt,
            ButtonLabel: ButtonLabel,
            Outro: "Si ce n’était pas vous, quelqu’un lit les e-mails de cette adresse : sécurisez votre messagerie, puis vérifiez vos passkeys depuis une session ouverte par passkey.");

        public static string AddedHtmlBody(string siteUrl) => Added.HtmlBody(SecurityUrl(siteUrl), siteUrl);

        public static string AddedTextBody(string siteUrl) => Added.TextBody(SecurityUrl(siteUrl));

        public static string RemovedHtmlBody(string siteUrl) => Removed.HtmlBody(SecurityUrl(siteUrl), siteUrl);

        public static string RemovedTextBody(string siteUrl) => Removed.TextBody(SecurityUrl(siteUrl));

        public static string ResetHtmlBody(string siteUrl) => Reset.HtmlBody(SecurityUrl(siteUrl), siteUrl);

        public static string ResetTextBody(string siteUrl) => Reset.TextBody(SecurityUrl(siteUrl));

        private static string SecurityUrl(string siteUrl) => siteUrl.TrimEnd('/') + FrontRoutes.AccountSecurity;
    }

    public static class English
    {
        public static class VerificationEmail
        {
            public const string Subject = "Confirm your Movie Picker email address";

            private static readonly AccountEmail Copy = new(
                AccountEmailVoice.InEnglish,
                Subject,
                Heading: "Confirm your email address",
                HtmlLead: "Your Movie Picker account is ready. Confirm this address is yours by clicking the button below, the link stays valid for 48 hours.",
                TextLead: "Your Movie Picker account is ready.",
                TextLinkPrompt: "Confirm this address is yours by opening the link below (valid for 48 hours):",
                ButtonLabel: "Confirm my address",
                Outro: "If you didn't create this account, someone typed your address by mistake: ignore this email, or take the account back with “Forgot password” on the sign-in page.");

            public static string HtmlBody(string url, string siteUrl) => Copy.HtmlBody(url, siteUrl);

            public static string TextBody(string url) => Copy.TextBody(url);
        }

        public static class ResetEmail
        {
            public const string Subject = "Reset your Movie Picker password";

            private static readonly AccountEmail Copy = new(
                AccountEmailVoice.InEnglish,
                Subject,
                Heading: "Reset your password",
                HtmlLead: "You asked to reset your Movie Picker password. Click the button below, the link stays valid for 30 minutes.",
                TextLead: "You asked to reset your Movie Picker password.",
                TextLinkPrompt: "Click the link below (valid for 30 minutes):",
                ButtonLabel: "Set a new password",
                Outro: "If you didn't request this, ignore this email: your password will remain unchanged.");

            public static string HtmlBody(string url, string siteUrl) => Copy.HtmlBody(url, siteUrl);

            public static string TextBody(string url) => Copy.TextBody(url);
        }
        public static class NewSignInAlert
        {
            internal static readonly SignInAlertEmail Copy = new(
                AccountEmailVoice.InEnglish,
                [
                    "New sign-in to your Movie Picker account",
                    "New sign-in to your account",
                    "Your Movie Picker account was just opened on a device or browser we didn't know.",
                    "Wasn't you? Reset your password: every session open on your account will be closed.",
                    "Reset my password",
                    "If it was you, there is nothing to do.",
                    "You can also manage your sign-ins in Settings, Security:"
                ],
                new SignInAlertCaptions("Device", "Date", "Sign-in", ": "),
                new SignInAlertLabels("{0} on {1}", "Browser on {0}", "Unrecognised device", "{0} at {1} (Paris time)", "with your password", "with Google", "with GitHub", "with a passkey"));
        }
    }

    internal sealed record AccountEmailVoice(string Lang, string Greeting, string FallbackIntro, string Signature)
    {
        public static readonly AccountEmailVoice InFrench = new(
            "fr",
            "Bonjour,",
            "Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :",
            "L’équipe Movie Picker");

        public static readonly AccountEmailVoice InEnglish = new(
            "en",
            "Hi,",
            "If the button doesn't work, copy this address into your browser:",
            "The Movie Picker team");
    }

    private sealed record AccountEmail(
        AccountEmailVoice Voice,
        string Subject,
        string Heading,
        string HtmlLead,
        string TextLead,
        string TextLinkPrompt,
        string ButtonLabel,
        string Outro)
    {
        public string HtmlBody(string url, string siteUrl) => BrandedEmailHtml.Render(new BrandedEmail(
            Lang: Voice.Lang,
            Title: Subject,
            Heading: Heading,
            Intro: [Voice.Greeting, HtmlLead],
            ButtonLabel: ButtonLabel,
            ButtonUrl: url,
            FallbackIntro: Voice.FallbackIntro,
            Outro: [Outro],
            Signature: Voice.Signature,
            SiteUrl: siteUrl));

        public string TextBody(string url) => $"""
            {Voice.Greeting}

            {TextLead}
            {TextLinkPrompt}

            {url}

            {Outro}

            {Voice.Signature}
            """;
    }

    internal sealed record SignInAlertFacts(string? Browser, string? System, string Day, string Time, string? Method);

    internal sealed record SignInAlertCaptions(string Device, string Date, string Method, string Separator);

    internal sealed record SignInAlertLabels(
        string BrowserOnSystem,
        string SystemOnly,
        string UnrecognisedDevice,
        string ParisDate,
        string Email,
        string Google,
        string GitHub,
        string Passkey);

    internal sealed class SignInAlertEmail
    {
        private readonly AccountEmailVoice _voice;
        private readonly string _heading;
        private readonly string _lead;
        private readonly string _warning;
        private readonly string _buttonLabel;
        private readonly string _ifItWasYou;
        private readonly string _securityPrompt;
        private readonly SignInAlertCaptions _captions;
        private readonly SignInAlertLabels _labels;

        public SignInAlertEmail(AccountEmailVoice voice, string[] sentences, SignInAlertCaptions captions, SignInAlertLabels labels)
        {
            _voice = voice;
            Subject = sentences[0];
            _heading = sentences[1];
            _lead = sentences[2];
            _warning = sentences[3];
            _buttonLabel = sentences[4];
            _ifItWasYou = sentences[5];
            _securityPrompt = sentences[6];
            _captions = captions;
            _labels = labels;
        }

        public string Subject { get; }

        public SignInAlertLabels Labels => _labels;

        private string Device(SignInAlertFacts facts) => (facts.Browser, facts.System) switch
        {
            ({ } browser, { } system) => string.Format(CultureInfo.InvariantCulture, _labels.BrowserOnSystem, browser, system),
            ({ } browser, null) => browser,
            (null, { } system) => string.Format(CultureInfo.InvariantCulture, _labels.SystemOnly, system),
            _ => _labels.UnrecognisedDevice
        };

        private string Caption(string caption, string value) => caption + _captions.Separator + value;

        private IEnumerable<string> FactLines(SignInAlertFacts facts)
        {
            yield return Caption(_captions.Device, Device(facts));
            yield return Caption(_captions.Date, string.Format(CultureInfo.InvariantCulture, _labels.ParisDate, facts.Day, facts.Time));
            if (facts.Method is not null)
                yield return Caption(_captions.Method, facts.Method);
        }

        private static string ResetUrl(string siteUrl) => siteUrl.TrimEnd('/') + FrontRoutes.ForgotPassword;

        private static string SecurityUrl(string siteUrl) => siteUrl.TrimEnd('/') + FrontRoutes.AccountSecurity;

        public string HtmlBody(SignInAlertFacts facts, string siteUrl) => BrandedEmailHtml.Render(new BrandedEmail(
            Lang: _voice.Lang,
            Title: Subject,
            Heading: _heading,
            Intro: [_voice.Greeting, _lead, .. FactLines(facts), _warning],
            ButtonLabel: _buttonLabel,
            ButtonUrl: ResetUrl(siteUrl),
            FallbackIntro: _voice.FallbackIntro,
            Outro: [_ifItWasYou, $"{_securityPrompt} {SecurityUrl(siteUrl)}"],
            Signature: _voice.Signature,
            SiteUrl: siteUrl));

        public string TextBody(SignInAlertFacts facts, string siteUrl) => $"""
            {_voice.Greeting}

            {_lead}

            {string.Join("\n", FactLines(facts))}

            {_warning}
            {ResetUrl(siteUrl)}

            {_ifItWasYou}

            {_securityPrompt}
            {SecurityUrl(siteUrl)}

            {_voice.Signature}
            """;
    }
}
