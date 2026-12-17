using Microsoft.EntityFrameworkCore;
using System.Diagnostics;

// Identity Resolution

using (var context = new AppDbContext())
{
    // Fetch the same user twice to demonstrate identity resolution with tracking
    var user1 = await context.SampleData
        .FirstAsync(s => s.UserId == 1);

    var user2 = await context.SampleData
        .FirstAsync(s => s.UserId == 1);

    Console.WriteLine("=== Tracking ===");
    Console.WriteLine($"Same instance: {ReferenceEquals(user1, user2)}");
    Console.WriteLine($"State: {context.Entry(user1).State}");
    Console.WriteLine($"Tracked entities: {context.ChangeTracker.Entries().Count()}");

    // Clear the change tracker to demonstrate no tracking behavior
    context.ChangeTracker.Clear();

// Fetch the same user twice with no tracking to demonstrate that different instances are returned
    var user3 = await context.SampleData
        .AsNoTracking()
        .FirstAsync(s => s.UserId == 1);

    var user4 = await context.SampleData
        .AsNoTracking()
        .FirstAsync(s => s.UserId == 1);

    Console.WriteLine("\n=== No Tracking ===");
    Console.WriteLine($"Same instance: {ReferenceEquals(user3, user4)}");
    Console.WriteLine($"State: {context.Entry(user3).State}");
    Console.WriteLine($"Tracked entities: {context.ChangeTracker.Entries().Count()}");
}

// The above section demonstrates the difference between tracking and no tracking queries in EF Core.
// Warm up both query variants

await Benchmark(true, false);
await Benchmark(false, false);

// Actual measurements

for (int i = 1; i <= 3; i++)
{
    Console.WriteLine($"\n=== Iteration {i} ===");

    await Benchmark(true);
    await Benchmark(false);
}


static async Task Benchmark(bool tracking, bool print = true)
{
    using var context = new AppDbContext();

    // Exclude connection opening from measurement
    await context.Database.OpenConnectionAsync();

    GC.Collect();
    GC.WaitForPendingFinalizers();
    GC.Collect();   
    
    // Start measuring memory allocations and execution time
    var stopwatch = new Stopwatch();

    long before = GC.GetTotalAllocatedBytes(true);

    stopwatch.Start(); // Start measuring execution time

    List<SampleData> users;

    if (tracking)
    {
        users = await context.SampleData
            .AsTracking()
            .OrderBy(s => s.UserId)
            .Take(10000)
            .ToListAsync();
    }
    else
    {
        users = await context.SampleData
            .AsNoTracking()
            .OrderBy(s => s.UserId)
            .Take(10000)
            .ToListAsync();
    }

    stopwatch.Stop(); // Stop measuring execution time

    long after = GC.GetTotalAllocatedBytes(true); // Get total allocated bytes after query execution

    // Print benchmark results if requested
    if (print)
    {
        Console.WriteLine(tracking ? "\nTracking:" : "\nNo Tracking:");

        Console.WriteLine($"Rows: {users.Count}");
        Console.WriteLine($"Time: {stopwatch.Elapsed.TotalMilliseconds:F2} ms");
        Console.WriteLine($"Allocations: {(after - before) / 1024.0 / 1024.0:F2} MB");
        Console.WriteLine($"Tracked entities: {context.ChangeTracker.Entries().Count()}");
    }
}