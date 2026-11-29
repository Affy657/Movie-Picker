using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Application.DTOs;

public sealed class TriggerWarningsResponse
{
    public IReadOnlyList<TriggerWarning> Warnings { get; init; } = Array.Empty<TriggerWarning>();
}
