
-- {
SET DEADLOCK_PRIORITY LOW;
-- this transaction has low deadlock priority

BEGIN TRANSACTION;

-- this trasaction is holding lock on AccountId = 2
UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 2;

-- } execution order : 2

-- and now demanding lock on AccountId = 1
--}
UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 1;
-- }    Execution order : 4

    ROLLBACK TRANSACTION;
-- but as as the trasaction set to low deadlock priority, it will be the victim for mssql's deadlock monitor.