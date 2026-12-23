namespace MoviePicker.Api.Application.Ports;

public interface ILetterboxdImportDispatcher
{
    Task DispatchAsync(string importId, int step, TimeSpan delay, CancellationToken ct = default);
}
