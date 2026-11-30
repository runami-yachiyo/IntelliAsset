# IntelliAsset — Mini Project
ผู้จัดทำ: ธนัช เรืองศักดิ์ | รหัสนักศึกษา 68112770 | พัฒนาทุกส่วนคนเดียว
ชุดส่งงานวันที่ 29 พฤศจิกายน 2026

## ระบบนี้ทำอะไร
เว็บจัดการของใช้ส่วนตัว รองรับบัญชีผู้ใช้ ของใช้ หมวดหมู่ สถานที่เก็บ Dashboard
การรับประกัน บำรุงรักษา ประวัติการเปลี่ยนแปลง ภาษาไทย–อังกฤษ เพลง และการปรับระดับเสียง
AI ออนไลน์พักไว้ ส่วนข้อมูลสรุปจากฐานข้อมูลยังทำงานได้ ไม่ต้องใช้ OpenAI API key

## เทคโนโลยี
Frontend: React, TypeScript, Tailwind CSS, Axios, Zod
Backend: Node.js, Express, TypeScript, Zod, Prisma, PostgreSQL, JWT, bcrypt

## ติดตั้งบนเครื่องใหม่
ต้องมี Node.js >=22.12, npm และ PostgreSQL ที่เปิดใช้งานอยู่
ขั้นตอนต่อไปนี้สำหรับฐานข้อมูลใหม่เท่านั้น ห้ามรัน schema.sql ทับฐานข้อมูลเดิม
1. แตก ZIP แล้วเปิด Terminal ใน IntelliAsset ซึ่งมี package.json
2. สร้างฐานข้อมูลใหม่ เช่น intelliasset ผ่าน pgAdmin หรือ createdb
3. รัน database/schema.sql ตามด้วย database/seed.sql ผ่าน pgAdmin Query Tool หรือ:
   psql -U postgres -d intelliasset -v ON_ERROR_STOP=1 -f database/schema.sql
   psql -U postgres -d intelliasset -v ON_ERROR_STOP=1 -f database/seed.sql
4. คัดลอก .env.example เป็น .env แล้วกรอก DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
5. สร้าง JWT_SECRET แบบสุ่ม แล้วนำผลใส่ .env:
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   ใช้ HOST=127.0.0.1 และ PORT=3000 สำหรับเครื่องส่วนตัว OPENAI_API_KEY เว้นว่างได้
6. รันตามลำดับ:
   npm ci
   npm run build
   npm run migrate
   npm start
7. เปิด http://localhost:3000/app/login แล้วสมัครบัญชีทดสอบใหม่
   ระบบเข้าสู่ระบบด้วยอีเมลและรหัสผ่านที่สมัคร ไม่มีรหัสผ่านผู้ใช้จริงในชุดส่ง

ครั้งถัดไปใช้ npm start หรือ start-intelliasset.cmd หลัง build แล้ว
ถ้า EADDRINUSE แปลว่าพอร์ต 3000 มีโปรแกรมใช้อยู่ ตรวจว่าเว็บเดิมเปิดอยู่หรือไม่
ถ้า Windows บล็อก plpgsql.dll ต้องตรวจ/ซ่อมการติดตั้ง PostgreSQL กับผู้ดูแลเครื่อง
อย่าปิดระบบป้องกันของ Windows เพื่อแก้ปัญหา

## ตัวอย่างการใช้งาน
สมัครสมาชิก → สร้างสถานที่เก็บ → เพิ่ม Demo Laptop ในหมวด Electronics
กำหนดราคาซื้อ 25000 บาท → เพิ่มวันหมดประกันและรอบบำรุงรักษา → เปิด Dashboard
ข้อมูลภาพหลักฐานเป็นข้อมูลทดสอบ ไม่ใช่ข้อมูลของบัญชีจริง

## โครงสร้างและไฟล์หลัก
- backend/src/server.ts: เริ่มเซิร์ฟเวอร์ เชื่อมฐานข้อมูล และปิดการเชื่อมต่อ
- backend/src/app.ts: middleware, เส้นทาง /api และไฟล์เว็บ
- backend/src/auth.ts: สมัคร เข้าสู่ระบบ ตรวจ JWT และออกจากระบบ
- backend/src/resources.ts: API ของใช้ สถานที่ Dashboard ประกัน บำรุงรักษา และ audit
- backend/src/http.ts และ security.ts: ข้อผิดพลาดและการป้องกันคำขอ
- backend/src/db.ts: Prisma client
- backend/*.js: launcher, การตั้งค่า pg pool และ migration ที่ยังใช้งาน
- shared/schemas.ts: Zod schemas ที่ frontend/backend ใช้ร่วมกัน
- prisma/schema.prisma: model และความสัมพันธ์ของฐานข้อมูล
- database/: SQL สำหรับฐานข้อมูลใหม่และ additive migrations
- web/src/main.tsx, App.tsx: เริ่ม React และจัดหน้า
- web/src/api.ts: Axios พร้อม token และการจัดการ error
- web/src/providers.tsx: บัญชี ภาษา และเพลง
- web/src/pages/: หน้าจอแต่ละระบบ
- tests/: HTTP, API, security และ browser tests

## คำสั่งตรวจสอบ
npm run check
npm test
npm run test:browser
npm audit
API/browser tests สร้าง PostgreSQL schema ชั่วคราวและลบหลังทดสอบ
ผู้ใช้ฐานข้อมูลสำหรับทดสอบต้องมีสิทธิ์สร้าง schema
Browser test ใช้ Google Chrome ที่ C:/Program Files/Google/Chrome/Application/chrome.exe
หรือกำหนด CHROME_EXECUTABLE ให้ตรงกับเครื่อง

## ผลตรวจ 29 พฤศจิกายน 2026
TypeScript และ production build ผ่าน
HTTP 4, API 51, Security 47, Client 12 และ Browser 37 ข้อผ่าน
ฐานข้อมูลและหน้าเข้าสู่ระบบตอบ HTTP 200
พบ npm audit high 3 package entries จาก effect → @prisma/config → prisma
เป็นคำเตือน dependency เดียวกันที่ส่งต่อในสายแพ็กเกจ ยังไม่ได้ปรับเวอร์ชันในชุดนี้
มีเหตุ Windows บล็อก PostgreSQL plpgsql.dll ในการทดสอบครั้งแรก แต่การทดสอบถัดมาผ่าน
ผลทดสอบบนเครื่องผู้พัฒนาไม่รับประกันสภาพแวดล้อมทุกเครื่อง

## ความปลอดภัยและข้อจำกัด
เก็บ .env เฉพาะเครื่อง ไม่ส่งขึ้น GitHub รหัสผ่านผู้ใช้เก็บเป็น bcrypt hash
ตรวจ JWT และกรอง user_id ฝั่งเซิร์ฟเวอร์ จำกัดคำขอและตรวจข้อมูลด้วย Zod
ชุดส่งไม่มี .env, node_modules, dist หรือข้อมูลบัญชี/รหัสผ่านจริง
ต้อง npm ci และ npm run build ก่อนเปิดบนเครื่องใหม่
ระบบรันในเครื่องเป็นหลัก ยังไม่ได้ตั้ง public hosting/HTTPS
AI ออนไลน์และการแจ้งเตือนอีเมล/มือถือไม่ใช่ส่วนที่สาธิตว่าทำงานแล้ว

## GitHub
https://github.com/runami-yachiyo/IntelliAsset

Repository เป็นแบบ Private ต้องเชิญบัญชี GitHub ของอาจารย์ก่อนเปิดตรวจ
