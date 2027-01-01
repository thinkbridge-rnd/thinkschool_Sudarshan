using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace WebhookHub.IntegrationTests;

/// <summary>
/// Starts the whole application, so a mistake in connecting the modules fails here
/// and not at the first real start.
/// </summary>
public class HealthEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Application_starts_and_reports_healthy()
    {
        var response = await factory.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
