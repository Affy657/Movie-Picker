namespace MoviePicker.Api.Application;

public static partial class ServerCopy
{
    public static class SecurityEmail
    {
        public const string Device = "Appareil";
        public const string Passkey = "Passkey";
        public const string Date = "Date";
        public const string PasskeyOnSystem = "Passkey {0} sur {1}";
        public const string PasskeyInBrowser = "Passkey {0}";
        public const string PlainPasskey = "Passkey";
        public const string ICloudKeychain = "Trousseau iCloud";
        public const string GoogleManager = "Gestionnaire de mots de passe Google";
        public const string ChromeOnMac = "Chrome sur Mac";
        public const string MicrosoftManager = "Gestionnaire de mots de passe Microsoft";

        private const string ItWasYou = "C’était vous ? Vous n’avez rien à faire.";
        private const string OtherwiseReset = ItWasYou + " Sinon, réinitialisez votre mot de passe : tous les appareils seront déconnectés.";

        public static BrandedEmail PasswordChanged(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
            FrenchTag,
            "Votre mot de passe a été changé",
            ItWasYou,
            [$"Le mot de passe de votre compte @{handle} vient d’être changé. Tous vos appareils ont été déconnectés."],
            siteUrl)
        {
            Facts = facts,
            AfterFacts = [ItWasYou + " Sinon, choisissez-en un nouveau tout de suite."],
            Button = ResetPassword(siteUrl)
        };

        public static BrandedEmail PasskeyAdded(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
            FrenchTag,
            "Une passkey a été ajoutée",
            ItWasYou,
            [$"Une nouvelle passkey permet d’ouvrir votre compte @{handle} sans mot de passe."],
            siteUrl)
        {
            Facts = facts,
            AfterFacts = [ItWasYou + " Sinon, supprimez-la, puis changez votre mot de passe."],
            Button = new EmailLink("Voir mes passkeys", UrlOf(siteUrl, FrontRoutes.AccountSecurity))
        };

        public static BrandedEmail PasskeyRemoved(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
            FrenchTag,
            "Une passkey a été supprimée",
            ItWasYou,
            [$"Cette passkey n’ouvre plus votre compte @{handle}."],
            siteUrl)
        {
            Facts = facts,
            AfterFacts = [OtherwiseReset],
            Button = ResetPassword(siteUrl)
        };

        public static BrandedEmail TwoFactorDisabled(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
            FrenchTag,
            "Double authentification désactivée",
            ItWasYou,
            [$"Votre compte @{handle} ne demande plus de code à la connexion."],
            siteUrl)
        {
            Facts = facts,
            AfterFacts = [OtherwiseReset],
            Button = ResetPassword(siteUrl)
        };

        private static EmailLink ResetPassword(string siteUrl) =>
            new("Réinitialiser mon mot de passe", UrlOf(siteUrl, FrontRoutes.ForgotPassword));
    }

    public static class AddressChangeEmail
    {
        public static BrandedEmail Confirm(string handle, string url, string siteUrl) => new(
            FrenchTag,
            "Confirmez votre nouvelle adresse",
            "Le lien est valable 48 heures.",
            [$"Cette adresse remplacera l’ancienne sur votre compte @{handle} dès que vous l’aurez confirmée. Le lien est valable 48 heures."],
            siteUrl)
        {
            Button = new EmailLink("Confirmer cette adresse", url),
            CopyLinkPrompt = FrenchCopyLinkPrompt,
            Outro = ["Vous n’avez rien demandé ? Ignorez cet e-mail, rien ne changera."]
        };

        public static BrandedEmail Done(string handle, string newAddress, string contact, string siteUrl) => new(
            FrenchTag,
            "Votre adresse e-mail a changé",
            "C’était vous ? Vous n’avez rien à faire.",
            [
                $"Votre compte @{handle} utilise maintenant l’adresse {newAddress}. Nous n’écrirons plus à celle-ci.",
                $"C’était vous ? Vous n’avez rien à faire. Sinon, écrivez tout de suite à {contact}."
            ],
            siteUrl);
    }

    public static partial class English
    {
        public static class AddressChange
        {
            public static BrandedEmail Confirm(string handle, string url, string siteUrl) => new(
                EnglishTag,
                "Confirm your new address",
                "The link is valid for 48 hours.",
                [$"This address will replace the old one on your account @{handle} as soon as you confirm it. The link is valid for 48 hours."],
                siteUrl)
            {
                Button = new EmailLink("Confirm this address", url),
                CopyLinkPrompt = EnglishCopyLinkPrompt,
                Outro = ["You didn't ask for this? Ignore this email, nothing will change."]
            };

            public static BrandedEmail Done(string handle, string newAddress, string contact, string siteUrl) => new(
                EnglishTag,
                "Your email address has changed",
                "Was it you? There is nothing to do.",
                [
                    $"Your account @{handle} now uses the address {newAddress}. We won't write to this one any more.",
                    $"Was it you? There is nothing to do. Otherwise, write to {contact} right away."
                ],
                siteUrl);
        }

        public static class SecurityAlert
        {
            public const string Device = "Device";
            public const string Passkey = "Passkey";
            public const string Date = "Date";
            public const string PasskeyOnSystem = "{0} passkey on {1}";
            public const string PasskeyInBrowser = "{0} passkey";
            public const string PlainPasskey = "Passkey";
            public const string ICloudKeychain = "iCloud Keychain";
            public const string GoogleManager = "Google Password Manager";
            public const string ChromeOnMac = "Chrome on Mac";
            public const string MicrosoftManager = "Microsoft Password Manager";

            private const string ItWasYou = "Was it you? There is nothing to do.";
            private const string OtherwiseReset = ItWasYou + " Otherwise, reset your password: every device will be signed out.";

            public static BrandedEmail PasswordChanged(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
                EnglishTag,
                "Your password was changed",
                ItWasYou,
                [$"The password of your account @{handle} was just changed. All your devices have been signed out."],
                siteUrl)
            {
                Facts = facts,
                AfterFacts = [ItWasYou + " Otherwise, choose a new one right away."],
                Button = ResetPassword(siteUrl)
            };

            public static BrandedEmail PasskeyAdded(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
                EnglishTag,
                "A passkey was added",
                ItWasYou,
                [$"A new passkey can open your account @{handle} without a password."],
                siteUrl)
            {
                Facts = facts,
                AfterFacts = [ItWasYou + " Otherwise, delete it, then change your password."],
                Button = new EmailLink("See my passkeys", UrlOf(siteUrl, FrontRoutes.AccountSecurity))
            };

            public static BrandedEmail PasskeyRemoved(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
                EnglishTag,
                "A passkey was deleted",
                ItWasYou,
                [$"This passkey no longer opens your account @{handle}."],
                siteUrl)
            {
                Facts = facts,
                AfterFacts = [OtherwiseReset],
                Button = ResetPassword(siteUrl)
            };

            public static BrandedEmail TwoFactorDisabled(string handle, IReadOnlyList<EmailFact> facts, string siteUrl) => new(
                EnglishTag,
                "Two-factor authentication is off",
                ItWasYou,
                [$"Your account @{handle} no longer asks for a code when signing in."],
                siteUrl)
            {
                Facts = facts,
                AfterFacts = [OtherwiseReset],
                Button = ResetPassword(siteUrl)
            };

            private static EmailLink ResetPassword(string siteUrl) =>
                new("Reset my password", UrlOf(siteUrl, FrontRoutes.ForgotPassword));
        }
    }
}
