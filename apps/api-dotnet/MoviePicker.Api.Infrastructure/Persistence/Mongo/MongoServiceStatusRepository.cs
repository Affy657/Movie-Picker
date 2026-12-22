using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoServiceStatusRepository : IServiceStatusRepository
{
    public const string CollectionName = "service_status_samples";

    private readonly TransactionalCollection<ServiceStatusSampleDocument> _collection;

    public MongoServiceStatusRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<ServiceStatusSampleDocument>(CollectionName);
    }

    public Task RecordAsync(ServiceStatusSample sample, CancellationToken ct = default) =>
        _collection.InsertOneAsync(
            new ServiceStatusSampleDocument
            {
                At = sample.At.UtcDateTime,
                Site = sample.SiteUp,
                Api = sample.ApiUp,
                Database = sample.DatabaseUp,
                ApiLatencyMs = sample.ApiLatencyMs,
                Version = sample.Version,
            },
            cancellationToken: ct);

    public async Task<IReadOnlyList<ServiceStatusSample>> ListSinceAsync(DateTimeOffset since, CancellationToken ct = default)
    {
        var documents = await _collection
            .Find(document => document.At >= since.UtcDateTime)
            .SortBy(document => document.At)
            .ToListAsync(ct);
        return
        [
            .. documents.Select(document => new ServiceStatusSample(
                new DateTimeOffset(DateTime.SpecifyKind(document.At, DateTimeKind.Utc)),
                document.Site,
                document.Api,
                document.Database,
                document.ApiLatencyMs,
                document.Version)),
        ];
    }
}
