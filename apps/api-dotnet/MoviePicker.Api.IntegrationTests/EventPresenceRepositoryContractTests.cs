using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class EventPresenceRepositoryContractTests : IClassFixture<MoviePickerApplicationFactory>
{
    private static readonly DateTimeOffset Now = new(2026, 11, 16, 20, 0, 0, TimeSpan.Zero);

    private readonly MoviePickerApplicationFactory _factory;

    public EventPresenceRepositoryContractTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private static string NewId() => ObjectId.GenerateNewId().ToString();

    private async Task WithRepositoryAsync(Func<IEventPresenceRepository, Task> act)
    {
        using var scope = _factory.Services.CreateScope();
        await act(scope.ServiceProvider.GetRequiredService<IEventPresenceRepository>());
    }

    [Fact]
    public async Task Touch_ListsTheParticipantUntilThePresenceExpires()
    {
        var eventId = NewId();
        var participantId = NewId();

        await WithRepositoryAsync(async presence =>
        {
            await presence.TouchAsync(eventId, participantId, Now.AddSeconds(30));

            Assert.Equal(
                [new ParticipantPresence(participantId, Proposing: false)],
                (await presence.ReadActiveAsync(eventId, Now)).Participants);
            Assert.Empty((await presence.ReadActiveAsync(eventId, Now.AddSeconds(31))).Participants);
        });
    }

    [Fact]
    public async Task SetProposing_ThenTouch_KeepsTheParticipantProposing()
    {
        var eventId = NewId();
        var participantId = NewId();

        await WithRepositoryAsync(async presence =>
        {
            await presence.SetProposingAsync(eventId, participantId, Now.AddSeconds(30), Now.AddSeconds(30));
            await presence.TouchAsync(eventId, participantId, Now.AddSeconds(40));

            Assert.Equal(
                [new ParticipantPresence(participantId, Proposing: true)],
                (await presence.ReadActiveAsync(eventId, Now.AddSeconds(10))).Participants);
        });
    }

    [Fact]
    public async Task ProposingSignalPastItsDeadline_ReadsAsPresentButNotProposing()
    {
        var eventId = NewId();
        var participantId = NewId();

        await WithRepositoryAsync(async presence =>
        {
            await presence.SetProposingAsync(eventId, participantId, Now.AddSeconds(60), Now.AddSeconds(30));

            Assert.Equal(
                [new ParticipantPresence(participantId, Proposing: false)],
                (await presence.ReadActiveAsync(eventId, Now.AddSeconds(45))).Participants);
        });
    }

    [Fact]
    public async Task SetProposingOff_ClearsTheSignal()
    {
        var eventId = NewId();
        var participantId = NewId();

        await WithRepositoryAsync(async presence =>
        {
            await presence.SetProposingAsync(eventId, participantId, Now.AddSeconds(30), Now.AddSeconds(30));
            await presence.SetProposingAsync(eventId, participantId, Now.AddSeconds(30), null);

            Assert.False(Assert.Single((await presence.ReadActiveAsync(eventId, Now)).Participants).Proposing);
        });
    }

    [Fact]
    public async Task ReadActive_OnlyReturnsTheRequestedEvent_InParticipantOrder()
    {
        var eventId = NewId();
        var otherEventId = NewId();
        var first = "a" + NewId()[1..];
        var second = "b" + NewId()[1..];

        await WithRepositoryAsync(async presence =>
        {
            await presence.TouchAsync(eventId, second, Now.AddSeconds(30));
            await presence.TouchAsync(eventId, first, Now.AddSeconds(30));
            await presence.TouchAsync(otherEventId, NewId(), Now.AddSeconds(30));

            Assert.Equal(
                [first, second],
                ((await presence.ReadActiveAsync(eventId, Now)).Participants).Select(p => p.ParticipantId));
        });
    }

    [Fact]
    public async Task ReadActive_ChangesAtTheEarliestPresenceOrProposingDeadline()
    {
        var eventId = NewId();

        await WithRepositoryAsync(async presence =>
        {
            await presence.TouchAsync(eventId, NewId(), Now.AddSeconds(30));
            await presence.SetProposingAsync(eventId, NewId(), Now.AddSeconds(40), Now.AddSeconds(20));

            Assert.Equal(Now.AddSeconds(20), (await presence.ReadActiveAsync(eventId, Now)).ChangesAt);
            Assert.Equal(Now.AddSeconds(30), (await presence.ReadActiveAsync(eventId, Now.AddSeconds(25))).ChangesAt);
        });
    }

    [Fact]
    public async Task ReadActive_WithNobodyPresent_NeverChanges()
    {
        var snapshot = await ReadAsync(NewId());

        Assert.Empty(snapshot.Participants);
        Assert.Null(snapshot.ChangesAt);
    }

    private async Task<PresenceSnapshot> ReadAsync(string eventId)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<IEventPresenceRepository>().ReadActiveAsync(eventId, Now);
    }
}
