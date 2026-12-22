using MoviePicker.Api.Application.DTOs;

namespace MoviePicker.Api.Application.UseCases.Popcorn;

public interface IGetPopcornScoresHandler
{
    Task<PopcornScoresResponse> HandleAsync(string userId, CancellationToken ct = default);
}

public interface IRecordPopcornScoreHandler
{
    Task<PopcornScoresResponse> HandleAsync(string userId, RecordPopcornScoreRequest request, CancellationToken ct = default);
}
