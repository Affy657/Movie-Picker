var builder = DistributedApplication.CreateBuilder(args);

var database = builder.AddMongoDB("mongodb")
    .WithImage("library/mongo", "8")
    .WithImageSHA256("747773029b84309981a3624a1af64ffc8c4d792283cc0834f26fe01fc6d28b34")
    .WithEnvironment("GLIBC_TUNABLES", "glibc.pthread.rseq=1")
    .WithReplicaSet("rs0")
    .WithoutHttpsCertificate()
    .WithDataVolume()
    .AddDatabase("moviepicker-local", "moviepicker_local");

var api = builder.AddDotnetProject("api", "../MoviePicker.Api/MoviePicker.Api.csproj")
    .WithEnvironment("MONGODB_URI", database)
    .WithHttpHealthCheck("/health/ready")
    .WaitFor(database);

builder.AddViteApp("web", "../../web")
    .WithPnpm(installArgs: ["--frozen-lockfile"])
    .WithEndpoint("http", endpoint => endpoint.Port = 5173)
    .WithEnvironment("VITE_API_URL", api.GetEndpoint("http"))
    .WaitFor(api);

await builder.Build().RunAsync();
