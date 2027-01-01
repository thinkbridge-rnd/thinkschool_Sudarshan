using Testcontainers.MsSql;

namespace WebhookHub.IntegrationTests;

/// <summary>
/// Starts a real SQL Server in Docker for the tests that need one. It is a fixture
/// because starting the container is slow: tests in a class share one container.
/// </summary>
public sealed class SqlServerFixture : IAsyncLifetime
{
    public MsSqlContainer Container { get; } =
        // The version is fixed so that local runs and CI test against the same SQL Server.
        new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();

    public Task InitializeAsync() => Container.StartAsync();

    // Removes the container, so test runs do not leave SQL Servers behind.
    public Task DisposeAsync() => Container.DisposeAsync().AsTask();
}
