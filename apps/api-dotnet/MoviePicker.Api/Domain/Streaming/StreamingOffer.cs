namespace MoviePicker.Api.Domain.Streaming;

public sealed record StreamingOffer(
    string ServiceId,
    StreamingOfferKind Kind,
    string Url,
    string? AddonId,
    decimal? Price,
    string? Currency);
