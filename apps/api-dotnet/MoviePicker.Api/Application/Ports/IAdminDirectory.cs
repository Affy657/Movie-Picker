namespace MoviePicker.Api.Application.Ports;

public interface IAdminDirectory
{
    bool IsAdmin(string? userId);
}
