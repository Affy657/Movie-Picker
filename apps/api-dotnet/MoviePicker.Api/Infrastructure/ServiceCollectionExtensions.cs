using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;
using Sentry.Extensibility;

namespace MoviePicker.Api.Infrastructure;

public static class ServiceCollectionExtensions
{
    internal const string CorsPolicyFront = "Front";

    public static IServiceCollection AddMoviePicker(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.AddCors(o =>
            o.AddPolicy(
                CorsPolicyFront,
                p => p.ConfigureMoviePickerCors(configuration, environment)));

        services.AddSingleton(TimeProvider.System);
        var isTestContext =
            !string.IsNullOrWhiteSpace(configuration[EnvLoader.TestContextVariable])
            || EnvLoader.IsTestContext;
        services.AddInfrastructure(configuration, environment, isTestContext);
        services.AddSingleton(LetterboxdSyncBudget.Within(RequestTimeoutPolicies.LongRunningBudget));
        services.AddApplication();
        RegisterRequestServices(services);

#if DEBUG
        if (environment.IsDevelopment())
            services.AddDevelopmentSeed(configuration);
#endif

        return services;
    }

    private static void RegisterRequestServices(IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUserAccessor, CurrentUserAccessor>();
        services.AddScoped<IClientAddressAccessor, ClientAddressAccessor>();
        services.AddScoped<IRequestOriginAccessor, RequestOriginAccessor>();
        services.AddSingleton<IClientErrorFactory, ApiErrorClientErrorFactory>();
        services.AddSingleton(sp => new AssistantEndpoints(sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.ResolvedApiBaseUrl()));
        services.AddSingleton<EventStreamGate>();
        services.AddScoped<SharedRateLimitFilter>();
        services.AddSingleton<ValidationErrorFilter>();
        services.AddSingleton<MoviePickerExceptionFilter>();
        services.AddSingleton<ICspViolationSink>(provider =>
            new SentryCspViolationSink(provider.GetService<IHub>() ?? HubAdapter.Instance, provider.GetRequiredService<TimeProvider>()));
    }
}
