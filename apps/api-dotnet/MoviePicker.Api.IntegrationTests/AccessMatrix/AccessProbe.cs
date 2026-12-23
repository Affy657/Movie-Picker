namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed record AccessProbe
{
    public static readonly AccessProbe Plain = new();

    public string Query { get; init; } = string.Empty;

    public Func<AccessScene, AccessActor, object>? Body { get; init; }

    public Func<AccessScene, Task>? Arrange { get; init; }

    public Func<AccessScene, AccessActor, Task>? ArrangeActor { get; init; }

    public bool OnTheirOwn { get; init; }

    public bool SpendsTheScene { get; init; }

    public bool SpendsTheAccount { get; init; }

    public string? ReachedWhenAnswering { get; init; }
}
