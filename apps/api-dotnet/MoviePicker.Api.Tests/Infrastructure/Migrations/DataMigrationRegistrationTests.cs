using Microsoft.AspNetCore.Builder;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.Migrations;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Migrations;

public sealed class DataMigrationRegistrationTests
{
    [Fact]
    public void EveryMigrationClass_IsRegistered_OtherwiseItWouldNeverRun()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Configuration["MONGODB_URI"] = "mongodb://localhost:27017/unused";
        builder.AddSharedDataProtection();
        builder.Services.AddDataMigrations();
        var registered = builder.Services
            .Where(descriptor => descriptor.ServiceType == typeof(IDataMigration))
            .Select(descriptor => descriptor.ImplementationType?.FullName)
            .Order(StringComparer.Ordinal)
            .ToArray();
        var declared = new[] { typeof(DataMigrationRunner).Assembly, typeof(DataProtectionConfiguration).Assembly }
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type is { IsClass: true, IsAbstract: false } && typeof(IDataMigration).IsAssignableFrom(type))
            .Select(type => type.FullName)
            .Order(StringComparer.Ordinal)
            .ToArray();

        Assert.NotEmpty(declared);
        Assert.Equal(declared, registered);
    }
}
