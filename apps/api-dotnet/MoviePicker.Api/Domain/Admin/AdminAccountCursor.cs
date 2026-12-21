using System.Buffers.Text;
using System.Globalization;
using System.Text;

namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAccountCursor(AdminAccountSort Sort, DateTimeOffset? At, string Id)
{
    public const int MaxEncodedLength = 200;

    private const char Separator = '|';
    private const int IdLength = 24;

    public string Encode()
    {
        var at = At is { } moment ? moment.UtcTicks.ToString(CultureInfo.InvariantCulture) : string.Empty;
        return Base64Url.EncodeToString(Encoding.UTF8.GetBytes(string.Join(Separator, SortKeyOf(Sort), at, Id)));
    }

    public static AdminAccountCursor? Decode(string? encoded)
    {
        if (string.IsNullOrEmpty(encoded) || encoded.Length > MaxEncodedLength || !Base64Url.IsValid(encoded))
            return null;
        var parts = Encoding.UTF8.GetString(Base64Url.DecodeFromChars(encoded)).Split(Separator);
        if (parts.Length != 3 || !IsObjectId(parts[2]))
            return null;
        if (SortOf(parts[0]) is not { } sort || !TryReadAt(parts[1], out var at))
            return null;
        if (sort == AdminAccountSort.Newest && at is null)
            return null;
        return new AdminAccountCursor(sort, at, parts[2]);
    }

    private static string SortKeyOf(AdminAccountSort sort) =>
        sort == AdminAccountSort.LastSeen ? AdminAccountSorts.LastSeen : AdminAccountSorts.Newest;

    private static AdminAccountSort? SortOf(string key) => key switch
    {
        AdminAccountSorts.Newest => AdminAccountSort.Newest,
        AdminAccountSorts.LastSeen => AdminAccountSort.LastSeen,
        _ => null
    };

    private static bool TryReadAt(string text, out DateTimeOffset? at)
    {
        at = null;
        if (text.Length == 0)
            return true;
        if (!long.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var ticks)
            || ticks > DateTimeOffset.MaxValue.UtcTicks)
            return false;
        at = new DateTimeOffset(ticks, TimeSpan.Zero);
        return true;
    }

    private static bool IsObjectId(string id) =>
        id.Length == IdLength && id.All(c => char.IsAsciiDigit(c) || c is >= 'a' and <= 'f');
}
