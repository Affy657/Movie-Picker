using System.Text.Json;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

internal static class MovieReactionMapper
{
    private static readonly Dictionary<string, MovieReactionKind> ByStoredName =
        Enum.GetValues<MovieReactionKind>().ToDictionary(ToStored, StringComparer.Ordinal);

    public static string ToStored(MovieReactionKind reaction) =>
        JsonNamingPolicy.CamelCase.ConvertName(reaction.ToString());

    public static bool TryToDomain(MovieReactionDocument d, out MovieReaction reaction)
    {
        if (!ByStoredName.TryGetValue(d.Reaction, out var kind))
        {
            reaction = new MovieReaction();
            return false;
        }

        reaction = new MovieReaction
        {
            Id = d.Id,
            EventId = d.EventId,
            MovieId = d.MovieId,
            ParticipantId = d.ParticipantId,
            Reaction = kind,
            CreatedAt = new DateTimeOffset(DateTime.SpecifyKind(d.CreatedAt, DateTimeKind.Utc))
        };
        return true;
    }

    public static List<MovieReaction> ToDomain(IEnumerable<MovieReactionDocument> documents)
    {
        var reactions = new List<MovieReaction>();
        foreach (var document in documents)
        {
            if (TryToDomain(document, out var reaction))
                reactions.Add(reaction);
        }

        return reactions;
    }
}
