-- ============================================================
-- IntelliAsset Database Schema
-- PostgreSQL
-- ============================================================


-- ============================================================
-- 1. TABLE: roles
-- เก็บข้อมูลสิทธิ์/บทบาทของผู้ใช้งาน
-- เช่น Admin, User, Viewer
-- ============================================================

CREATE TABLE roles (

    -- Primary Key ของตาราง roles
    -- SERIAL = เลขเพิ่มอัตโนมัติ
    role_id SERIAL PRIMARY KEY,

    -- ชื่อ Role
    -- NOT NULL = ห้ามว่าง
    -- UNIQUE = ห้ามซ้ำ
    role_name VARCHAR(50) NOT NULL UNIQUE,

    -- รายละเอียดของ Role
    description VARCHAR(255),

    -- วันที่สร้างข้อมูล
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- 2. TABLE: users
-- เก็บข้อมูลผู้ใช้งานระบบ
-- ============================================================

CREATE TABLE users (

    -- Primary Key ของ users
    user_id SERIAL PRIMARY KEY,

    -- Foreign Key ที่เชื่อมไปยัง roles.role_id
    role_id INT NOT NULL,

    -- ชื่อผู้ใช้
    username VARCHAR(50) NOT NULL UNIQUE,

    -- Email
    email VARCHAR(100) NOT NULL UNIQUE,
    -- ไม่ควรเก็บ Password จริง
    password_hash VARCHAR(255) NOT NULL,

    -- ชื่อเต็มของผู้ใช้งาน
    full_name VARCHAR(100) NOT NULL,

    -- วันที่สร้าง User
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- วันที่แก้ไขข้อมูลล่าสุด
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- กำหนด Foreign Key
    -- users.role_id -> roles.role_id
    CONSTRAINT fk_users_role
        FOREIGN KEY (role_id)
        REFERENCES roles(role_id)

        -- ห้ามลบ Role หากยังมี User ใช้งานอยู่
        ON DELETE RESTRICT
);


-- ============================================================
-- 3. TABLE: categories
-- เก็บประเภทของทรัพย์สิน
-- เช่น Electronics, Books, Furniture
-- ============================================================

CREATE TABLE categories (

    -- Primary Key
    category_id SERIAL PRIMARY KEY,

    -- ชื่อประเภท
    category_name VARCHAR(50) NOT NULL UNIQUE,

    -- รายละเอียดประเภท
    description VARCHAR(255)
);


-- ============================================================
-- 4. TABLE: locations
-- เก็บสถานที่จัดเก็บทรัพย์สิน
-- ============================================================

CREATE TABLE locations (

    -- Primary Key
    location_id SERIAL PRIMARY KEY,

    -- เจ้าของ Location
    -- เชื่อมกับ users.user_id
    user_id INT NOT NULL,

    -- ชื่อสถานที่
    -- เช่น Bedroom, Living Room
    location_name VARCHAR(100) NOT NULL,

    -- รายละเอียดสถานที่
    description VARCHAR(255),

    -- Foreign Key
    CONSTRAINT fk_locations_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)

        -- เมื่อลบ User ให้ลบ Location ของ User นั้นด้วย
        ON DELETE CASCADE,

    -- User คนเดียวกันห้ามมี Location ชื่อเดียวกันซ้ำ
    CONSTRAINT uq_location_user
        UNIQUE (user_id, location_name)
);


-- ============================================================
-- 5. TABLE: items
-- ตารางหลักของระบบ Inventory
-- เก็บข้อมูลทรัพย์สินของผู้ใช้
-- ============================================================

CREATE TABLE items (

    -- Primary Key
    item_id SERIAL PRIMARY KEY,

    -- เจ้าของทรัพย์สิน
    -- เชื่อมกับ users.user_id
    user_id INT NOT NULL,

    -- ประเภทของทรัพย์สิน
    -- เชื่อมกับ categories.category_id
    category_id INT NOT NULL,

    -- สถานที่เก็บ
    -- เชื่อมกับ locations.location_id
    location_id INT,

    -- ชื่อทรัพย์สิน
    -- เช่น iPhone 16e
    name VARCHAR(150) NOT NULL,

    -- ยี่ห้อ
    brand VARCHAR(100),

    -- รุ่น
    model VARCHAR(100),

    -- Serial Number
    serial_number VARCHAR(100),

    -- ราคาที่ซื้อ
    -- NUMERIC(12,2) = ตัวเลข 12 หลัก ทศนิยม 2 ตำแหน่ง
    purchase_price NUMERIC(12,2),

    -- มูลค่าปัจจุบันโดยประมาณ
    current_value NUMERIC(12,2),

    -- วันที่ซื้อ
    purchase_date DATE,

    -- สภาพของสินค้า
    -- New / Like New / Good / Fair / Poor
    condition VARCHAR(30),

    -- สถานะของ Item
    -- Active / Attention / Sold / Archived
    status VARCHAR(30) NOT NULL DEFAULT 'Active',

    -- รายละเอียดเพิ่มเติม
    description TEXT,

    -- วันที่สร้างข้อมูล
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- วันที่แก้ไขข้อมูลล่าสุด
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,


    -- ========================================================
    -- Foreign Key: เจ้าของ Item
    -- ========================================================

    CONSTRAINT fk_items_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)

        -- เมื่อลบ User ให้ลบ Item ของ User ด้วย
        ON DELETE CASCADE,


    -- ========================================================
    -- Foreign Key: Category
    -- ========================================================

    CONSTRAINT fk_items_category
        FOREIGN KEY (category_id)
        REFERENCES categories(category_id)

        -- ห้ามลบ Category หากมี Item ใช้อยู่
        ON DELETE RESTRICT,


    -- ========================================================
    -- Foreign Key: Location
    -- ========================================================

    CONSTRAINT fk_items_location
        FOREIGN KEY (location_id)
        REFERENCES locations(location_id)

        -- ถ้าลบ Location
        -- Item ยังอยู่ แต่ location_id จะกลายเป็น NULL
        ON DELETE SET NULL,


    -- ========================================================
    -- CHECK: ราคาซื้อต้องไม่ติดลบ
    -- ========================================================

    CONSTRAINT ck_items_purchase_price
        CHECK (
            purchase_price IS NULL
            OR purchase_price >= 0
        ),


    -- ========================================================
    -- CHECK: มูลค่าปัจจุบันต้องไม่ติดลบ
    -- ========================================================

    CONSTRAINT ck_items_current_value
        CHECK (
            current_value IS NULL
            OR current_value >= 0
        ),


    -- ========================================================
    -- CHECK: ตรวจสอบ Condition
    -- ========================================================

    CONSTRAINT ck_items_condition
        CHECK (
            condition IS NULL
            OR condition IN (
                'New',
                'Like New',
                'Good',
                'Fair',
                'Poor'
            )
        ),


    -- ========================================================
    -- CHECK: ตรวจสอบ Status
    -- ========================================================

    CONSTRAINT ck_items_status
        CHECK (
            status IN (
                'Active',
                'Attention',
                'Sold',
                'Archived'
            )
        )
);


-- ============================================================
-- 6. TABLE: warranties
-- เก็บข้อมูลการรับประกันของทรัพย์สิน
-- ============================================================

CREATE TABLE warranties (

    -- Primary Key
    warranty_id SERIAL PRIMARY KEY,

    -- Item ที่มี Warranty
    item_id INT NOT NULL,

    -- บริษัทหรือร้านที่ให้ Warranty
    provider VARCHAR(100),

    -- หมายเลข Warranty
    warranty_number VARCHAR(100),

    -- วันที่เริ่ม Warranty
    start_date DATE,

    -- วันที่หมด Warranty
    end_date DATE,

    -- เงื่อนไขการรับประกัน
    terms TEXT,

    -- วันที่สร้างข้อมูล
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,


    -- Foreign Key
    CONSTRAINT fk_warranties_item
        FOREIGN KEY (item_id)
        REFERENCES items(item_id)

        -- ลบ Item แล้ว Warranty ที่เกี่ยวข้องถูกลบด้วย
        ON DELETE CASCADE,


    -- วันที่หมดประกันต้องไม่ก่อนวันที่เริ่มประกัน
    CONSTRAINT ck_warranty_dates
        CHECK (
            end_date IS NULL
            OR start_date IS NULL
            OR end_date >= start_date
        )
);


-- ============================================================
-- 7. TABLE: maintenance
-- เก็บประวัติการซ่อม/บำรุงรักษา
-- ============================================================

CREATE TABLE maintenance (

    -- Primary Key
    maintenance_id SERIAL PRIMARY KEY,

    -- Item ที่ได้รับการซ่อมหรือบำรุงรักษา
    item_id INT NOT NULL,

    -- วันที่ Maintenance
    maintenance_date DATE NOT NULL,

    -- ประเภทการซ่อม
    -- เช่น Repair, Cleaning, Upgrade
    type VARCHAR(50),

    -- ค่าใช้จ่าย
    cost NUMERIC(12,2) DEFAULT 0,

    -- รายละเอียด
    description TEXT,

    -- ร้านหรือบริษัทที่ให้บริการ
    service_provider VARCHAR(100),

    -- วันที่ควร Maintenance ครั้งถัดไป
    next_service_date DATE,

    -- วันที่สร้างข้อมูล
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,


    -- Foreign Key
    CONSTRAINT fk_maintenance_item
        FOREIGN KEY (item_id)
        REFERENCES items(item_id)

        -- ลบ Item แล้ว Maintenance ที่เกี่ยวข้องถูกลบด้วย
        ON DELETE CASCADE,


    -- ค่าใช้จ่ายห้ามติดลบ
    CONSTRAINT ck_maintenance_cost
        CHECK (cost >= 0),


    -- วันที่ Maintenance ครั้งถัดไป
    -- ต้องไม่ก่อนวันที่ Maintenance ปัจจุบัน
    CONSTRAINT ck_maintenance_dates
        CHECK (
            next_service_date IS NULL
            OR next_service_date >= maintenance_date
        )
);


-- ============================================================
-- 8. TABLE: item_history
-- เก็บประวัติการเปลี่ยนแปลงของ Item
-- ============================================================

CREATE TABLE item_history (

    -- Primary Key
    history_id SERIAL PRIMARY KEY,

    -- Item ที่มีการเปลี่ยนแปลง
    item_id INT NOT NULL,

    -- Action ที่เกิดขึ้น
    -- เช่น CREATE, UPDATE, DELETE
    action VARCHAR(50) NOT NULL,

    -- ค่าเดิมก่อนเปลี่ยน
    old_value TEXT,

    -- ค่าใหม่หลังเปลี่ยน
    new_value TEXT,

    -- วันที่และเวลาที่เปลี่ยนแปลง
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,


    -- Foreign Key
    CONSTRAINT fk_item_history_item
        FOREIGN KEY (item_id)
        REFERENCES items(item_id)

        -- ลบ Item แล้ว History ของ Item นั้นจะถูกลบด้วย
        ON DELETE CASCADE
);


-- ============================================================
-- 9. TABLE: audit_logs
-- เก็บ Security Log ของระบบ
-- ============================================================

CREATE TABLE audit_logs (

    -- Primary Key
    log_id SERIAL PRIMARY KEY,

    -- User ที่ทำ Action
    -- สามารถเป็น NULL ได้
    user_id INT,

    -- ชื่อ Action
    -- เช่น LOGIN, CREATE_ITEM, DELETE_ITEM
    action VARCHAR(100) NOT NULL,

    -- ประเภท Entity ที่ถูกกระทำ
    -- เช่น USER, ITEM, WARRANTY
    entity_type VARCHAR(50),

    -- ID ของ Entity ที่ถูกกระทำ
    entity_id INT,

    -- IP Address
    -- INET เป็น Data Type ของ PostgreSQL
    ip_address INET,

    -- ข้อมูล Browser / Device
    user_agent TEXT,

    -- ผลลัพธ์
    -- SUCCESS หรือ FAILED
    result VARCHAR(20),

    -- วันที่และเวลาที่เกิด Action
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,


    -- Foreign Key
    CONSTRAINT fk_audit_logs_user
        FOREIGN KEY (user_id)
        REFERENCES users(user_id)

        -- ถ้าลบ User ให้เก็บ Log ไว้
        -- แต่ user_id จะกลายเป็น NULL
        ON DELETE SET NULL,


    -- ตรวจสอบ Result
    CONSTRAINT ck_audit_logs_result
        CHECK (
            result IS NULL
            OR result IN (
                'SUCCESS',
                'FAILED'
            )
        )
);