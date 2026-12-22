using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Application.UseCases.GuestAccess;

public static class GuestAccount
{
    public static readonly TimeSpan Retention = TimeSpan.FromDays(90);

    private const int ReturnTokenBytes = 32;

    public static string NewReturnToken() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(ReturnTokenBytes));

    public static string HashReturnToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
}
