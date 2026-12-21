using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAdminAuditRepositoryTests : AdminAuditRepositoryContract
{
    protected override IAdminAuditRepository Journal { get; } = new InMemoryAdminAuditRepository();
}
