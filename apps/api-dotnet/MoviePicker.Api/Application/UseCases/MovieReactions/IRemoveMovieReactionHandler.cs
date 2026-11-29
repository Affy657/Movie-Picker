using MoviePicker.Api.Application.DTOs;

namespace MoviePicker.Api.Application.UseCases.MovieReactions;

public interface IRemoveMovieReactionHandler
{
    Task HandleAsync(string userId, string slug, string movieId, MovieReactionRequest request, CancellationToken ct = default);
}
