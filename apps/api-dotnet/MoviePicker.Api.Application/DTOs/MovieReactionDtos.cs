using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class MovieReactionRequest
{
    [Required]
    [StringLength(24, MinimumLength = 24)]
    public string ParticipantId { get; init; } = string.Empty;

    [Required]
    [EnumDataType(typeof(MovieReactionKind))]
    public MovieReactionKind? Reaction { get; init; }
}

public sealed record MovieReactionSummaryResponse(
    MovieReactionKind Reaction,
    int Count,
    IReadOnlyList<string> Pseudos,
    bool Mine);
