-- -- 1. Dirty Reads : (CURRENT ISOLATION LEVEL READ UNCOMMITED)

-- -- Session-2
-- -- Step 2 (after Session-1 Step 1)

-- SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; -- explicitly set the isolation level to read uncommitted

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1;


-- -- Result Returned : 500.00


-- -- Preventing this Anomaly :

-- -- Session-2 :
-- -- Step 5 (after Session-1 Step 4)

-- SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- SELECT Balance
-- FROM dbo.IsolationDemo
-- WHERE AccountId = 1;


-- -- Result Returned : 1000.00

-- -- Since READ COMMITTED SNAPSHOT is enabled, the previously committed value is returned instead of the uncommitted value.

-- -- (LOWEST LEVEL OF ISOLATION PREVENTING DIRTY READ ANOAMLY IS 'READ COMMITTED')

-- --------------

-- -- 2. Non-Repeatable Read : ( CURRENT ISOLATION LEVEL READ COMMITED )

-- -- Session-2 :
-- -- Step 2 (after Session-1 Step 1)

-- BEGIN TRANSACTION;

--     UPDATE dbo.IsolationDemo
--     SET Balance = 1500
--     WHERE AccountId = 1;

-- COMMIT TRANSACTION;


-- -- Preventing this Anomaly :

-- -- Session-2 :
-- -- Step 5 (after Session-1 Step 4)

-- SET LOCK_TIMEOUT 5000;

-- UPDATE dbo.IsolationDemo
-- SET Balance = 1500
-- WHERE AccountId = 1;


-- -- Result : Lock request time out period exceeded.

-- -- The update operation was not allowed to modify the record as session 1 is still holding the lock on that record.

-- -- ( LOWEST LEVEL TO PREVENT NON-REPEATABLE READ ANOMALY IS 'REPEATABLE READ' )

-- --------------

-- -- 3. Phantom Read : ( CURRENT ISOLATION LEVEL REPEATABLE READ )

-- -- Session-2 :
-- -- Step 2 (after Session-1 Step 1)

-- BEGIN TRANSACTION;

--     INSERT INTO dbo.IsolationDemo
--     VALUES (4, N'User4', 4000);

-- COMMIT TRANSACTION;


-- -- Preventing this Anomaly :

-- -- Session-2 :
-- -- Step 5 (after Session-1 Step 4)

-- SET LOCK_TIMEOUT 5000;

-- INSERT INTO dbo.IsolationDemo
-- VALUES (4, N'User4', 4000);


-- -- Result : Lock request time out period exceeded.

-- -- The insert operation was not allowed to insert the record as session 1 is holding the key range lock.

-- -- ( LOWEST LEVEL TO PREVENT THIS ANOMALY IS 'SERIALIZABLE' )

-- -------

-- -- ===== Anomaly and Lowest Isolation Level Preventing It ====

-- -- Dirty Read : READ COMMITTED
-- -- Non-Repeatable Read : REPEATABLE READ
-- -- Phantom Read : SERIALIZABLE
