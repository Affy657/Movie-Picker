using System.Globalization;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application;

public sealed record PushText(string Title, string Body)
{
    public PushMessage ToMessage(string tag, string url, TimeSpan? timeToLive = null) =>
        new(Title, Body, tag, url, timeToLive);
}

public static partial class ServerCopy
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

        public static PushText AvatarPhotoReported(string handle) =>
            new("Photo signalée", $"La photo de profil de @{handle} a été signalée.");

        public static PushText BannerPhotoReported(string handle) =>
            new("Photo signalée", $"La bannière de @{handle} a été signalée.");

        public static PushText AccountCreated(string displayName) =>
            new("Nouveau compte", $"{displayName} a créé un compte.");

        public static PushText NotificationFailed(string? eventTitle) =>
            new(
                "Notification non envoyée",
                string.IsNullOrEmpty(eventTitle)
                    ? "Une notification n’a pas pu partir."
                    : $"Une notification de {eventTitle} n’a pas pu partir.");

        public static PushText ModerationEmailFailed(string handle) =>
            new("E-mail non envoyé", $"L’e-mail de modération pour @{handle} n’est pas parti.");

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
}
