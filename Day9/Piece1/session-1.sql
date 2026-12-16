-- -- 1. Dirty Reads : (CURRENT ISOLATION LEVEL READ UNCOMMITED)

-- -- Session-1
-- -- The Balance is currently 1000

-- -- Step 1
-- BEGIN TRANSACTION;

-- UPDATE dbo.IsolationDemo
-- SET Balance = 500
-- WHERE AccountId = 1;
-- -- transaction is still open, meaning the update is not yet committed to the database

-- -- Step 3 (after Session-2 Step 2)
-- ROLLBACK TRANSACTION;

-- -- The Balance is now restored to 1000


-- -- Preventing this Anomaly :

-- -- Step 4
-- BEGIN TRANSACTION;

-- UPDATE dbo.IsolationDemo
-- SET Balance = 500
-- WHERE AccountId = 1;
-- -- transaction is still open

-- -- Step 6 (after Session-2 Step 5)
-- ROLLBACK TRANSACTION;

-- -- (LOWEST LEVEL OF ISOLATION PREVENTING DIRTY READ ANOAMLY IS 'READ COMMITTED')

-- --------------

-- -- 2. Non-Repeatable Read : ( CURRENT ISOLATION LEVEL READ COMMITED )

-- -- Session-1 :
-- -- Step 1
-- SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- BEGIN TRANSACTION;

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1; -- transaction is still open
-- -- assume some ops might happen here


-- -- Result : 1000.00

-- -- Step 3 (after Session-2 Step 2)
-- -- continue the transaction in session 1

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1;


-- -- Result : 1500.00

-- COMMIT TRANSACTION;


-- -- Preventing this Anomaly :

-- -- Step 4
-- -- Resetting the Balance to 1000

-- UPDATE dbo.IsolationDemo
-- SET Balance = 1000
-- WHERE AccountId = 1;

-- SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- BEGIN TRANSACTION;

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1; -- transaction is still open


-- -- Result : 1000.00

-- -- Step 6 (after Session-2 Step 5)
-- -- continue the transaction in session 1

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1;


-- -- Result : 1000.00

-- COMMIT TRANSACTION;

-- -- ( LOWEST LEVEL TO PREVENT NON-REPEATABLE READ ANOMALY IS 'REPEATABLE READ' )

-- --------------

-- -- 3. Phantom Read : ( CURRENT ISOLATION LEVEL REPEATABLE READ )

-- -- Session-1 :
-- -- Step 1
-- SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- BEGIN TRANSACTION;

-- SELECT *
-- FROM dbo.IsolationDemo WITH (ROWLOCK, FORCESEEK)
-- WHERE AccountId BETWEEN 1 AND 10;

-- -- transaction is still open
-- -- assume some ops might happen here


-- -- Result : 3 matching records

-- -- Step 3 (after Session-2 Step 2)
-- -- continue the transaction in session 1

-- SELECT *
-- FROM dbo.IsolationDemo WITH (ROWLOCK, FORCESEEK)
-- WHERE AccountId BETWEEN 1 AND 10;


-- -- Result : 4 matching records

-- -- Even thoUgh the existing records were not modified, a new record satisfying the same condtion was returned in the same transaction.

-- COMMIT TRANSACTION;


-- -- Preventing this Anomaly :

-- -- Step 4
-- -- Removing the previously inserted record

-- DELETE FROM dbo.IsolationDemo
-- WHERE AccountId = 4;

-- SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

-- BEGIN TRANSACTION;

-- SELECT *
-- FROM dbo.IsolationDemo WITH (ROWLOCK, FORCESEEK)
-- WHERE AccountId BETWEEN 1 AND 10;

-- -- transaction is still open


-- -- Result : 3 matching records

-- -- Step 6 (after Session-2 Step 5)
-- -- continue the transaction in session 1

-- SELECT *
-- FROM dbo.IsolationDemo WITH (ROWLOCK, FORCESEEK)
-- WHERE AccountId BETWEEN 1 AND 10;


-- -- Result : 3 matching records

-- COMMIT TRANSACTION;

-- -- ( LOWEST LEVEL TO PREVENT THIS ANOMALY IS 'SERIALIZABLE' )

-- -------

-- -- ===== Anomaly and Lowest Isolation Level Preventing It ====

-- -- Dirty Read : READ COMMITTED
-- -- Non-Repeatable Read : REPEATABLE READ
-- -- Phantom Read : SERIALIZABLE
