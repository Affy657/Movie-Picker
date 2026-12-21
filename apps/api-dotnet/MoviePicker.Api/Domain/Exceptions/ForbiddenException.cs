namespace MoviePicker.Api.Domain.Exceptions;

public sealed class ForbiddenException : MoviePickerException
{
    public ForbiddenException(
        string message,
        string? reason = ErrorCodes.Forbidden,
        IReadOnlyDictionary<string, object?>? parameters = null)
        : base(message, ErrorKind.Forbidden, reason, parameters) { }
}
