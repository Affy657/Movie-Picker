using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.SeenMarks;

public interface IWatchedSeenMarks
{
    Task MarkProposalAsync(Event night, Movie movie, CancellationToken ct = default);

    Task MarkNewcomerAsync(Event night, Participant newcomer, CancellationToken ct = default);
}
