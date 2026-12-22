namespace MoviePicker.Api.Application.Ports;

public interface IAdminDirectory
{
    IReadOnlyCollection<string> AdminUserIds { get; }

    bool IsAdmin(string? userId);
}
