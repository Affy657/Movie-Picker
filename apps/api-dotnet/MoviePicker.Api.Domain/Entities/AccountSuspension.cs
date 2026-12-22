using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Domain.Entities;

public sealed record AccountSuspension(DateTimeOffset Since, ModerationRule? Rule);
