using System.Net.Sockets;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Notifications;

public static class NotificationFailures
{
    public const string Timeout = "timeout";
    public const string Conflict = "conflict";
    public const string Unreachable = "unreachable";
    public const string Unexpected = "unexpected";

    private const string TimeoutTypeSuffix = nameof(TimeoutException);
    private const string LostConnectionTypeSuffix = "ConnectionException";

    public static IReadOnlyList<string> All { get; } = [Timeout, Conflict, Unreachable, Unexpected];

    public static string CodeOf(Exception failure)
    {
        for (var cause = failure; cause is not null; cause = cause.InnerException)
        {
            if (cause is ConflictException)
                return Conflict;
            if (cause is IOException or HttpRequestException or SocketException || IsNamed(cause, LostConnectionTypeSuffix))
                return Unreachable;
            if (IsNamed(cause, TimeoutTypeSuffix))
                return Timeout;
        }
        return Unexpected;
    }

    private static bool IsNamed(Exception cause, string suffix)
    {
        for (var type = cause.GetType(); type is not null; type = type.BaseType)
        {
            if (type.Name.EndsWith(suffix, StringComparison.Ordinal))
                return true;
        }
        return false;
    }
}
