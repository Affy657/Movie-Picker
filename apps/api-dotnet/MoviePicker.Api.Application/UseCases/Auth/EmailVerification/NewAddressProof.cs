using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public static class NewAddressProof
{
    public static string Of(string plainToken, string address) =>
        PasswordResetTokenFactory.Hash($"{plainToken}:{address.Trim().ToLowerInvariant()}");

    public static bool Matches(string? proof, string plainToken, string? address) =>
        proof is not null && !string.IsNullOrWhiteSpace(address) && proof == Of(plainToken, address);
}
