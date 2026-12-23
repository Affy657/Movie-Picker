namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class AccessMatrixDocument
{
    private const string FamilyHeading = "## ";
    private const string RouteColumn = "Route";
    private const string VariantColumn = "Cas";

    private static readonly Lazy<IReadOnlyList<AccessCase>> Cases = new(() =>
        Parse(File.ReadAllLines(Path.Combine(AppContext.BaseDirectory, "access-matrix.md"))));

    public static IReadOnlyList<AccessCase> Read() => Cases.Value;

    public static IReadOnlyList<AccessCase> Parse(IEnumerable<string> lines)
    {
        var cases = new List<AccessCase>();
        var family = string.Empty;
        string[] columns = [];
        foreach (var line in lines)
        {
            if (line.StartsWith(FamilyHeading, StringComparison.Ordinal))
            {
                family = line[FamilyHeading.Length..].Trim();
                columns = [];
                continue;
            }

            var cells = CellsOf(line);
            if (cells.Length == 0)
                columns = [];
            else if (columns.Length == 0)
                columns = cells;
            else if (columns[0] == RouteColumn && !IsSeparator(cells))
                cases.Add(CaseOf(family, columns, cells));
        }

        return cases;
    }

    private static string[] CellsOf(string line) =>
        line.StartsWith('|')
            ? [.. line.Trim().Trim('|').Split('|').Select(cell => cell.Trim().Trim('`'))]
            : [];

    private static bool IsSeparator(string[] cells) => cells.All(cell => cell.Trim(':', '-').Length == 0);

    private static AccessCase CaseOf(string family, string[] columns, string[] cells)
    {
        if (cells.Length != columns.Length)
            throw new FormatException($"The access matrix row of {cells[0]} has {cells.Length} cells for {columns.Length} columns.");

        var named = columns.Zip(cells).ToDictionary(pair => pair.First, pair => pair.Second, StringComparer.Ordinal);
        var route = named[RouteColumn].Split(' ', 2);
        return new AccessCase(
            family,
            route[0],
            route[1],
            named[VariantColumn],
            named.Where(pair => pair.Key is not (RouteColumn or VariantColumn)).ToDictionary(StringComparer.Ordinal));
    }
}
