using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public interface IEmailVerificationMailer
{
    Task<EmailVerificationSending> SendAsync(User user, string? locale, CancellationToken ct = default);

    Task<EmailVerificationSending> SendToEarlyMemberAsync(User user, CancellationToken ct = default);

    Task<EmailVerificationSending> SendToPendingAddressAsync(User user, bool again, string? locale, CancellationToken ct = default);
}
