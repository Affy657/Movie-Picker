using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class ConfiguredAdminDirectory(IOptions<MoviePickerOptions> options) : IAdminDirectory
{
    private readonly IReadOnlySet<string> _adminUserIds = options.Value.AdminUserIds;

    public IReadOnlyCollection<string> AdminUserIds { get; } = [.. options.Value.AdminUserIds.Order(StringComparer.Ordinal)];

    public bool IsAdmin(string? userId) => !string.IsNullOrEmpty(userId) && _adminUserIds.Contains(userId);

    public static IReadOnlySet<string> ParseIds(string? configured) =>
        (configured ?? string.Empty)
            .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .ToHashSet(StringComparer.Ordinal);
}
