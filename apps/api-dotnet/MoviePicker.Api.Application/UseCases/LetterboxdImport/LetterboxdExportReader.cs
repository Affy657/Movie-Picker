using System.Globalization;
using System.IO.Compression;
using System.Text;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdExportFile(string Name, byte[] Content);

public sealed record LetterboxdExportFilm(string Title, string Year, int? Rating, DateOnly? WatchedOn);

public sealed record LetterboxdExport(
    IReadOnlyList<LetterboxdExportFilm> Watchlist,
    IReadOnlyList<LetterboxdExportFilm> Watched);

public static class LetterboxdExportReader
{
    public const int MaxFilmsPerList = 20_000;
    private const long MaxCsvBytes = 10_000_000;
    private const long MaxBytesPerRead = 40_000_000;
    private const int MaxColumns = 64;

    private const string WatchlistFile = "watchlist.csv";
    private const string WatchedFile = "watched.csv";
    private const string RatingsFile = "ratings.csv";
    private const string DiaryFile = "diary.csv";

    private static readonly string[] KnownFiles = [WatchlistFile, WatchedFile, RatingsFile, DiaryFile];
    private static readonly string[] IgnoredFolders = ["deleted", "orphaned", "lists", "likes"];

    public static LetterboxdExport Read(IReadOnlyList<LetterboxdExportFile> files)
    {
        var tables = new Dictionary<string, string>(StringComparer.Ordinal);
        var budget = new ReadBudget();
        foreach (var file in files)
        {
            foreach (var (name, text) in CsvFilesOf(file, budget))
                tables[name] = text;
        }

        if (tables.Count == 0)
            throw Errors.LetterboxdExportUnreadable();

        return new LetterboxdExport(
            ReadWatchlist(tables.GetValueOrDefault(WatchlistFile)),
            ReadWatched(
                tables.GetValueOrDefault(WatchedFile),
                tables.GetValueOrDefault(RatingsFile),
                tables.GetValueOrDefault(DiaryFile)));
    }

    private static IEnumerable<(string Name, string Text)> CsvFilesOf(LetterboxdExportFile file, ReadBudget budget)
    {
        if (IsZip(file.Content))
        {
            foreach (var entry in ZipEntriesOf(file.Content, budget))
                yield return entry;
            yield break;
        }

        var name = KnownNameOf(file.Name);
        if (name is not null && file.Content.LongLength <= MaxCsvBytes)
        {
            budget.Spend(file.Content.LongLength);
            yield return (name, Decode(file.Content));
        }
    }

    private static List<(string Name, string Text)> ZipEntriesOf(byte[] content, ReadBudget budget)
    {
        var entries = new List<(string Name, string Text)>();
        try
        {
            using var archive = new ZipArchive(new MemoryStream(content, writable: false), ZipArchiveMode.Read);
            foreach (var entry in archive.Entries)
            {
                var name = KnownNameOf(entry.FullName);
                if (name is null
                    || entry.Length > MaxCsvBytes
                    || InIgnoredFolder(entry.FullName)
                    || entries.Exists(read => read.Name == name))
                    continue;
                if (ReadBounded(entry) is { } bytes)
                {
                    budget.Spend(bytes.LongLength);
                    entries.Add((name, Decode(bytes)));
                }
            }
        }
        catch (InvalidDataException)
        {
            throw Errors.LetterboxdExportUnreadable();
        }

        return entries;
    }

    private static byte[]? ReadBounded(ZipArchiveEntry entry)
    {
        using var stream = entry.Open();
        using var buffer = new MemoryStream();
        var chunk = new byte[81_920];
        int read;
        while ((read = stream.Read(chunk, 0, chunk.Length)) > 0)
        {
            if (buffer.Length + read > MaxCsvBytes)
                return null;
            buffer.Write(chunk, 0, read);
        }

        return buffer.ToArray();
    }

    private static bool IsZip(byte[] content) =>
        content.Length >= 4 && content[0] == 0x50 && content[1] == 0x4B && content[2] == 0x03 && content[3] == 0x04;

    private static string? KnownNameOf(string path)
    {
        var fileName = path.Replace('\\', '/').Split('/')[^1].ToLowerInvariant();
        return Array.Find(KnownFiles, known => known == fileName);
    }

    private static bool InIgnoredFolder(string path)
    {
        var segments = path.Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries);
        return segments[..^1].Any(segment => IgnoredFolders.Contains(segment, StringComparer.OrdinalIgnoreCase));
    }

    private static string Decode(byte[] content) => new UTF8Encoding(false).GetString(content).TrimStart('﻿');

    private static List<LetterboxdExportFilm> ReadWatchlist(string? table) =>
        [.. FilmsOf(table).Select(row => new LetterboxdExportFilm(row.Title, row.Year, null, null)).Take(MaxFilmsPerList)];

    private static List<LetterboxdExportFilm> ReadWatched(
        string? watched,
        string? ratings,
        string? diary)
    {
        var films = new Dictionary<(string, string), MergedFilm>();
        foreach (var row in FilmsOf(watched))
            if (Merge(films, row) is { } film)
                film.MarkedOn ??= row.Date;
        foreach (var row in FilmsOf(ratings))
            if (Merge(films, row) is { } film)
                film.Rating = row.Rating;
        foreach (var row in FilmsOf(diary))
        {
            if (Merge(films, row) is not { } film)
                continue;
            var day = row.WatchedDate ?? row.Date;
            if (day is { } watchedOn && (film.LatestViewing is null || watchedOn > film.LatestViewing))
            {
                film.LatestViewing = watchedOn;
                film.DiaryRating = row.Rating ?? film.DiaryRating;
            }
        }

        return [.. films.Values
            .Select(film => new LetterboxdExportFilm(
                film.Title,
                film.Year,
                film.Rating ?? film.DiaryRating,
                film.LatestViewing ?? film.MarkedOn))];
    }

    private static MergedFilm? Merge(Dictionary<(string, string), MergedFilm> films, ExportRow row)
    {
        var key = (row.Title.ToLowerInvariant(), row.Year);
        if (films.TryGetValue(key, out var known))
            return known;
        if (films.Count >= MaxFilmsPerList)
            return null;
        var film = new MergedFilm(row.Title, row.Year);
        films[key] = film;
        return film;
    }

    private static IEnumerable<ExportRow> FilmsOf(string? table)
    {
        if (table is null)
            yield break;

        Columns? columns = null;
        foreach (var record in ParseCsv(table))
        {
            if (columns is null)
            {
                columns = Columns.Of(record);
                continue;
            }

            var title = columns.Title.In(record).Trim();
            if (title.Length == 0)
                continue;
            yield return new ExportRow(
                title,
                columns.Year.In(record).Trim(),
                DayOf(columns.Date.In(record)),
                DayOf(columns.WatchedDate.In(record)),
                HalfStarsOf(columns.Rating.In(record)));
        }
    }

    private static DateOnly? DayOf(string? value) =>
        DateOnly.TryParseExact(value?.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day)
            ? day
            : null;

    private static int? HalfStarsOf(string? value)
    {
        if (!double.TryParse(value?.Trim(), NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var stars))
            return null;
        var halfStars = (int)Math.Round(stars * 2);
        return halfStars is >= 1 and <= 10 ? halfStars : null;
    }

    private static IEnumerable<List<string>> ParseCsv(string text)
    {
        var record = new List<string>();
        var field = new StringBuilder();
        var quoted = false;
        var index = 0;
        while (index < text.Length)
        {
            var c = text[index];
            var escapedQuote = quoted && c == '"' && index + 1 < text.Length && text[index + 1] == '"';
            if (escapedQuote)
                field.Append('"');
            else if (c == '"')
                quoted = !quoted;
            else if (quoted || (c != ',' && c != '\n' && c != '\r'))
                field.Append(c);
            else if (c == ',')
                EndField(record, field);
            else if (c == '\n')
            {
                EndField(record, field);
                yield return record;
                record = [];
            }

            index += escapedQuote ? 2 : 1;
        }

        if (field.Length > 0 || record.Count > 0)
        {
            EndField(record, field);
            yield return record;
        }
    }

    private static void EndField(List<string> record, StringBuilder field)
    {
        if (record.Count < MaxColumns)
            record.Add(field.ToString());
        field.Clear();
    }

    private sealed class ReadBudget
    {
        private long _spent;

        public void Spend(long bytes)
        {
            _spent += bytes;
            if (_spent > MaxBytesPerRead)
                throw Errors.LetterboxdExportUnreadable();
        }
    }

    private readonly record struct Column(int Index)
    {
        public string In(List<string> record) =>
            Index >= 0 && Index < record.Count ? record[Index] : string.Empty;
    }

    private sealed record Columns(Column Title, Column Year, Column Date, Column WatchedDate, Column Rating)
    {
        public static Columns Of(List<string> header)
        {
            var names = header.ConvertAll(name => name.Trim().ToLowerInvariant());
            return new Columns(
                new Column(names.IndexOf("name")),
                new Column(names.IndexOf("year")),
                new Column(names.IndexOf("date")),
                new Column(names.IndexOf("watched date")),
                new Column(names.IndexOf("rating")));
        }
    }

    private sealed record ExportRow(string Title, string Year, DateOnly? Date, DateOnly? WatchedDate, int? Rating);

    private sealed class MergedFilm(string title, string year)
    {
        public string Title { get; } = title;
        public string Year { get; } = year;
        public DateOnly? MarkedOn { get; set; }
        public DateOnly? LatestViewing { get; set; }
        public int? Rating { get; set; }
        public int? DiaryRating { get; set; }
    }
}
