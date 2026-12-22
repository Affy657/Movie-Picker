import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { controllerLayerViolations } from './apiLayers.mjs';

describe('controllers of the API', () => {
  const file = 'apps/api-dotnet/MoviePicker.Api/Controllers/ProbeController.cs';
  const violationsOf = (...lines) => controllerLayerViolations(file, lines.join('\n'));

  it('refuses a plain, static and global using of the persistence or of its driver', () => {
    const found = violationsOf(
      'using MoviePicker.Api.Infrastructure.Persistence.Mongo;',
      'using static MongoDB.Driver.Builders;',
      'global using MongoDB.Bson;'
    );

    assert.equal(found.length, 3);
  });

  it('refuses a namespace or a closed generic reached through an alias', () => {
    const found = violationsOf(
      'using Driver = MongoDB.Driver;',
      'using Movies = MongoDB.Driver.IMongoCollection<MovieDocument>;',
      'using Rooted = global::MongoDB.Driver.MongoClient;'
    );

    assert.equal(found.length, 3);
  });

  it('refuses a fully qualified name in the code', () => {
    const found = violationsOf(
      'public sealed class ProbeController(MongoDB.Driver.IMongoDatabase database)',
      '{',
      '    private readonly global::MoviePicker.Api.Infrastructure.Persistence.Mongo.MongoUnitOfWork work = null!;',
      '}'
    );

    assert.equal(found.length, 2);
  });

  it('ignores a string and a member chain', () => {
    const found = violationsOf(
      'public sealed class ProbeController',
      '{',
      '    public string Describe() => "MongoDB.Driver.dll" + settings.MongoDB.Database;',
      '}'
    );

    assert.deepEqual(found, []);
  });

  it('leaves the web framework and the ports to the controllers', () => {
    const found = violationsOf(
      'using Microsoft.AspNetCore.Mvc;',
      'using MoviePicker.Api.Application.Ports;',
      'using MoviePicker.Api.Infrastructure.Web;'
    );

    assert.deepEqual(found, []);
  });
});
