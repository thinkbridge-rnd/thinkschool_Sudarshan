-- {
BEGIN TRANSACTION;

UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 1;
-- above query holding lock on AccountId = 1
-- } execution order : 1

-- and demanding lock on AccountId = 2
--{
UPDATE dbo.IsolationDemo
SET Balance = Balance + 100
WHERE AccountId = 2;
--} execution order : 3

--{

ROLLBACK TRANSACTION;
--} execution order : 5

