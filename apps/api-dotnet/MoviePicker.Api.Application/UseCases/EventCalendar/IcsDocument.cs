using System.Globalization;
using System.Text;

namespace MoviePicker.Api.Application.UseCases.EventCalendar;

public sealed record IcsEvent(
    string Uid,
    string Title,
    string Description,
    string Url,
    DateTimeOffset Start,
    DateTimeOffset End,
    DateTimeOffset Stamp);

public static class IcsDocument
{
    private const int LineOctetLimit = 75;
    private const string LineBreak = "\r\n";
    private const string FallbackFileName = "soiree";

    public static string Event(IcsEvent evt)
    {
        string[] lines =
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Movie Picker//Calendar//FR",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            $"UID:{evt.Uid}",
            $"DTSTAMP:{UtcStamp(evt.Stamp)}",
            $"DTSTART:{UtcStamp(evt.Start)}",
            $"DTEND:{UtcStamp(evt.End)}",
            $"SUMMARY:{EscapeText(evt.Title)}",
            $"DESCRIPTION:{EscapeText(evt.Description)}",
            $"URL:{WithoutControlCharacters(evt.Url)}",
            $"LOCATION:{EscapeText(evt.Url)}",
            "END:VEVENT",
            "END:VCALENDAR",
        ];
        var document = new StringBuilder();
        foreach (var line in lines)
            document.Append(Fold(line)).Append(LineBreak);
        return document.ToString();
    }

    public static string FileName(string title)
    {
        var normalized = title.ToLowerInvariant().Normalize(NormalizationForm.FormD);
        var name = new StringBuilder();
        foreach (var character in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark)
                continue;
            if (char.IsAsciiLetterOrDigit(character))
                name.Append(character);
            else if (name.Length > 0 && name[^1] != '-')
                name.Append('-');
        }
        var slug = name.ToString().Trim('-');
        return (slug.Length > 0 ? slug : FallbackFileName) + ".ics";
    }

    private static string UtcStamp(DateTimeOffset moment) =>
        moment.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);

    private static string EscapeText(string value) =>
        WithoutControlCharacters(
            value
                .Replace("\\", @"\\", StringComparison.Ordinal)
                .Replace(";", @"\;", StringComparison.Ordinal)
                .Replace(",", @"\,", StringComparison.Ordinal)
                .Replace("\r\n", @"\n", StringComparison.Ordinal)
                .Replace("\r", @"\n", StringComparison.Ordinal)
                .Replace("\n", @"\n", StringComparison.Ordinal)
                .Replace("\u0085", @"\n", StringComparison.Ordinal)
                .Replace("\u2028", @"\n", StringComparison.Ordinal)
                .Replace("\u2029", @"\n", StringComparison.Ordinal));

    private static string WithoutControlCharacters(string value)
    {
        var kept = new StringBuilder(value.Length);
        foreach (var character in value)
        {
            if (!char.IsControl(character) && character is not '\u2028' and not '\u2029')
                kept.Append(character);
        }
        return kept.ToString();
    }

    private static string Fold(string line)
    {
        if (Encoding.UTF8.GetByteCount(line) <= LineOctetLimit)
            return line;
        var folded = new StringBuilder();
        var partOctets = 0;
        var budget = LineOctetLimit;
        foreach (var rune in line.EnumerateRunes())
        {
            var octets = rune.Utf8SequenceLength;
            if (partOctets + octets > budget)
            {
                folded.Append(LineBreak).Append(' ');
                partOctets = 0;
                budget = LineOctetLimit - 1;
            }
            folded.Append(rune.ToString());
            partOctets += octets;
        }
        return folded.ToString();
    }
}
