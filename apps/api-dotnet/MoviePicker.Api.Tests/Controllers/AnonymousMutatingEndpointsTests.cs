using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class AnonymousMutatingEndpointsTests
{
    private static readonly Type[] MutatingVerbs =
    [
        typeof(HttpPostAttribute),
        typeof(HttpPutAttribute),
        typeof(HttpPatchAttribute),
        typeof(HttpDeleteAttribute)
    ];

    private static readonly string[] PublicAccountActions =
    [
        "AuthController.ConfirmEmailVerification",
        "AuthController.ConfirmPasswordReset",
        "AuthController.Login",
        "AuthController.Register",
        "AuthController.RequestPasswordReset",
        "AuthController.VerifyPasswordReset",
        "AuthController.VerifyTwoFactor",
        "PasskeyAuthController.SignIn",
        "PasskeyAuthController.SignUp",
        "PasskeyAuthController.StartSignIn",
        "PasskeyAuthController.StartSignUp"
    ];

    private static readonly string[] HostOnlyActions =
    [
        "EventsController.AnnounceWheelWinner",
        "EventsController.Close",
        "EventsController.LetBackIn",
        "EventsController.PatchConfig",
        "EventsController.RemoveParticipant",
        "EventsController.RemoveWinner",
        "EventsController.ResetWheel",
        "EventsController.SetManualWinner",
        "EventsController.Wheel"
    ];

    private static readonly string[] SignedMachineCallbacks =
    [
        "KofiWebhookController.Receive",
        "SchedulerController.RunCatalogWarmUp",
        "SchedulerController.RunEventReminders",
        "SchedulerController.RunFinishedEvents",
        "SchedulerController.RunLetterboxdImportStep",
        "SchedulerController.RunNotificationOutbox",
        "SchedulerController.RunRatingReminders",
        "SchedulerController.RunRecurringEvents",
        "SchedulerController.RunServiceStatusProbe"
    ];

    private static readonly string[] GuestEntries =
    [
        "AuthController.ResumeGuest",
        "EventsController.JoinAsGuest"
    ];

    private static readonly string[] AnonymousAudienceCounts =
    [
        "CspReportsController.Receive",
        "UsageCountsController.Report"
    ];

    private static readonly string[] AssistantTokenEndpoints =
    [
        "AssistantOAuthController.Revoke",
        "AssistantOAuthController.Token"
    ];

    private static bool AcceptsAnonymousCallers(MethodInfo action)
    {
        var controller = action.DeclaringType!;
        if (action.GetCustomAttribute<AllowAnonymousAttribute>() is not null
            || controller.GetCustomAttribute<AllowAnonymousAttribute>() is not null)
            return true;

        return action.GetCustomAttribute<AuthorizeAttribute>() is null
            && controller.GetCustomAttribute<AuthorizeAttribute>() is null;
    }

    [Fact]
    public void EveryAnonymousMutatingAction_IsDeclaredOnPurpose()
    {
        var controllers = typeof(Program).Assembly.GetTypes()
            .Where(t => t is { IsClass: true, IsAbstract: false } && typeof(ControllerBase).IsAssignableFrom(t));

        var anonymous = controllers
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
            .Where(m => m.GetCustomAttributes().Any(a => MutatingVerbs.Contains(a.GetType())))
            .Where(AcceptsAnonymousCallers)
            .Select(m => $"{m.DeclaringType!.Name}.{m.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToList();

        var declared = PublicAccountActions
            .Concat(HostOnlyActions)
            .Concat(SignedMachineCallbacks)
            .Concat(GuestEntries)
            .Concat(AnonymousAudienceCounts)
            .Concat(AssistantTokenEndpoints)
            .OrderBy(name => name, StringComparer.Ordinal);
        Assert.Equal(declared, anonymous);
    }
}
