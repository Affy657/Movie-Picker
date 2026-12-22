using System.Net.Http.Json;
using System.Text.RegularExpressions;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed partial class AccessScene(AccessWorld world)
{
    private readonly Dictionary<string, string> _ids = new(StringComparer.Ordinal);
    private readonly Dictionary<string, AccessActor> _actors = new(StringComparer.Ordinal);

    public AccessWorld World => world;

    public Func<Task> CleanUpAsync { get; set; } = () => Task.CompletedTask;

    public string this[string name]
    {
        get => _ids[name];
        set => _ids[name] = value;
    }

    public bool Has(string name) => _ids.ContainsKey(name);

    public void SetOwn(string name, string actor, string value) => _ids[OwnKey(name, actor)] = value;

    public string Own(string name, string actor) => _ids[OwnKey(name, actor)];

    public string OwnOrShared(string name, AccessActor actor) =>
        _ids.TryGetValue(OwnKey(name, actor.Name), out var own) ? own : _ids[name];

    public HttpContent? Content { get; set; }

    public void Replace(AccessActor actor) => _actors[actor.Name] = actor;

    public Task<AccessActor> ActorAsync(string name) =>
        _actors.TryGetValue(name, out var actor) ? Task.FromResult(actor) : world.ActorAsync(name);

    public HttpRequestMessage RequestFor(AccessCase entry, AccessProbe probe, AccessActor actor)
    {
        var path = Placeholder().Replace(entry.Path + probe.Query, match =>
        {
            var name = match.Groups[1].Value;
            return Uri.EscapeDataString(probe.OnTheirOwn ? OwnOrShared(name, actor) : _ids[name]);
        });
        var request = new HttpRequestMessage(new HttpMethod(entry.Method), path);
        if (request.Method == HttpMethod.Get)
            return request;

        var body = probe.Body?.Invoke(this, actor) ?? new { };
        request.Content = body as HttpContent ?? JsonContent.Create(body);
        return request;
    }

    private static string OwnKey(string name, string actor) => $"{name} of {actor}";

    [GeneratedRegex(@"\{(\w+)\}")]
    private static partial Regex Placeholder();
}
