using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Email;

public static class EmailServiceCollectionExtensions
{
    public static IServiceCollection AddEmailSender(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        var provider = (configuration["EMAIL_PROVIDER"] ?? "log").Trim().ToLowerInvariant();
        var apiKey = configuration["RESEND_API_KEY"];
        var apiBase = (configuration["RESEND_API_BASE_URL"] ?? "https://api.resend.com").TrimEnd('/');

        if (provider == "resend" && !string.IsNullOrWhiteSpace(apiKey))
        {
            services.AddHttpClient<IEmailSender, ResendEmailSender>(c =>
                {
                    c.BaseAddress = new Uri(apiBase + "/");
                    c.DefaultRequestHeaders.UserAgent.ParseAdd("MoviePicker-Api/1.0");
                })
                .AddOutboundResilience(new OutboundPolicy(ResendEmailSender.AttemptTimeout, RetriesTooManyRequests: true));
            return services;
        }

        services.AddSingleton<IEmailSender, LogEmailSender>();

        if (!environment.IsDevelopment() && provider == "resend")
        {
            Console.Error.WriteLine(
                "[WARN] EMAIL_PROVIDER=resend but RESEND_API_KEY is missing, falling back to LogEmailSender. " +
                "E-mails (forgotten password) will NOT be sent.");
        }

        return services;
    }
}
