using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class MutatingEndpointsRateLimitTests
{
    private static readonly Type[] MutatingVerbs =
    [
        typeof(HttpPostAttribute),
        typeof(HttpPutAttribute),
        typeof(HttpPatchAttribute),
        typeof(HttpDeleteAttribute)
    ];

    [Fact]
    public void EveryMutatingAction_DeclaresARateLimitingPolicy()
    {
        var controllers = typeof(Program).Assembly.GetTypes()
            .Where(t => t is { IsClass: true, IsAbstract: false } && typeof(ControllerBase).IsAssignableFrom(t));

        var unguarded = controllers
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
            .Where(m => m.GetCustomAttributes().Any(a => MutatingVerbs.Contains(a.GetType())))
            .Where(m => m.GetCustomAttribute<EnableRateLimitingAttribute>() is null)
            .Select(m => $"{m.DeclaringType!.Name}.{m.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToList();

        Assert.Empty(unguarded);
    }

    private static readonly string[] SharedResourcePolicies =
    [
        RateLimitingExtensions.CreateEventPolicy,
        RateLimitingExtensions.KofiWebhookPolicy,
        RateLimitingExtensions.SchedulerPolicy,
        RateLimitingExtensions.IdeaSuggestionPolicy,
        RateLimitingExtensions.AvatarPhotoUploadPolicy,
        RateLimitingExtensions.UsageCountPolicy
    ];

    [Fact]
    public void EveryActionOnASharedResource_CountsItsQuotaAcrossInstances()
    {
        var controllers = typeof(Program).Assembly.GetTypes()
            .Where(t => t is { IsClass: true, IsAbstract: false } && typeof(ControllerBase).IsAssignableFrom(t));

        var perInstanceOnly = controllers
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
            .Where(m => SharedResourcePolicies.Contains(m.GetCustomAttribute<EnableRateLimitingAttribute>()?.PolicyName))
            .Where(m => !m.GetCustomAttributes<SharedRateLimitAttribute>()
                .Any(shared => shared.PolicyName == m.GetCustomAttribute<EnableRateLimitingAttribute>()!.PolicyName))
            .Select(m => $"{m.DeclaringType!.Name}.{m.Name}")
            .OrderBy(name => name, StringComparer.Ordinal)
            .ToList();

        Assert.Empty(perInstanceOnly);
    }

    [Fact]
    public void IdeaSuggestions_CountBothTheAccountAndTheAddress()
    {
        var policies = typeof(IdeaSuggestionsController).GetMethod(nameof(IdeaSuggestionsController.Create))!
            .GetCustomAttributes<SharedRateLimitAttribute>()
            .Select(attribute => attribute.PolicyName)
            .Order(StringComparer.Ordinal);

        Assert.Equal(
            [RateLimitingExtensions.IdeaSuggestionPolicy, RateLimitingExtensions.IdeaSuggestionAddressPolicy],
            policies);
    }

    [Theory]
    [InlineData(typeof(LetterboxdController), nameof(LetterboxdController.Sync))]
    [InlineData(typeof(LetterboxdImportController), nameof(LetterboxdImportController.StartSync))]
    [InlineData(typeof(LetterboxdImportController), nameof(LetterboxdImportController.StartExport))]
    public void LetterboxdImports_CountTheirQuotaAcrossInstances(Type controller, string action)
    {
        var attribute = controller.GetMethod(action)!
            .GetCustomAttribute<SharedRateLimitAttribute>();

        Assert.Equal(RateLimitingExtensions.LetterboxdImportPolicy, attribute?.PolicyName);
    }
}
