namespace MoviePicker.Api.Domain.Exceptions;

public sealed class TooManyRequestsException : MoviePickerException
{
    public TooManyRequestsException(
        string message,
        string? reason = null,
        IReadOnlyDictionary<string, object?>? parameters = null)
        : base(message, ErrorKind.TooManyRequests, reason, parameters) { }
}
