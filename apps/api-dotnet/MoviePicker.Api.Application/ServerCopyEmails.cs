using System.Globalization;

namespace MoviePicker.Api.Application;

public static partial class ServerCopy
{
    private const string FrenchTag = "fr";
    private const string EnglishTag = "en";
    private const string FrenchCopyLinkPrompt = "Le bouton ne marche pas ? Copiez ce lien :";

    public static class PasswordResetEmail
    {
        public static BrandedEmail Compose(string handle, string? removedSignIns, string url, string siteUrl) => new(
            FrenchTag,
            "Choisissez un nouveau mot de passe",
            "Le lien est valable 30 minutes.",
            [
                $"Vous avez demandé un nouveau mot de passe pour votre compte @{handle}. Le lien est valable 30 minutes.",
                .. removedSignIns is null ? Array.Empty<string>() : [removedSignIns]
            ],
            siteUrl)
        {
            Button = new EmailLink("Choisir mon mot de passe", url),
            CopyLinkPrompt = FrenchCopyLinkPrompt,
            Outro = ["Vous n’avez rien demandé ? Ignorez cet e-mail, votre mot de passe ne change pas."]
        };

        public static string ProviderRemoved(string providers) =>
            $"Par sécurité, la connexion avec {providers} sera retirée. Vous pourrez la remettre depuis vos paramètres.";

        public const string PasskeysRemoved =
            "Par sécurité, vos passkeys seront retirées. Vous pourrez les remettre depuis vos paramètres.";

        public static string ProviderAndPasskeysRemoved(string providers) =>
            $"Par sécurité, la connexion avec {providers} et vos passkeys seront retirées. Vous pourrez les remettre depuis vos paramètres.";
    }

    public static class EmailVerificationEmail
    {
        private const string Subject = "Confirmez votre adresse e-mail";
        private const string ConfirmButton = "Confirmer mon adresse";

        public static BrandedEmail Compose(string url, string siteUrl) => new(
            FrenchTag,
            Subject,
            "Un clic suffit, le lien est valable 48 heures.",
            ["Votre compte Movie Picker est créé. Confirmez que cette adresse est bien la vôtre, le lien est valable 48 heures."],
            siteUrl)
        {
            Button = new EmailLink(ConfirmButton, url),
            CopyLinkPrompt = FrenchCopyLinkPrompt,
            Outro = ["Vous n’avez pas créé ce compte ? Ignorez cet e-mail."]
        };

        public static BrandedEmail ComposeForEarlyMember(string handle, string url, string siteUrl) => new(
            FrenchTag,
            Subject,
            "Un clic suffit, le lien est valable 30 jours.",
            [
                $"Votre compte @{handle} a été créé avant que Movie Picker ne vérifie les adresses e-mail. Confirmez que celle-ci est bien la vôtre : c’est elle qui vous rend votre compte si vous oubliez votre mot de passe.",
                "Le lien est valable 30 jours. Votre compte marche comme avant, même sans confirmer."
            ],
            siteUrl)
        {
            Button = new EmailLink(ConfirmButton, url),
            CopyLinkPrompt = FrenchCopyLinkPrompt,
            Outro = ["Vous ne connaissez pas Movie Picker ? Ignorez cet e-mail."]
        };
    }

    public static class ModerationEmail
    {
        private const string ByAPerson = "Cette décision a été prise par une personne, sans outil automatique.";
        private const string RulesPath = FrontRoutes.LegalNotice + "#regles";
        private const string RulesButton = "Lire les règles";
        private const string PhotoRulesName = "des règles des photos de Movie Picker";
        private const string AccountRulesName = "des règles de Movie Picker";
        private const string ReportHandledSubject = "Votre signalement a été traité";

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

        public static BrandedEmail PhotoRemoved(string photo, string date, int rule, string contact, string siteUrl)
        {
            var removed = $"{(IsBanner(photo) ? "Votre bannière" : "Votre photo de profil")} a été retirée";
            return new BrandedEmail(
                FrenchTag,
                removed,
                Reason(rule),
                [
                    $"{removed} le {date} après le signalement d’un membre. Le reste de votre profil et votre compte ne changent pas.",
                    ReasonIn(rule, PhotoRulesName),
                    ByAPerson
                ],
                siteUrl)
            {
                Button = new EmailLink("Choisir une autre photo", UrlOf(siteUrl, FrontRoutes.AccountProfile)),
                Outro = [Appeal(contact)]
            };
        }

        public static BrandedEmail Suspended(string handle, string date, int rule, string contact, string siteUrl) => new(
            FrenchTag,
            "Votre compte est suspendu",
            Reason(rule),
            [
                $"Votre compte @{handle} est suspendu depuis le {date}. Vos sessions ont été fermées et la connexion vous est refusée tant que la suspension n’est pas levée.",
                ReasonIn(rule, AccountRulesName),
                $"Rien n’est supprimé : vos soirées, listes et notes restent en place. Pour recevoir une copie de vos données ou supprimer votre compte, écrivez à {contact}.",
                ByAPerson
            ],
            siteUrl)
        {
            Button = new EmailLink(RulesButton, UrlOf(siteUrl, RulesPath)),
            Outro = [Appeal(contact)]
        };

        public static BrandedEmail Reactivated(string handle, string date, string siteUrl) => new(
            FrenchTag,
            "Votre compte est réactivé",
            "Vous pouvez de nouveau vous connecter.",
            [$"La suspension de votre compte @{handle} est levée depuis le {date}. Vous pouvez de nouveau vous connecter, et tout est resté à sa place."],
            siteUrl)
        {
            Button = new EmailLink("Me connecter", UrlOf(siteUrl, FrontRoutes.Login))
        };

        public static BrandedEmail ReportRemoved(string photo, string handle, string reportedOn, string removedOn, int rule, string siteUrl) => new(
            FrenchTag,
            ReportHandledSubject,
            "La photo a été retirée.",
            [
                $"Vous avez signalé {ReportedPhoto(photo, handle)} le {reportedOn}. Elle a été retirée le {removedOn}.",
                ReasonIn(rule, PhotoRulesName),
                $"@{handle} ne sait pas qui l’a signalée.",
                ByAPerson
            ],
            siteUrl)
        {
            Button = new EmailLink("Voir le profil", UrlOf(siteUrl, FrontRoutes.Profile(handle))),
            Outro = ["Merci d’avoir pris le temps de la signaler."]
        };

        public static BrandedEmail ReportKept(string photo, string handle, string reportedOn, string examinedOn, string contact, string siteUrl) => new(
            FrenchTag,
            ReportHandledSubject,
            "La photo reste en ligne.",
            [
                $"Vous avez signalé {ReportedPhoto(photo, handle)} le {reportedOn}. Elle a été examinée le {examinedOn} et reste en ligne : elle ne va contre aucune des règles des photos de Movie Picker.",
                ByAPerson
            ],
            siteUrl)
        {
            Button = new EmailLink(RulesButton, UrlOf(siteUrl, RulesPath)),
            Outro = [$"Vous n’êtes pas d’accord ? Écrivez à {contact} dans les six mois : une personne réexaminera la décision et vous répondra."]
        };

        internal static string DateOf(DateTimeOffset at)
        {
            var paris = TimeZoneInfo.ConvertTime(at, Domain.EventSchedule.ParisTimeZone);
            var day = paris.Day == 1 ? "1er" : paris.Day.ToString(CultureInfo.InvariantCulture);
            return $"{day} {paris.ToString("MMMM yyyy", French)}";
        }

        private static bool IsBanner(string photo) => photo == Domain.Moderation.ReportedPhotos.Banner;

        private static string Reason(int rule) => $"Motif : {RuleLabel(rule)}.";

        private static string ReasonIn(int rule, string rules) => $"Motif : {RuleLabel(rule)} (règle {rule} {rules}).";

        private static string Appeal(string contact) =>
            $"Vous pensez que c’est une erreur ? Écrivez à {contact} dans les six mois en indiquant votre pseudo : une personne réexaminera la décision et vous répondra.";

        private static string ReportedPhoto(string photo, string handle) =>
            IsBanner(photo) ? $"la bannière de @{handle}" : $"la photo de profil de @{handle}";
    }

    public static class NewSignInEmail
    {
        public const string BrowserOnSystem = "{0} sur {1}";
        public const string SystemOnly = "Navigateur sur {0}";
        public const string UnrecognisedDevice = "Appareil non reconnu";
        public const string DayAtTime = "{0} à {1}";
        public const string EmailMethod = "avec votre mot de passe";
        public const string GoogleMethod = "avec Google";
        public const string GitHubMethod = "avec GitHub";
        public const string PasskeyMethod = "avec une passkey";

        public static BrandedEmail Compose(string device, string date, string? method, string siteUrl) => new(
            FrenchTag,
            "Nouvelle connexion à votre compte",
            $"{device}, le {date}.",
            ["Votre compte vient d’être ouvert sur un appareil ou un navigateur que nous ne connaissions pas."],
            siteUrl)
        {
            Facts = SignInFacts(("Appareil", device), ("Date", date), ("Connexion", method)),
            AfterFacts = ["C’était vous ? Vous n’avez rien à faire. Sinon, réinitialisez votre mot de passe : tous les appareils seront déconnectés."],
            Button = new EmailLink("Réinitialiser mon mot de passe", UrlOf(siteUrl, FrontRoutes.ForgotPassword)),
            OutroLink = new EmailLink("Voir mes appareils connectés", UrlOf(siteUrl, FrontRoutes.AccountSecurity))
        };
    }

    public static class AdminPasskeyEmail
    {
        private const string IfItWasYou = "C’était vous ? Vous n’avez rien à faire.";
        private const string IfItWasNotYou =
            IfItWasYou + " Sinon, quelqu’un d’autre a ouvert votre compte : changez votre mot de passe, puis vérifiez vos passkeys depuis une session ouverte par passkey.";

        public static BrandedEmail Added(string siteUrl) => Compose(
            "Passkey ajoutée à votre compte administrateur",
            "Une passkey vient d’être ajoutée à votre compte, qui ouvre la console d’administration.",
            IfItWasNotYou,
            siteUrl);

        public static BrandedEmail Removed(string siteUrl) => Compose(
            "Passkey supprimée de votre compte administrateur",
            "Une passkey vient d’être supprimée de votre compte, qui ouvre la console d’administration.",
            IfItWasNotYou,
            siteUrl);

        public static BrandedEmail Reset(string siteUrl) => Compose(
            "Mot de passe réinitialisé sur votre compte administrateur",
            "Le mot de passe de votre compte, qui ouvre la console d’administration, vient d’être réinitialisé par le lien envoyé à cette adresse. Vos passkeys sont conservées et tous vos appareils ont été déconnectés.",
            IfItWasYou + " Sinon, quelqu’un lit les e-mails de cette adresse : sécurisez votre messagerie, puis vérifiez vos passkeys depuis une session ouverte par passkey.",
            siteUrl);

        private static BrandedEmail Compose(string subject, string lead, string reaction, string siteUrl) =>
            new(FrenchTag, subject, IfItWasYou, [lead, reaction], siteUrl)
            {
                Button = new EmailLink("Voir mes passkeys", UrlOf(siteUrl, FrontRoutes.AccountSecurity))
            };
    }

    public static partial class English
    {
        private const string EnglishCopyLinkPrompt = "The button doesn't work? Copy this link:";

        public static class VerificationEmail
        {
            public static BrandedEmail Compose(string url, string siteUrl) => new(
                EnglishTag,
                "Confirm your email address",
                "One click is enough, the link is valid for 48 hours.",
                ["Your Movie Picker account is ready. Confirm that this address is yours, the link is valid for 48 hours."],
                siteUrl)
            {
                Button = new EmailLink("Confirm my address", url),
                CopyLinkPrompt = EnglishCopyLinkPrompt,
                Outro = ["You didn't create this account? Ignore this email."]
            };
        }

        public static class ResetEmail
        {
            public static BrandedEmail Compose(string handle, string? removedSignIns, string url, string siteUrl) => new(
                EnglishTag,
                "Choose a new password",
                "The link is valid for 30 minutes.",
                [
                    $"You asked for a new password for your account @{handle}. The link is valid for 30 minutes.",
                    .. removedSignIns is null ? Array.Empty<string>() : [removedSignIns]
                ],
                siteUrl)
            {
                Button = new EmailLink("Choose my password", url),
                CopyLinkPrompt = EnglishCopyLinkPrompt,
                Outro = ["You didn't ask for this? Ignore this email, your password won't change."]
            };

            public static string ProviderRemoved(string providers) =>
                $"For your security, signing in with {providers} will be removed. You can add it back from your settings.";

            public const string PasskeysRemoved =
                "For your security, your passkeys will be removed. You can add them back from your settings.";

            public static string ProviderAndPasskeysRemoved(string providers) =>
                $"For your security, signing in with {providers} and your passkeys will be removed. You can add them back from your settings.";
        }

        public static class NewSignInAlert
        {
            public const string BrowserOnSystem = "{0} on {1}";
            public const string SystemOnly = "Browser on {0}";
            public const string UnrecognisedDevice = "Unrecognised device";
            public const string DayAtTime = "{0} at {1}";
            public const string EmailMethod = "with your password";
            public const string GoogleMethod = "with Google";
            public const string GitHubMethod = "with GitHub";
            public const string PasskeyMethod = "with a passkey";

            public static BrandedEmail Compose(string device, string date, string? method, string siteUrl) => new(
                EnglishTag,
                "New sign-in to your account",
                $"{device}, {date}.",
                ["Your account was just opened on a device or browser we didn't know."],
                siteUrl)
            {
                Facts = SignInFacts(("Device", device), ("Date", date), ("Sign-in", method)),
                AfterFacts = ["Was it you? There is nothing to do. Otherwise, reset your password: every device will be signed out."],
                Button = new EmailLink("Reset my password", UrlOf(siteUrl, FrontRoutes.ForgotPassword)),
                OutroLink = new EmailLink("See my signed-in devices", UrlOf(siteUrl, FrontRoutes.AccountSecurity))
            };
        }
    }

    private static IReadOnlyList<EmailFact> SignInFacts(params (string Caption, string? Value)[] facts) =>
        [.. facts.Where(fact => fact.Value is not null).Select(fact => new EmailFact(fact.Caption, fact.Value!))];

    private static string UrlOf(string siteUrl, string path) => siteUrl.TrimEnd('/') + path;
}
