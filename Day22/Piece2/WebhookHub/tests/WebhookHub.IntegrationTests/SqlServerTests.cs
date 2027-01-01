namespace WebhookHub.IntegrationTests;

/// <summary>
/// Proves that Testcontainers works locally and in CI. Replace it with real
/// database tests once the first DbContext exists.
/// </summary>
public class SqlServerTests(SqlServerFixture sqlServer) : IClassFixture<SqlServerFixture>
{
    [Fact]
    public async Task Container_accepts_queries()
    {
        var result = await sqlServer.Container.ExecScriptAsync("SELECT 1;");

        Assert.Equal(0, result.ExitCode);
    }
}
