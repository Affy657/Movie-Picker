namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAccountSearch
{
    public const int MaxLength = 100;

    private const char HandleMark = '@';

    private AdminAccountSearch(string? email, string? text)
    {
        Email = email;
        Text = text;
    }

    public string? Email { get; }

    public string? Text { get; }

    public static AdminAccountSearch? Parse(string? raw)
    {
        var trimmed = (raw ?? string.Empty).Trim();
        if (trimmed.Length == 0)
            return null;
        if (trimmed[0] == HandleMark)
            return OfText(trimmed[1..].Trim());
        return trimmed.Contains(HandleMark)
            ? new AdminAccountSearch(trimmed.ToLowerInvariant(), null)
            : OfText(trimmed);
    }

    private static AdminAccountSearch? OfText(string text) =>
        text.Length == 0 ? null : new AdminAccountSearch(null, text);
}
