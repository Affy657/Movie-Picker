using ModelContextProtocol.Protocol;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public static class AssistantMcpServiceCollectionExtensions
{
    public static IServiceCollection AddAssistantMcpServer(this IServiceCollection services)
    {
        services.AddScoped<AssistantToolContext>();
        services
            .AddMcpServer(options =>
            {
                options.ServerInfo = new Implementation { Name = "movie-picker", Title = "Movie Picker", Version = "1.0.0" };
                options.ServerInstructions =
                    "Movie Picker organizes movie nights between friends: people propose movies, vote, a winner is picked, then everyone rates it. "
                    + "Read tools need no confirmation. Before any action tool, tell the user what you are about to do in their name.";
            })
            .WithHttpTransport(options => options.Stateless = true)
            .WithTools<AssistantReadTools>()
            .WithTools<AssistantActionTools>()
            .WithResources<AssistantApp>();
        return services;
    }
}
