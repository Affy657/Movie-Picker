using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Notifications;

public static class NotificationFailures
{
    public const string Timeout = "timeout";
    public const string Conflict = "conflict";
    public const string Unreachable = "unreachable";
    public const string Unexpected = "unexpected";

    public static IReadOnlyList<string> All { get; } = [Timeout, Conflict, Unreachable, Unexpected];

    public static string CodeOf(Exception failure)
    {
        for (var cause = failure; cause is not null; cause = cause.InnerException)
        {
            switch (cause)
            {
                case TimeoutException:
                    return Timeout;
                case ConflictException:
                    return Conflict;
                case IOException or HttpRequestException:
                    return Unreachable;
            }
        }
        return Unexpected;
    }
}
