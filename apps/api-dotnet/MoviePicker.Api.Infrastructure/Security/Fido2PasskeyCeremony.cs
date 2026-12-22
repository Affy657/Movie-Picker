using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text.Json;
using Fido2NetLib;
using Fido2NetLib.Objects;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class Fido2PasskeyCeremony : IPasskeyCeremony
{
    private const string RelyingPartyName = "Movie Picker";
    private const uint CeremonyTimeoutMs = 300_000;

    private static readonly Dictionary<AuthenticatorTransport, string> TransportNames = new()
    {
        [AuthenticatorTransport.Usb] = "usb",
        [AuthenticatorTransport.Nfc] = "nfc",
        [AuthenticatorTransport.Ble] = "ble",
        [AuthenticatorTransport.SmartCard] = "smart-card",
        [AuthenticatorTransport.Hybrid] = "hybrid",
        [AuthenticatorTransport.Internal] = "internal"
    };

    private static readonly string DefaultSite = new MoviePickerOptions().ResolvedWebBaseUrl();

    private static readonly string[] LocalDevelopmentOrigins = ["http://localhost:5173", "http://localhost:4173"];

    private readonly Fido2 _fido2;
    private readonly ILogger<Fido2PasskeyCeremony> _logger;

    public Fido2PasskeyCeremony(
        IOptions<MoviePickerOptions> options,
        IHostEnvironment environment,
        ILogger<Fido2PasskeyCeremony> logger)
    {
        _logger = logger;
        var webBase = options.Value.ResolvedWebBaseUrl();
        var (rpId, origins) = environment.IsDevelopment() && webBase == DefaultSite
            ? ("localhost", new HashSet<string>(LocalDevelopmentOrigins, StringComparer.Ordinal))
            : SiteRelyingParty(new Uri(webBase));
        _fido2 = new Fido2(
            new Fido2Configuration
            {
                RPID = rpId,
                RPName = RelyingPartyName,
                Origins = origins,
                Timeout = CeremonyTimeoutMs
            },
            null);
    }

    public PasskeyCeremonyStart StartRegistration(PasskeyRegistrant registrant, IReadOnlyList<string> excludedCredentialIds)
    {
        var options = _fido2.RequestNewCredential(new RequestNewCredentialParams
        {
            User = new Fido2User
            {
                Id = Base64Url.DecodeFromChars(registrant.UserHandle),
                Name = registrant.Email,
                DisplayName = registrant.DisplayName
            },
            ExcludeCredentials = excludedCredentialIds
                .Select(id => new PublicKeyCredentialDescriptor(Base64Url.DecodeFromChars(id)))
                .ToList(),
            AuthenticatorSelection = new AuthenticatorSelection
            {
                ResidentKey = ResidentKeyRequirement.Required,
                UserVerification = UserVerificationRequirement.Required
            },
            AttestationPreference = AttestationConveyancePreference.None
        });
        var json = options.ToJson();
        return new PasskeyCeremonyStart(json, json);
    }

    public async Task<RegisteredPasskey> FinishRegistrationAsync(string state, string credential, CancellationToken ct = default)
    {
        string reason;
        try
        {
            var registered = await _fido2.MakeNewCredentialAsync(
                new MakeNewCredentialParams
                {
                    AttestationResponse = Deserialize<AuthenticatorAttestationRawResponse>(credential),
                    OriginalOptions = CredentialCreateOptions.FromJson(state),
                    IsCredentialIdUniqueToUserCallback = (_, _) => Task.FromResult(true)
                },
                ct);
            return new RegisteredPasskey(
                Base64Url.EncodeToString(registered.Id),
                registered.PublicKey,
                registered.SignCount,
                registered.AaGuid,
                (registered.Transports ?? []).Select(t => TransportNames[t]).ToList());
        }
        catch (Exception ex) when (IsRejection(ex))
        {
            reason = Describe(ex);
        }
        _logger.LogInformation("Passkey registration rejected: {Reason}", reason);
        throw Errors.PasskeyRejected();
    }

    public PasskeyCeremonyStart StartAssertion()
    {
        var options = _fido2.GetAssertionOptions(new GetAssertionOptionsParams
        {
            AllowedCredentials = [],
            UserVerification = UserVerificationRequirement.Required
        });
        var json = options.ToJson();
        return new PasskeyCeremonyStart(json, json);
    }

    public PasskeyAssertionClaim? ReadAssertion(string credential)
    {
        try
        {
            using var document = JsonDocument.Parse(credential);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object
                || !root.TryGetProperty("id", out var id)
                || id.ValueKind != JsonValueKind.String)
                return null;
            string? userHandle = null;
            if (root.TryGetProperty("response", out var response)
                && response.ValueKind == JsonValueKind.Object
                && response.TryGetProperty("userHandle", out var handle)
                && handle.ValueKind == JsonValueKind.String)
                userHandle = Canonical(handle.GetString()!);
            return new PasskeyAssertionClaim(Canonical(id.GetString()!), userHandle);
        }
        catch (Exception ex) when (ex is JsonException or FormatException)
        {
            return null;
        }
    }

    public async Task<uint> FinishAssertionAsync(
        string state,
        string credential,
        byte[] storedPublicKey,
        uint storedSignCount,
        string userHandle,
        CancellationToken ct = default)
    {
        string reason;
        try
        {
            var expectedHandle = Base64Url.DecodeFromChars(userHandle);
            var result = await _fido2.MakeAssertionAsync(
                new MakeAssertionParams
                {
                    AssertionResponse = Deserialize<AuthenticatorAssertionRawResponse>(credential),
                    OriginalOptions = AssertionOptions.FromJson(state),
                    StoredPublicKey = storedPublicKey,
                    StoredSignatureCounter = storedSignCount,
                    IsUserHandleOwnerOfCredentialIdCallback = (args, _) =>
                        Task.FromResult(CryptographicOperations.FixedTimeEquals(args.UserHandle, expectedHandle))
                },
                ct);
            return result.SignCount;
        }
        catch (Exception ex) when (IsRejection(ex))
        {
            reason = Describe(ex);
        }
        _logger.LogInformation("Passkey assertion rejected: {Reason}", reason);
        throw Errors.PasskeyRejected();
    }

    private static (string RpId, HashSet<string> Origins) SiteRelyingParty(Uri site)
    {
        var rpId = RelyingPartyId(site.Host);
        var origins = new HashSet<string>(StringComparer.Ordinal) { site.GetLeftPart(UriPartial.Authority) };
        if (!string.Equals(rpId, site.Host, StringComparison.Ordinal))
            origins.Add($"{site.Scheme}://{rpId}");
        return (rpId, origins);
    }

    private static string RelyingPartyId(string host) =>
        host.StartsWith("www.", StringComparison.OrdinalIgnoreCase) ? host[4..] : host;

    private static string Canonical(string base64Url) => Base64Url.EncodeToString(Base64Url.DecodeFromChars(base64Url));

    private static T Deserialize<T>(string json) where T : class =>
        JsonSerializer.Deserialize<T>(json) ?? throw new JsonException("Empty credential.");

    private static bool IsRejection(Exception ex) =>
        ex is Fido2VerificationException or JsonException or FormatException or ArgumentException;

    private static string Describe(Exception ex) =>
        ex is Fido2VerificationException fido ? fido.Code.ToString() : ex.GetType().Name;
}
