using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Popcorn;

public sealed class RecordPopcornScoreHandler(
    IUserRepository users,
    IGetPopcornScoresHandler scores,
    TimeProvider clock) : IRecordPopcornScoreHandler
{
    public async Task<PopcornScoresResponse> HandleAsync(string userId, RecordPopcornScoreRequest request, CancellationToken ct = default)
    {
        if (!PopcornScore.IsPlausible(request.Score, request.Seconds))
            throw Errors.PopcornScoreImplausible();

        await users.RequireAccountAsync(userId, ct);
        var thisWeek = PopcornScore.WeekOf(clock.GetUtcNow());
        var week = request.Week == thisWeek ? thisWeek : null;
        await users.RecordPopcornScoreAsync(userId, request.Score, week, ct);
        return await scores.HandleAsync(userId, ct);
    }
}
