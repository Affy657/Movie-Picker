using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Routing;
using Xunit;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

public sealed partial class AccessMatrixTests(AccessWorld world) : IClassFixture<AccessWorld>
{
    public static TheoryData<string> Keys => [.. AccessMatrixDocument.Read().Select(entry => entry.Key)];

    [Fact]
    public void EveryRouteOfTheApi_HasItsLineInTheMatrix_AndNoLineOutlivesItsRoute()
    {
        var served = world.Endpoints.SelectMany(RoutesOf).ToHashSet(StringComparer.Ordinal);
        var described = AccessMatrixDocument.Read().Select(entry => entry.Route).ToHashSet(StringComparer.Ordinal);

        var withoutLine = served.Except(described).Select(route => $"docs/access-matrix.md has no line for {route}");
        var withoutRoute = described.Except(served).Select(route => $"docs/access-matrix.md describes {route}, which the API does not serve");
        Assert.Empty(withoutLine.Concat(withoutRoute));
    }

    [Fact]
    public void EveryProbe_ServesALineOfTheMatrix()
    {
        var keys = AccessMatrixDocument.Read().Select(entry => entry.Key).ToHashSet(StringComparer.Ordinal);

        Assert.Empty(AccessFamily.All.SelectMany(family => family.Probes.Keys).Except(keys));
    }

    [Theory]
    [MemberData(nameof(Keys))]
    public async Task EachRole_GetsTheAnswerWrittenInTheMatrix(string key)
    {
        var entry = AccessMatrixDocument.Read().Single(candidate => candidate.Key == key);

        var surprises = new List<string>();
        await using var rehearsal = new AccessRehearsal(world, entry);
        foreach (var (actor, expected) in entry.Verdicts)
        {
            var observed = await rehearsal.PlayAsync(actor, expected);
            if (observed != expected)
                surprises.Add($"{actor}: the matrix says \"{expected}\", the API answered \"{observed}\"");
        }

        Assert.True(surprises.Count == 0, $"{key}\n{string.Join('\n', surprises)}");
    }

    private static IEnumerable<string> RoutesOf(RouteEndpoint endpoint)
    {
        var path = "/" + RouteConstraint().Replace(endpoint.RoutePattern.RawText ?? string.Empty, "{$1}").Trim('/');
        var methods = endpoint.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? [];
        return methods.Select(method => $"{method} {path}");
    }

    [GeneratedRegex(@"\{(\w+):(?:[^{}]|\{\{|\}\}|\{[^{}]*\})*\}")]
    private static partial Regex RouteConstraint();
}
