using System.Globalization;
using System.Text.Json;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed class AccessRehearsal(AccessWorld world, AccessCase entry) : IAsyncDisposable
{
    private readonly AccessFamily _family = AccessFamily.Of(entry);
    private readonly AccessProbe _probe = AccessFamily.Of(entry).ProbeOf(entry);
    private readonly List<AccessScene> _scenes = [];
    private readonly bool _writes = entry.Method != HttpMethod.Get.Method;
    private AccessScene? _shared;

    public async Task<string> PlayAsync(string actorName, string expected)
    {
        var expectsAChange = _writes && expected == AccessCase.Allowed;
        var scene = await SceneAsync(expectsAChange);
        var actor = expectsAChange && _probe.SpendsTheAccount
            ? await world.NewActorAsync(actorName)
            : await scene.ActorAsync(actorName);
        if (_probe.ArrangeActor is { } arrange)
            await arrange(scene, actor);

        using var request = scene.RequestFor(entry, _probe, actor);
        if (expectsAChange || !_writes)
            return await AnswerAsync(actor, request);

        var before = await world.ContentHashesAsync();
        var answer = await AnswerAsync(actor, request);
        var written = (await world.ContentHashesAsync()).Except(before).Select(hash => hash.Split(' ')[0]).ToList();
        if (written.Count > 0)
            return $"{answer} mais écrit dans {string.Join(", ", written)}";
        return answer == AccessCase.Allowed ? AccessCase.WithoutEffect : answer;
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var scene in _scenes)
            await scene.CleanUpAsync();
    }

    private async Task<AccessScene> SceneAsync(bool expectsAChange)
    {
        if (!expectsAChange && _probe is { Arrange: null, ArrangeActor: null })
            return await world.UntouchedSceneAsync(_family);
        return expectsAChange && _probe.SpendsTheScene ? await OpenAsync() : _shared ??= await OpenAsync();
    }

    private async Task<AccessScene> OpenAsync()
    {
        var scene = await _family.OpenSceneAsync(world);
        _scenes.Add(scene);
        if (_probe.Arrange is { } arrange)
            await arrange(scene);
        return scene;
    }

    private async Task<string> AnswerAsync(AccessActor actor, HttpRequestMessage request)
    {
        using var response = await actor.Client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
        var status = ((int)response.StatusCode).ToString(CultureInfo.InvariantCulture);
        if ((int)response.StatusCode < 400 || _probe.ReachedWhenAnswering == status)
            return AccessCase.Allowed;
        return _probe.ReachedWhenAnswering is { } reason && await ReasonOfAsync(response) == reason ? AccessCase.Allowed : status;
    }

    private static async Task<string?> ReasonOfAsync(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        return body.StartsWith('{') && JsonElement.Parse(body).TryGetProperty("reason", out var reason) ? reason.GetString() : null;
    }
}
