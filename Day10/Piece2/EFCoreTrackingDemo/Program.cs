using Microsoft.EntityFrameworkCore;

using var context = new AppDbContext();

// Original Query - fetching whole entities

Console.WriteLine("\n=== Original Query ===");

var users = await context.SampleData
    .AsNoTracking()
    .OrderBy(s => s.UserId)
    .Take(10000)
    .ToListAsync();

Console.WriteLine($"Rows retrieved: {users.Count}");


// Projected Query - fetching only required columns

Console.WriteLine("\n=== Projected Query ===");

var projectedUsers = await context.SampleData
    .OrderBy(s => s.UserId)
    .Take(10000)
    .Select(s => new UserDto
    {
        Username = s.Username,
        Email = s.Email
    })
    .ToListAsync();

Console.WriteLine($"Rows retrieved: {projectedUsers.Count}");


// Accidental Client Side Evaluation

Console.WriteLine("\n=== Client Side Evaluation ===");

// fetching all records from db before applying filter

var allUsers = await context.SampleData
    .AsNoTracking()
    .ToListAsync();

var filteredUsers = allUsers
    .Where(s => s.UserId <= 1000)
    .ToList();

Console.WriteLine($"Rows retrieved from db: {allUsers.Count}");
Console.WriteLine($"Rows after filtering: {filteredUsers.Count}");


// Fix - Server Side Evaluation

Console.WriteLine("\n=== Server Side Evaluation ===");

// applying filter before materializing the result

var fixedUsers = await context.SampleData
    .AsNoTracking()
    .Where(s => s.UserId <= 1000)
    .ToListAsync();

Console.WriteLine($"Rows retrieved from db: {fixedUsers.Count}");

