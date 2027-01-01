using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace WebhookHub.Delivery;

/// <summary>
/// Accepted events, webhook deliveries, attempts, retries and replay.
/// Events and deliveries share this module because they must be saved in one
/// transaction: an accepted event may never lose its deliveries.
///
/// This class is public so that the host can connect the module without seeing
/// its internal types. Scaffold only: nothing is registered or mapped yet.
/// </summary>
public static class DeliveryModule
{
    /// <summary>
    /// Registers the module's services. The module does this itself, because its
    /// types are internal and the host cannot name them.
    /// </summary>
    public static IServiceCollection AddDeliveryModule(
        this IServiceCollection services, IConfiguration configuration) => services;

    /// <summary>Maps the module's endpoints, so its routes stay next to its use cases.</summary>
    public static IEndpointRouteBuilder MapDeliveryEndpoints(
        this IEndpointRouteBuilder endpoints) => endpoints;
}
