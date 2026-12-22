using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public interface IWinnerAnnouncer
{
    Task<QueuedNotification> QueueAsync(
        Event evt,
        string winnerTitle,
        WinnerPickMethod method,
        string? pickedBy,
        CancellationToken ct = default);

    Task SendAsync(IEnumerable<QueuedNotification?> queued);
}
