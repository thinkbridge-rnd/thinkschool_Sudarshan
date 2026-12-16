
-- {
SET DEADLOCK_PRIORITY LOW;
-- this transaction has low deadlock priority

BEGIN TRANSACTION;

-- this trasaction is also demanding lock on AccountId = 1
UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 1;
-- } execution order : 2

-- and now demanding lock on AccountId = 2
--}

UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 2;

-- }    Execution order : 4


ROLLBACK TRANSACTION;