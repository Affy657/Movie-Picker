using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using MsOptions = Microsoft.Extensions.Options.Options;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

internal sealed class PasskeyTestKit
{
    public const string UserId = "507f1f77bcf86cd799439011";
    public const string Password = "abcd1234";
    public const string PasswordHash = "HASHED";
    public const string Handle = "user-handle-1";
    public const string ICloudAaguid = "fbfc3007-154e-4ecc-8c0b-6e020557d7bd";
    public const string ChromeOnWindows =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    public MovableClock Clock { get; } = new(new DateTimeOffset(2026, 11, 29, 12, 0, 0, TimeSpan.Zero));
    public InMemoryUserRepository Users { get; } = new();
    public Mock<IPasswordHasher> Hasher { get; } = new();
    public Mock<IEmailVerificationMailer> Mailer { get; } = new();
    public Mock<IAdminAlerts> AdminAlerts { get; } = new();
    public InMemoryRateLimitCounterStore Counters { get; }
    public DataProtectionSecretSealer Sealer { get; }
    public FakePasskeyCeremony Ceremony { get; } = new();
    public PasskeyCeremonyTokens Tokens { get; }
    public HashSet<string> AdminIds { get; } = new(StringComparer.Ordinal);
    public InMemoryAdminAuditRepository Audit { get; } = new();
    public Mock<IEmailSender> Email { get; } = new();
    public RecordingSecurityAlerts Alerts { get; } = new();
    public CapturingLogger<AdminPasskeyChanges> AdminPasskeysLog { get; } = new();

    public PasskeyTestKit()
    {
        Counters = new InMemoryRateLimitCounterStore(Clock);
        Sealer = new DataProtectionSecretSealer(new EphemeralDataProtectionProvider(), Clock);
        Tokens = new PasskeyCeremonyTokens(Sealer, Counters, Clock);
        Hasher.Setup(h => h.Verify(It.IsAny<string>(), It.IsAny<string>())).Returns(PasswordVerification.Failed);
        Hasher.Setup(h => h.Verify(PasswordHash, Password)).Returns(PasswordVerification.Success);
    }

    public PasskeyRegistrationHandler Registration() =>
        new(Users, Hasher.Object, Ceremony, Tokens, AdminPasskeys(), Alerts, Clock, NullLogger<PasskeyRegistrationHandler>.Instance);

    public AdminPasskeyChanges AdminPasskeys() =>
        new(
            new ListedAdmins(AdminIds),
            new AdminAuditJournal(Audit, new InMemoryUnitOfWork(), Clock, NullLogger<AdminAuditJournal>.Instance),
            Email.Object,
            MsOptions.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://www.movie-picker.fr" }),
            AdminPasskeysLog);

    public PasskeySignInHandler SignIn() =>
        new(Users, Ceremony, Tokens, Clock, NullLogger<PasskeySignInHandler>.Instance);

    public PasskeySignUpHandler SignUp() =>
        new(Users, Ceremony, Tokens, Mailer.Object, AdminAlerts.Object, Clock, NullLogger<PasskeySignUpHandler>.Instance);

    public ManagePasskeysHandler Manage() =>
        new(Users, AdminPasskeys(), Alerts, Clock, NullLogger<ManagePasskeysHandler>.Instance);

    public Task<User> AddUserAsync(
        bool withPassword = true,
        IReadOnlyList<Passkey>? passkeys = null,
        string? userHandle = null,
        string id = UserId,
        string email = "lea@example.com") =>
        Users.AddAsync(new User
        {
            Id = id,
            Email = email,
            DisplayName = "Léa",
            Handle = "lea" + id[^4..],
            PasswordHash = withPassword ? PasswordHash : string.Empty,
            Passkeys = passkeys ?? [],
            PasskeyUserHandle = userHandle ?? (passkeys is { Count: > 0 } ? Handle : null),
            CreatedAt = Clock.GetUtcNow(),
            UpdatedAt = Clock.GetUtcNow()
        });

    public Passkey StoredPasskey(string id = "pk1", string credentialId = "cred-1", uint signCount = 4) => new()
    {
        Id = id,
        CredentialId = credentialId,
        PublicKey = [7, 7, 7],
        SignCount = signCount,
        Aaguid = Guid.Parse(ICloudAaguid),
        Authenticator = PasskeyAuthenticator.ICloudKeychain,
        CreatedAt = Clock.GetUtcNow().AddDays(-3)
    };

    public async Task<User> StoredUserAsync(string id = UserId) => (await Users.GetByIdAsync(id))!;
}

internal sealed class ListedAdmins(HashSet<string> ids) : IAdminDirectory
{
    public IReadOnlyCollection<string> AdminUserIds => ids;

    public bool IsAdmin(string? userId) => userId is not null && ids.Contains(userId);
}

internal sealed class FakePasskeyCeremony : IPasskeyCeremony
{
    public const string RegistrationState = "registration-state";
    public const string AssertionState = "assertion-state";

    public PasskeyRegistrant? LastRegistrant { get; private set; }
    public IReadOnlyList<string> LastExcluded { get; private set; } = [];
    public string? LastFinishedState { get; private set; }

    public PasskeyCeremonyStart StartRegistration(PasskeyRegistrant registrant, IReadOnlyList<string> excludedCredentialIds)
    {
        LastRegistrant = registrant;
        LastExcluded = excludedCredentialIds;
        return new PasskeyCeremonyStart("{\"create\":\"" + registrant.UserHandle + "\"}", RegistrationState);
    }

    public Task<RegisteredPasskey> FinishRegistrationAsync(string state, string credential, CancellationToken ct = default)
    {
        LastFinishedState = state;
        var parts = credential.Split('|');
        if (state != RegistrationState || parts.Length != 2)
            throw Errors.PasskeyRejected();
        return Task.FromResult(new RegisteredPasskey(parts[0], [1, 2, 3], 0, Guid.Parse(parts[1]), ["internal", "hybrid"]));
    }

    public PasskeyCeremonyStart StartAssertion() => new("{\"get\":true}", AssertionState);

    public PasskeyAssertionClaim? ReadAssertion(string credential)
    {
        var parts = credential.Split('|');
        return parts.Length >= 2 ? new PasskeyAssertionClaim(parts[0], parts[1]) : null;
    }

    public Task<uint> FinishAssertionAsync(
        string state,
        string credential,
        byte[] storedPublicKey,
        uint storedSignCount,
        string userHandle,
        CancellationToken ct = default)
    {
        LastFinishedState = state;
        var parts = credential.Split('|');
        if (state != AssertionState || parts[1] != userHandle || parts.Length > 2)
            throw Errors.PasskeyRejected();
        return Task.FromResult(storedSignCount + 1);
    }
}
