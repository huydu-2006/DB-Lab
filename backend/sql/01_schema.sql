-- ============================================================================
-- BK-88 Stadium — Football Field Booking and Management System
-- Microsoft SQL Server schema, constraints, indexes, triggers, and views.
--
-- Translation notes from the previous MySQL 8.0 version:
--   * ENUM columns   -> NVARCHAR + CHECK (col IN (...)) domain constraints.
--   * AUTO_INCREMENT -> IDENTITY(1,1).
--   * SET amenities  -> FIELD_AMENITIES, one row per pitch and amenity.
--   * Generated cols  -> computed columns PERSISTED (same invariant purpose).
--   * BEFORE INSERT/UPDATE overlap triggers (SIGNAL SQLSTATE '45000')
--                     -> AFTER INSERT/UPDATE triggers (ROLLBACK + THROW 50001).
--   * updated_at     -> dropped: SQL Server has no ON UPDATE CURRENT_TIMESTAMP;
--                       only created_at is kept.
--   * utf8mb4         -> NVARCHAR (Unicode-native, Vietnamese addresses).
-- ============================================================================

IF DB_ID(N'BK88_STADIUM') IS NULL
    CREATE DATABASE BK88_STADIUM;
GO
USE BK88_STADIUM;
GO
-- Required for PERSISTED computed columns and indexed views; sqlcmd sessions
-- sometimes open with these off.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET ANSI_PADDING ON;
GO

-- ----------------------------------------------------------------------------
-- 1. USERS — synced from Clerk (Google OAuth / email+password)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.USERS', N'U') IS NULL
CREATE TABLE dbo.USERS (
  user_id        INT IDENTITY(1,1),
  clerk_user_id  NVARCHAR(191)  NOT NULL,
  full_name      NVARCHAR(150)  NOT NULL,
  email          NVARCHAR(191)  NOT NULL,
  phone          NVARCHAR(20)   NULL,
  auth_provider  NVARCHAR(10)   NOT NULL DEFAULT N'CLERK',
  role           NVARCHAR(10)   NOT NULL DEFAULT N'CUSTOMER',
  team_name      NVARCHAR(150)  NULL,
  created_at     DATETIME2      NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_USERS PRIMARY KEY (user_id),
  CONSTRAINT UQ_USERS_clerk_id UNIQUE (clerk_user_id),
  CONSTRAINT UQ_USERS_email UNIQUE (email),
  -- phone uniqueness is a FILTERED index (below): SQL Server UNIQUE constraints
  -- allow only a single NULL, but many users legitimately have no phone number.
  CONSTRAINT CHK_USERS_auth_provider CHECK (auth_provider IN (N'CLERK', N'GOOGLE')),
  CONSTRAINT CHK_USERS_role CHECK (role IN (N'CUSTOMER', N'ADMIN'))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_USERS_phone'
               AND object_id = OBJECT_ID(N'dbo.USERS'))
CREATE UNIQUE INDEX UQ_USERS_phone ON dbo.USERS (phone) WHERE phone IS NOT NULL;
GO

-- ----------------------------------------------------------------------------
-- 2. VENUES — one row per address. District and coordinates depend on the
--    address, not on the pitch, so FIELDS only references the venue (3NF).
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.VENUES', N'U') IS NULL
CREATE TABLE dbo.VENUES (
  venue_id   INT IDENTITY(1,1),
  address    NVARCHAR(255)  NOT NULL,
  district   NVARCHAR(80)   NOT NULL,
  -- WGS-84, so any map provider can use them; NULL = search by address text.
  latitude   DECIMAL(9, 6)  NULL,
  longitude  DECIMAL(9, 6)  NULL,
  created_at DATETIME2      NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_VENUES PRIMARY KEY (venue_id),
  CONSTRAINT UQ_VENUES_address UNIQUE (address)
);
GO

-- ----------------------------------------------------------------------------
-- 3. FIELDS — pitch inventory
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.FIELDS', N'U') IS NULL
CREATE TABLE dbo.FIELDS (
  field_id            INT IDENTITY(1,1),
  venue_id            INT              NOT NULL,
  name                NVARCHAR(120)    NOT NULL,
  field_type          NVARCHAR(5)      NOT NULL,
  surface_type        NVARCHAR(20)     NOT NULL,
  base_price_per_hour DECIMAL(12, 2)   NOT NULL,
  rating              DECIMAL(2, 1)   NOT NULL DEFAULT 0.0,
  review_count        INT              NOT NULL DEFAULT 0,
  open_time           TIME             NOT NULL DEFAULT '06:00',
  close_time          TIME             NOT NULL DEFAULT '22:00',
  status              NVARCHAR(12)     NOT NULL DEFAULT N'ACTIVE',
  created_at          DATETIME2        NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_FIELDS PRIMARY KEY (field_id),
  CONSTRAINT UQ_FIELDS_name UNIQUE (name),
  CONSTRAINT FK_FIELDS_venue FOREIGN KEY (venue_id) REFERENCES dbo.VENUES (venue_id),
  CONSTRAINT CHK_FIELDS_type CHECK (field_type IN (N'5v5', N'7v7', N'11v11')),
  CONSTRAINT CHK_FIELDS_surface CHECK (surface_type IN (N'ARTIFICIAL_TURF', N'NATURAL_GRASS')),
  CONSTRAINT CHK_FIELDS_status CHECK (status IN (N'ACTIVE', N'MAINTENANCE', N'INACTIVE')),
  CONSTRAINT CHK_FIELDS_price CHECK (base_price_per_hour >= 0),
  CONSTRAINT CHK_FIELDS_hours CHECK (close_time > open_time)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FIELDS_type_status' AND object_id = OBJECT_ID(N'dbo.FIELDS'))
CREATE INDEX IX_FIELDS_type_status ON dbo.FIELDS (field_type, status);
GO

-- ----------------------------------------------------------------------------
-- 4. FIELD_AMENITIES — multivalued attribute of FIELDS, one row per amenity (1NF)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.FIELD_AMENITIES', N'U') IS NULL
CREATE TABLE dbo.FIELD_AMENITIES (
  field_id INT          NOT NULL,
  amenity  NVARCHAR(20) NOT NULL,
  CONSTRAINT PK_FIELD_AMENITIES PRIMARY KEY (field_id, amenity),
  CONSTRAINT FK_AMENITIES_field FOREIGN KEY (field_id) REFERENCES dbo.FIELDS (field_id)
    ON DELETE CASCADE,
  CONSTRAINT CHK_AMENITIES_amenity CHECK (amenity IN (
    N'FLOODLIGHTS', N'CHANGING_ROOMS', N'PARKING', N'SHOWERS', N'CAFE', N'FREE_WIFI',
    N'EQUIPMENT_HIRE', N'FIRST_AID'))
);
GO

-- ----------------------------------------------------------------------------
-- Databases created earlier keep the venue columns and a comma-separated
-- amenities list in FIELDS: move them to VENUES and FIELD_AMENITIES, then drop
-- them. EXEC, because the columns do not exist when this compiles on a new one.
-- ----------------------------------------------------------------------------
IF COL_LENGTH(N'dbo.FIELDS', N'address') IS NOT NULL AND COL_LENGTH(N'dbo.FIELDS', N'latitude') IS NULL
    ALTER TABLE dbo.FIELDS ADD latitude DECIMAL(9, 6) NULL, longitude DECIMAL(9, 6) NULL;
GO
IF COL_LENGTH(N'dbo.FIELDS', N'address') IS NOT NULL
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT ON;
  BEGIN TRANSACTION;
  ALTER TABLE dbo.FIELDS ADD venue_id INT NULL;
  -- One venue per address, preferring a row with coordinates; oldest pitch first.
  EXEC(N'INSERT INTO dbo.VENUES (address, district, latitude, longitude)
         SELECT address, district, latitude, longitude
         FROM (SELECT address, district, latitude, longitude,
                      MIN(field_id) OVER (PARTITION BY address) AS first_field,
                      ROW_NUMBER() OVER (PARTITION BY address
                        ORDER BY CASE WHEN latitude IS NULL THEN 1 ELSE 0 END, field_id) AS rn
               FROM dbo.FIELDS) AS x
         WHERE rn = 1 ORDER BY first_field');
  EXEC(N'UPDATE f SET venue_id = v.venue_id
         FROM dbo.FIELDS f JOIN dbo.VENUES v ON v.address = f.address');
  EXEC(N'INSERT INTO dbo.FIELD_AMENITIES (field_id, amenity)
         SELECT DISTINCT f.field_id, LTRIM(RTRIM(s.value))
         FROM dbo.FIELDS f CROSS APPLY STRING_SPLIT(f.amenities, N'','') s
         WHERE LTRIM(RTRIM(s.value)) <> N''''');
  EXEC(N'ALTER TABLE dbo.FIELDS ALTER COLUMN venue_id INT NOT NULL');
  EXEC(N'ALTER TABLE dbo.FIELDS ADD CONSTRAINT FK_FIELDS_venue
         FOREIGN KEY (venue_id) REFERENCES dbo.VENUES (venue_id)');
  DECLARE @drop NVARCHAR(MAX) = N'ALTER TABLE dbo.FIELDS DROP CONSTRAINT CHK_FIELDS_amenities';
  SELECT @drop += N', ' + QUOTENAME(dc.name)
  FROM sys.default_constraints dc
  WHERE dc.parent_object_id = OBJECT_ID(N'dbo.FIELDS')
    AND dc.parent_column_id = COLUMNPROPERTY(OBJECT_ID(N'dbo.FIELDS'), N'amenities', 'ColumnId');
  EXEC(@drop);
  EXEC(N'ALTER TABLE dbo.FIELDS DROP COLUMN address, district, latitude, longitude, amenities');
  COMMIT TRANSACTION;
  SET XACT_ABORT OFF;
  SET NOCOUNT OFF;
END
GO

-- ----------------------------------------------------------------------------
-- 5. PRICING_RULES — time-of-day / day-of-week dynamic pricing per pitch
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.PRICING_RULES', N'U') IS NULL
CREATE TABLE dbo.PRICING_RULES (
  rule_id        INT IDENTITY(1,1),
  field_id       INT            NOT NULL,
  day_of_week    TINYINT        NOT NULL,        -- 0=Sun .. 6=Sat
  start_time     TIME           NOT NULL,
  end_time       TIME           NOT NULL,
  price_per_hour DECIMAL(12, 2) NOT NULL,
  label          NVARCHAR(10)   NOT NULL,
  CONSTRAINT PK_PRICING_RULES PRIMARY KEY (rule_id),
  CONSTRAINT FK_PRICING_field FOREIGN KEY (field_id) REFERENCES dbo.FIELDS (field_id)
    ON DELETE CASCADE,
  CONSTRAINT CHK_PRICING_window CHECK (end_time > start_time),
  CONSTRAINT CHK_PRICING_dow CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT CHK_PRICING_label CHECK (label IN (N'OFF_PEAK', N'PEAK', N'WEEKEND'))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PRICING_field_day' AND object_id = OBJECT_ID(N'dbo.PRICING_RULES'))
CREATE INDEX IX_PRICING_field_day ON dbo.PRICING_RULES (field_id, day_of_week);
GO

-- ----------------------------------------------------------------------------
-- 6. SERVICES — add-on matchday catalogue with on-site stock
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.SERVICES', N'U') IS NULL
CREATE TABLE dbo.SERVICES (
  service_id     INT IDENTITY(1,1),
  name           NVARCHAR(120)   NOT NULL,
  unit           NVARCHAR(10)    NOT NULL,
  unit_price     DECIMAL(12, 2) NOT NULL,
  stock_quantity INT             NOT NULL DEFAULT 0,
  is_active      BIT             NOT NULL DEFAULT 1,
  is_consumable  BIT             NOT NULL CONSTRAINT DF_SERVICES_consumable DEFAULT 1,
  created_at     DATETIME2       NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_SERVICES PRIMARY KEY (service_id),
  CONSTRAINT UQ_SERVICES_name UNIQUE (name),
  CONSTRAINT CHK_SERVICES_unit CHECK (unit IN (N'BOTTLE', N'MATCH', N'HOUR', N'PIECE')),
  CONSTRAINT CHK_SERVICES_price CHECK (unit_price >= 0),
  CONSTRAINT CHK_SERVICES_stock CHECK (stock_quantity >= 0)
);
GO

IF COL_LENGTH(N'dbo.SERVICES', N'is_consumable') IS NULL
BEGIN
  ALTER TABLE dbo.SERVICES ADD is_consumable BIT NOT NULL
    CONSTRAINT DF_SERVICES_consumable DEFAULT 1;
  EXEC(N'UPDATE dbo.SERVICES SET is_consumable = 0 WHERE unit IN (''MATCH'', ''HOUR'')');
END;
GO

-- ----------------------------------------------------------------------------
-- 7. BOOKINGS — core reservation table.
--    total_amount is a PERSISTED computed column: pitch + services is always
--    consistent; only the two source amounts are ever written.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.BOOKINGS', N'U') IS NULL
CREATE TABLE dbo.BOOKINGS (
  booking_id     INT IDENTITY(1,1),
  user_id        INT             NOT NULL,
  field_id       INT             NOT NULL,
  booking_date   DATE             NOT NULL,
  start_time     TIME             NOT NULL,
  end_time       TIME             NOT NULL,
  status         NVARCHAR(12)     NOT NULL DEFAULT N'PENDING',
  pitch_amount   DECIMAL(12, 2)   NOT NULL DEFAULT 0,
  service_amount DECIMAL(12, 2)   NOT NULL DEFAULT 0,
  total_amount   AS (pitch_amount + service_amount) PERSISTED,
  notes          NVARCHAR(500)    NULL,
  walk_in_name   NVARCHAR(150)    NULL,          -- desk booking for a guest without an account;
  walk_in_phone  NVARCHAR(20)     NULL,          -- user_id is then the person at the desk
  created_at     DATETIME2       NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_BOOKINGS PRIMARY KEY (booking_id),
  CONSTRAINT FK_BOOKINGS_user FOREIGN KEY (user_id) REFERENCES dbo.USERS (user_id),
  CONSTRAINT FK_BOOKINGS_field FOREIGN KEY (field_id) REFERENCES dbo.FIELDS (field_id),
  CONSTRAINT CHK_BOOKINGS_status
    CHECK (status IN (N'PENDING', N'CONFIRMED', N'COMPLETED', N'CANCELLED', N'NO_SHOW')),
  CONSTRAINT CHK_BOOKINGS_time CHECK (end_time > start_time),
  CONSTRAINT CHK_BOOKINGS_amounts CHECK (pitch_amount >= 0 AND service_amount >= 0)
);
GO
IF COL_LENGTH(N'dbo.BOOKINGS', N'walk_in_name') IS NULL
    ALTER TABLE dbo.BOOKINGS ADD walk_in_name NVARCHAR(150) NULL, walk_in_phone NVARCHAR(20) NULL;
GO
-- serves both the availability lookup and the triggers' overlap probes
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BOOKINGS_slot' AND object_id = OBJECT_ID(N'dbo.BOOKINGS'))
CREATE INDEX IX_BOOKINGS_slot ON dbo.BOOKINGS (field_id, booking_date, start_time, end_time);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BOOKINGS_user' AND object_id = OBJECT_ID(N'dbo.BOOKINGS'))
CREATE INDEX IX_BOOKINGS_user ON dbo.BOOKINGS (user_id, booking_date);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_BOOKINGS_status' AND object_id = OBJECT_ID(N'dbo.BOOKINGS'))
CREATE INDEX IX_BOOKINGS_status ON dbo.BOOKINGS (status);
GO

-- ----------------------------------------------------------------------------
-- 8. BOOKING_SERVICES — line items linking bookings to add-on services.
--    unit_price_snapshot keeps the historical price so later catalogue price
--    changes never rewrite past invoices; subtotal is derived, not duplicated.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.BOOKING_SERVICES', N'U') IS NULL
CREATE TABLE dbo.BOOKING_SERVICES (
  booking_service_id  INT IDENTITY(1,1),
  booking_id          INT             NOT NULL,
  service_id          INT             NOT NULL,
  quantity            INT             NOT NULL,
  unit_price_snapshot DECIMAL(12, 2)  NOT NULL,
  is_consumable_snapshot BIT NULL,
  subtotal            AS (quantity * unit_price_snapshot) PERSISTED,
  created_at          DATETIME2       NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_BOOKING_SERVICES PRIMARY KEY (booking_service_id),
  CONSTRAINT UQ_BOOKING_SERVICE UNIQUE (booking_id, service_id),
  CONSTRAINT FK_BSVCS_booking FOREIGN KEY (booking_id) REFERENCES dbo.BOOKINGS (booking_id)
    ON DELETE CASCADE,
  CONSTRAINT FK_BSVCS_service FOREIGN KEY (service_id) REFERENCES dbo.SERVICES (service_id),
  CONSTRAINT CHK_BSVC_quantity CHECK (quantity > 0),
  CONSTRAINT CHK_BSVC_price CHECK (unit_price_snapshot >= 0)
);
GO

IF COL_LENGTH(N'dbo.BOOKING_SERVICES', N'is_consumable_snapshot') IS NULL
BEGIN
  ALTER TABLE dbo.BOOKING_SERVICES ADD is_consumable_snapshot BIT NULL;
  EXEC(N'UPDATE bs SET is_consumable_snapshot = s.is_consumable
    FROM dbo.BOOKING_SERVICES bs JOIN dbo.SERVICES s ON s.service_id = bs.service_id');
END;
GO

-- ----------------------------------------------------------------------------
-- 9. PAYMENTS — deposits (30%), settlements, and refunds per booking
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.PAYMENTS', N'U') IS NULL
CREATE TABLE dbo.PAYMENTS (
  payment_id     INT IDENTITY(1,1),
  booking_id     INT             NOT NULL,
  recorded_by    INT             NULL,          -- admin who took the money, or customer who requested the deposit
  amount         DECIMAL(12, 2)  NOT NULL,
  payment_type   NVARCHAR(10)     NOT NULL,
  payment_method NVARCHAR(15)     NOT NULL,
  payment_status NVARCHAR(10)     NOT NULL DEFAULT N'PENDING',
  paid_at        DATETIME2        NULL,
  created_at     DATETIME2       NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_PAYMENTS PRIMARY KEY (payment_id),
  CONSTRAINT FK_PAYMENTS_booking FOREIGN KEY (booking_id) REFERENCES dbo.BOOKINGS (booking_id)
    ON DELETE CASCADE,
  CONSTRAINT FK_PAYMENTS_user FOREIGN KEY (recorded_by) REFERENCES dbo.USERS (user_id)
    ON DELETE SET NULL,
  CONSTRAINT CHK_PAYMENTS_amount CHECK (amount >= 0),
  CONSTRAINT CHK_PAYMENTS_type CHECK (payment_type IN (N'DEPOSIT', N'FULL', N'REMAINDER', N'REFUND')),
  CONSTRAINT CHK_PAYMENTS_method CHECK (payment_method IN (N'CASH', N'BANK_TRANSFER')),
  CONSTRAINT CHK_PAYMENTS_status CHECK (payment_status IN (N'PENDING', N'PAID', N'FAILED'))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PAYMENTS_booking' AND object_id = OBJECT_ID(N'dbo.PAYMENTS'))
CREATE INDEX IX_PAYMENTS_booking ON dbo.PAYMENTS (booking_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PAYMENTS_created' AND object_id = OBJECT_ID(N'dbo.PAYMENTS'))
CREATE INDEX IX_PAYMENTS_created ON dbo.PAYMENTS (created_at);   -- daily revenue reports
GO

-- ----------------------------------------------------------------------------
-- 10. MAINTENANCE_LOGS — pitch downtime windows (block availability UI)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.MAINTENANCE_LOGS', N'U') IS NULL
CREATE TABLE dbo.MAINTENANCE_LOGS (
  maintenance_id  INT IDENTITY(1,1),
  field_id        INT             NOT NULL,
  start_datetime  DATETIME2       NOT NULL,
  end_datetime    DATETIME2       NOT NULL,
  description     NVARCHAR(500)   NULL,
  cost            DECIMAL(12, 2)  NOT NULL DEFAULT 0,
  created_at      DATETIME2       NOT NULL DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()),
  CONSTRAINT PK_MAINTENANCE_LOGS PRIMARY KEY (maintenance_id),
  CONSTRAINT FK_MAINTENANCE_field FOREIGN KEY (field_id) REFERENCES dbo.FIELDS (field_id)
    ON DELETE CASCADE,
  CONSTRAINT CHK_MAINTENANCE_window CHECK (end_datetime > start_datetime),
  CONSTRAINT CHK_MAINTENANCE_cost CHECK (cost >= 0)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MAINTENANCE_field'
               AND object_id = OBJECT_ID(N'dbo.MAINTENANCE_LOGS'))
CREATE INDEX IX_MAINTENANCE_field
  ON dbo.MAINTENANCE_LOGS (field_id, start_datetime, end_datetime);
GO

-- ----------------------------------------------------------------------------
-- Databases created earlier also allow the STAFF role and the E_WALLET / CARD
-- methods. STAFF accounts become CUSTOMER, never ADMIN: promote them by hand.
-- ----------------------------------------------------------------------------
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CHK_USERS_role' AND definition LIKE N'%STAFF%')
BEGIN
  ALTER TABLE dbo.USERS DROP CONSTRAINT CHK_USERS_role;
  UPDATE dbo.USERS SET role = N'CUSTOMER' WHERE role = N'STAFF';
  ALTER TABLE dbo.USERS ADD CONSTRAINT CHK_USERS_role CHECK (role IN (N'CUSTOMER', N'ADMIN'));
END
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CHK_PAYMENTS_method' AND definition LIKE N'%E_WALLET%')
BEGIN
  ALTER TABLE dbo.PAYMENTS DROP CONSTRAINT CHK_PAYMENTS_method;
  UPDATE dbo.PAYMENTS SET payment_method = N'BANK_TRANSFER' WHERE payment_method IN (N'E_WALLET', N'CARD');
  ALTER TABLE dbo.PAYMENTS ADD CONSTRAINT CHK_PAYMENTS_method CHECK (payment_method IN (N'CASH', N'BANK_TRANSFER'));
END
GO

-- ----------------------------------------------------------------------------
-- created_at defaults use Vietnam time (UTC+7, no DST) whatever the host clock.
-- Databases created earlier have GETDATE() defaults: swap them once.
-- ----------------------------------------------------------------------------
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql += N'ALTER TABLE dbo.' + QUOTENAME(t.name) + N' DROP CONSTRAINT ' + QUOTENAME(dc.name) + N'; '
             + N'ALTER TABLE dbo.' + QUOTENAME(t.name)
             + N' ADD DEFAULT DATEADD(HOUR, 7, SYSUTCDATETIME()) FOR created_at; '
FROM sys.default_constraints dc
JOIN sys.tables t  ON t.object_id = dc.parent_object_id AND t.schema_id = SCHEMA_ID(N'dbo')
JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE c.name = N'created_at' AND dc.definition = N'(getdate())';
EXEC sp_executesql @sql;
GO

-- ============================================================================
-- TRIGGERS — double-booking prevention.
-- SQL Server has no BEFORE triggers: the AFTER triggers below roll the
-- statement back and re-raise via THROW, producing the same external
-- behaviour as the previous MySQL SIGNAL SQLSTATE '45000' design and pairing
-- with UPDLOCK/HOLDLOCK transaction hints in the backend.
-- ============================================================================

-- 7a. Reject overlapping INSERTs
CREATE OR ALTER TRIGGER dbo.trg_bookings_no_overlap_ins
ON dbo.BOOKINGS
AFTER INSERT
AS
BEGIN
  SET NOCOUNT ON;
  IF EXISTS (
    SELECT 1
    FROM dbo.BOOKINGS b
    JOIN inserted i
      ON b.field_id = i.field_id
     AND b.booking_date = i.booking_date
     AND b.booking_id <> i.booking_id
    WHERE b.status IN (N'PENDING', N'CONFIRMED')
      AND i.status IN (N'PENDING', N'CONFIRMED')
      AND i.start_time < b.end_time
      AND i.end_time > b.start_time
  ) OR EXISTS (
    SELECT 1
    FROM inserted i
    JOIN dbo.MAINTENANCE_LOGS m WITH (UPDLOCK, HOLDLOCK)
      ON m.field_id = i.field_id
     AND i.booking_date BETWEEN CAST(m.start_datetime AS DATE) AND CAST(m.end_datetime AS DATE)
    WHERE i.status IN (N'PENDING', N'CONFIRMED')
      AND DATEADD(DAY, DATEDIFF(DAY, 0, i.booking_date), CAST(i.start_time AS DATETIME2)) < m.end_datetime
      AND DATEADD(DAY, DATEDIFF(DAY, 0, i.booking_date), CAST(i.end_time AS DATETIME2)) > m.start_datetime
  )
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'Slot conflict: this pitch is already booked in the requested time window', 1;
  END
END
GO

-- 7b. Reject overlaps when an active slot moves or an inactive booking becomes active.
CREATE OR ALTER TRIGGER dbo.trg_bookings_no_overlap_upd
ON dbo.BOOKINGS
AFTER UPDATE
AS
BEGIN
  SET NOCOUNT ON;
  IF EXISTS (
    SELECT 1
    FROM inserted i
    JOIN deleted d ON d.booking_id = i.booking_id
    JOIN dbo.BOOKINGS b
      ON b.field_id = i.field_id
     AND b.booking_date = i.booking_date
     AND b.booking_id <> i.booking_id
    WHERE i.status IN (N'PENDING', N'CONFIRMED')
      AND (i.field_id <> d.field_id
        OR i.booking_date <> d.booking_date
        OR i.start_time <> d.start_time
        OR i.end_time <> d.end_time
        OR d.status NOT IN (N'PENDING', N'CONFIRMED'))
      AND b.status IN (N'PENDING', N'CONFIRMED')
      AND i.start_time < b.end_time
      AND i.end_time > b.start_time
  ) OR EXISTS (
    SELECT 1
    FROM inserted i
    JOIN deleted d ON d.booking_id = i.booking_id
    JOIN dbo.MAINTENANCE_LOGS m WITH (UPDLOCK, HOLDLOCK)
      ON m.field_id = i.field_id
     AND i.booking_date BETWEEN CAST(m.start_datetime AS DATE) AND CAST(m.end_datetime AS DATE)
    WHERE i.status IN (N'PENDING', N'CONFIRMED')
      AND (i.field_id <> d.field_id
        OR i.booking_date <> d.booking_date
        OR i.start_time <> d.start_time
        OR i.end_time <> d.end_time
        OR d.status NOT IN (N'PENDING', N'CONFIRMED'))
      AND DATEADD(DAY, DATEDIFF(DAY, 0, i.booking_date), CAST(i.start_time AS DATETIME2)) < m.end_datetime
      AND DATEADD(DAY, DATEDIFF(DAY, 0, i.booking_date), CAST(i.end_time AS DATETIME2)) > m.start_datetime
  )
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'Slot conflict: this pitch is already booked in the requested time window', 1;
  END
END
GO

-- Reject maintenance that would displace an active booking.
CREATE OR ALTER TRIGGER dbo.trg_maintenance_no_booking_overlap
ON dbo.MAINTENANCE_LOGS
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;
  IF EXISTS (
    SELECT 1
    FROM inserted m
    JOIN dbo.BOOKINGS b WITH (UPDLOCK, HOLDLOCK)
      ON b.field_id = m.field_id
     AND b.booking_date BETWEEN CAST(m.start_datetime AS DATE) AND CAST(m.end_datetime AS DATE)
    WHERE b.status IN (N'PENDING', N'CONFIRMED')
      AND DATEADD(DAY, DATEDIFF(DAY, 0, b.booking_date), CAST(b.start_time AS DATETIME2)) < m.end_datetime
      AND DATEADD(DAY, DATEDIFF(DAY, 0, b.booking_date), CAST(b.end_time AS DATETIME2)) > m.start_datetime
  )
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'Slot conflict: an active booking overlaps this maintenance window', 1;
  END
END
GO

-- Reject price windows that overlap for the same pitch and day.
CREATE OR ALTER TRIGGER dbo.trg_pricing_no_overlap
ON dbo.PRICING_RULES
AFTER INSERT, UPDATE
AS
BEGIN
  SET NOCOUNT ON;
  IF EXISTS (
    SELECT 1
    FROM inserted i
    JOIN dbo.PRICING_RULES r WITH (UPDLOCK, HOLDLOCK)
      ON r.field_id = i.field_id
     AND r.day_of_week = i.day_of_week
     AND r.rule_id <> i.rule_id
    WHERE i.start_time < r.end_time
      AND i.end_time > r.start_time
  )
  BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'Pricing conflict: this pitch already has a price for part of this time window', 1;
  END
END
GO

-- Keep BOOKINGS.service_amount in sync with its line items, so
-- total_amount (computed) always matches the invoice recalculation rule.
CREATE OR ALTER TRIGGER dbo.trg_bsvc_recalc_ins
ON dbo.BOOKING_SERVICES
AFTER INSERT
AS
BEGIN
  SET NOCOUNT ON;
  UPDATE b
     SET service_amount = COALESCE(
           (SELECT SUM(bs.subtotal) FROM dbo.BOOKING_SERVICES bs
             WHERE bs.booking_id = b.booking_id), 0)
    FROM dbo.BOOKINGS b
    JOIN (SELECT DISTINCT booking_id FROM inserted) i
      ON i.booking_id = b.booking_id;
END
GO

CREATE OR ALTER TRIGGER dbo.trg_bsvc_recalc_upd
ON dbo.BOOKING_SERVICES
AFTER UPDATE
AS
BEGIN
  SET NOCOUNT ON;
  UPDATE b
     SET service_amount = COALESCE(
           (SELECT SUM(bs.subtotal) FROM dbo.BOOKING_SERVICES bs
             WHERE bs.booking_id = b.booking_id), 0)
    FROM dbo.BOOKINGS b
    JOIN (SELECT DISTINCT booking_id FROM inserted) i
      ON i.booking_id = b.booking_id;
END
GO

CREATE OR ALTER TRIGGER dbo.trg_bsvc_recalc_del
ON dbo.BOOKING_SERVICES
AFTER DELETE
AS
BEGIN
  SET NOCOUNT ON;
  UPDATE b
     SET service_amount = COALESCE(
           (SELECT SUM(bs.subtotal) FROM dbo.BOOKING_SERVICES bs
             WHERE bs.booking_id = b.booking_id), 0)
    FROM dbo.BOOKINGS b
    JOIN (SELECT DISTINCT booking_id FROM deleted) del
      ON del.booking_id = b.booking_id;
END
GO

-- ============================================================================
-- VIEWS — analytical read models for the Admin dashboard (GET /api/reports/*)
-- ============================================================================

CREATE OR ALTER VIEW dbo.vw_revenue_daily
AS
SELECT CAST(p.paid_at AS DATE)          AS payment_date,
       f.field_id,
       f.name                           AS field_name,
       f.field_type,
       SUM(CASE WHEN p.payment_type = N'REFUND' THEN -p.amount ELSE p.amount END) AS revenue,
       COUNT(DISTINCT p.booking_id)     AS paid_bookings
FROM dbo.PAYMENTS p
JOIN dbo.BOOKINGS b ON b.booking_id = p.booking_id
JOIN dbo.FIELDS   f ON f.field_id   = b.field_id
WHERE p.payment_status = N'PAID'
GROUP BY CAST(p.paid_at AS DATE), f.field_id, f.name, f.field_type;
GO

CREATE OR ALTER VIEW dbo.vw_field_utilization
AS
SELECT f.field_id,
       f.name                                   AS field_name,
       b.booking_date,
       SUM(DATEDIFF(MINUTE, b.start_time, b.end_time) / 60.0) AS booked_hours,
       CAST(
         SUM(DATEDIFF(MINUTE, b.start_time, b.end_time) / 60.0)
         / (DATEDIFF(MINUTE, f.open_time, f.close_time) / 60.0) * 100
         AS DECIMAL(6, 2))                      AS utilization_pct
FROM dbo.BOOKINGS b
JOIN dbo.FIELDS f ON f.field_id = b.field_id
WHERE b.status IN (N'CONFIRMED', N'COMPLETED')
GROUP BY f.field_id, f.name, b.booking_date,
         DATEDIFF(MINUTE, f.open_time, f.close_time);
GO

CREATE OR ALTER VIEW dbo.vw_customer_stats
AS
SELECT u.user_id,
       u.full_name,
       COUNT(b.booking_id)                                      AS total_bookings,
       SUM(CASE WHEN b.status IN (N'PENDING', N'CONFIRMED', N'COMPLETED')
                THEN b.total_amount ELSE 0 END)                 AS lifetime_value,
       SUM(CASE WHEN b.status = N'CANCELLED' THEN 1 ELSE 0 END) AS cancellations,
       SUM(CASE WHEN b.status = N'NO_SHOW' THEN 1 ELSE 0 END)    AS no_shows
FROM dbo.USERS u
LEFT JOIN dbo.BOOKINGS b ON b.user_id = u.user_id AND b.walk_in_name IS NULL
GROUP BY u.user_id, u.full_name;
GO
