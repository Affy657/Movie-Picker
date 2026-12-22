namespace MoviePicker.Api.Domain.Assistants;

public static class AssistantScopes
{
    public const string Read = "read";
    public const string Write = "write";

    public static readonly IReadOnlyList<string> All = [Read, Write];

    public static readonly IReadOnlyList<string> ReadOnly = [Read];

    public static IReadOnlyList<string> Requested(string? scope)
    {
        if (string.IsNullOrWhiteSpace(scope))
            return All;
        var asked = scope.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return asked.Contains(Write, StringComparer.Ordinal) ? All : ReadOnly;
    }

    public static bool AllowsActions(IEnumerable<string> scopes) => scopes.Contains(Write, StringComparer.Ordinal);

    public static string Format(IEnumerable<string> scopes) =>
        string.Join(' ', All.Where(known => scopes.Contains(known, StringComparer.Ordinal)));
}
