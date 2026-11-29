using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Hosting.Internal;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.TestSupport.Passkeys;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Security;

public sealed class Fido2PasskeyCeremonyTests : IDisposable
{
    private const string WebBase = "https://www.movie-picker.fr";
    private static readonly Guid ICloud = Guid.Parse("fbfc3007-154e-4ecc-8c0b-6e020557d7bd");

    private readonly SoftwareAuthenticator _authenticator = new(WebBase, ICloud);
    private readonly string _handle = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    private static Fido2PasskeyCeremony Ceremony(string webBase = WebBase, string environment = "Production") =>
        new(
            Options.Create(new MoviePickerOptions { PublicWebBaseUrl = webBase }),
            new HostingEnvironment { EnvironmentName = environment },
            NullLogger<Fido2PasskeyCeremony>.Instance);

    private PasskeyRegistrant Registrant => new(_handle, "lea@example.com", "Léa");

    public void Dispose() => _authenticator.Dispose();

    [Theory]
    [InlineData("https://www.movie-picker.fr", "movie-picker.fr")]
    [InlineData("https://staging.movie-picker.fr/", "staging.movie-picker.fr")]
    [InlineData("http://localhost:5173", "localhost")]
    public void StartRegistration_AsksForADiscoverablePasskeyVerifiedOnTheDevice(string webBase, string rpId)
    {
        var start = Ceremony(webBase).StartRegistration(Registrant, ["AAAA"]);

        var options = JsonNode.Parse(start.Options)!;
        Assert.Equal(rpId, options["rp"]!["id"]!.GetValue<string>());
        Assert.Equal("Movie Picker", options["rp"]!["name"]!.GetValue<string>());
        Assert.Equal(_handle, options["user"]!["id"]!.GetValue<string>());
        Assert.Equal("lea@example.com", options["user"]!["name"]!.GetValue<string>());
        Assert.Equal("Léa", options["user"]!["displayName"]!.GetValue<string>());
        Assert.Equal("required", options["authenticatorSelection"]!["residentKey"]!.GetValue<string>());
        Assert.Equal("required", options["authenticatorSelection"]!["userVerification"]!.GetValue<string>());
        Assert.Equal("none", options["attestation"]!.GetValue<string>());
        Assert.Equal("AAAA", options["excludeCredentials"]![0]!["id"]!.GetValue<string>());
        Assert.Equal(start.Options, start.State);
    }

    [Theory]
    [InlineData("http://localhost:5173")]
    [InlineData("http://localhost:4173")]
    public async Task InDevelopment_WithoutASite_PasskeysWorkOnTheLocalServers(string origin)
    {
        var ceremony = Ceremony(WebBase, Environments.Development);
        var start = ceremony.StartRegistration(Registrant, []);
        using var local = new SoftwareAuthenticator(origin, ICloud);

        var registered = await ceremony.FinishRegistrationAsync(start.State, local.Create(start.Options));

        Assert.Equal("localhost", JsonNode.Parse(start.Options)!["rp"]!["id"]!.GetValue<string>());
        Assert.Equal(local.CredentialIdText, registered.CredentialId);
    }

    [Fact]
    public void InDevelopment_TheConfiguredSiteIsKept()
    {
        var start = Ceremony("https://web.integration.test", Environments.Development).StartRegistration(Registrant, []);

        Assert.Equal("web.integration.test", JsonNode.Parse(start.Options)!["rp"]!["id"]!.GetValue<string>());
    }

    [Fact]
    public async Task FinishRegistration_ReadsTheNewPasskey()
    {
        var ceremony = Ceremony();
        var start = ceremony.StartRegistration(Registrant, []);

        var registered = await ceremony.FinishRegistrationAsync(start.State, _authenticator.Create(start.Options));

        Assert.Equal(_authenticator.CredentialIdText, registered.CredentialId);
        Assert.Equal(ICloud, registered.Aaguid);
        Assert.Equal(0u, registered.SignCount);
        Assert.NotEmpty(registered.PublicKey);
        Assert.Equal(["internal", "hybrid"], registered.Transports);
    }

    [Fact]
    public async Task FinishRegistration_FromAnotherOrigin_IsRejected()
    {
        var ceremony = Ceremony();
        var start = ceremony.StartRegistration(Registrant, []);
        _authenticator.Origin = "https://evil.example";

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => ceremony.FinishRegistrationAsync(start.State, _authenticator.Create(start.Options)));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public async Task FinishRegistration_WithoutUserVerification_IsRejected()
    {
        var ceremony = Ceremony();
        var start = ceremony.StartRegistration(Registrant, []);
        _authenticator.VerifyUser = false;

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => ceremony.FinishRegistrationAsync(start.State, _authenticator.Create(start.Options)));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Theory]
    [InlineData("")]
    [InlineData("garbage")]
    [InlineData("{\"id\":\"x\"}")]
    public async Task FinishRegistration_UnreadableCredential_IsRejected(string credential)
    {
        var ceremony = Ceremony();
        var start = ceremony.StartRegistration(Registrant, []);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => ceremony.FinishRegistrationAsync(start.State, credential));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public void StartAssertion_NamesNoCredentialAndRequiresVerification()
    {
        var start = Ceremony().StartAssertion();

        var options = JsonNode.Parse(start.Options)!;
        Assert.Equal("movie-picker.fr", options["rpId"]!.GetValue<string>());
        Assert.Equal("required", options["userVerification"]!.GetValue<string>());
        Assert.Empty(options["allowCredentials"]?.AsArray() ?? []);
        Assert.Equal(start.Options, start.State);
    }

    [Fact]
    public async Task Assertion_OfARegisteredPasskey_GivesTheNextSignCount()
    {
        var ceremony = Ceremony();
        var registration = ceremony.StartRegistration(Registrant, []);
        var registered = await ceremony.FinishRegistrationAsync(registration.State, _authenticator.Create(registration.Options));
        var start = ceremony.StartAssertion();
        var credential = _authenticator.Get(start.Options);

        var claim = ceremony.ReadAssertion(credential);
        var signCount = await ceremony.FinishAssertionAsync(start.State, credential, registered.PublicKey, registered.SignCount, _handle);

        Assert.Equal(new PasskeyAssertionClaim(registered.CredentialId, _handle), claim);
        Assert.Equal(1u, signCount);
    }

    [Fact]
    public async Task Assertion_WithAnotherUserHandle_IsRejected()
    {
        var ceremony = Ceremony();
        var registration = ceremony.StartRegistration(Registrant, []);
        var registered = await ceremony.FinishRegistrationAsync(registration.State, _authenticator.Create(registration.Options));
        var start = ceremony.StartAssertion();
        var credential = _authenticator.Get(start.Options);
        var otherHandle = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            ceremony.FinishAssertionAsync(start.State, credential, registered.PublicKey, registered.SignCount, otherHandle));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public async Task Assertion_SignedWithAnotherKey_IsRejected()
    {
        var ceremony = Ceremony();
        var registration = ceremony.StartRegistration(Registrant, []);
        var registered = await ceremony.FinishRegistrationAsync(registration.State, _authenticator.Create(registration.Options));
        using var impostor = new SoftwareAuthenticator(WebBase, ICloud);
        impostor.Create(registration.Options);
        var start = ceremony.StartAssertion();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            ceremony.FinishAssertionAsync(start.State, impostor.Get(start.Options), registered.PublicKey, registered.SignCount, _handle));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public async Task Assertion_ForAnotherChallenge_IsRejected()
    {
        var ceremony = Ceremony();
        var registration = ceremony.StartRegistration(Registrant, []);
        var registered = await ceremony.FinishRegistrationAsync(registration.State, _authenticator.Create(registration.Options));
        var first = ceremony.StartAssertion();
        var second = ceremony.StartAssertion();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            ceremony.FinishAssertionAsync(second.State, _authenticator.Get(first.Options), registered.PublicKey, registered.SignCount, _handle));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Theory]
    [InlineData("")]
    [InlineData("garbage")]
    [InlineData("{\"response\":{}}")]
    [InlineData("{\"id\":\"not base64 !\"}")]
    public void ReadAssertion_UnreadableCredential_IsNull(string credential)
    {
        Assert.Null(Ceremony().ReadAssertion(credential));
    }

    [Fact]
    public void ReadAssertion_WithoutUserHandle_HasNone()
    {
        var claim = Ceremony().ReadAssertion("{\"id\":\"AAAA\",\"response\":{}}");

        Assert.Equal(new PasskeyAssertionClaim("AAAA", null), claim);
    }
}
